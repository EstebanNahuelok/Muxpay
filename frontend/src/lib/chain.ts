/** Everything the app does on chain: reads, payments, and the vault's custody calls. */

import {
  Account,
  Address,
  Contract,
  Operation,
  StrKey,
  TransactionBuilder,
  hash,
  nativeToScVal,
  rpc,
  scValToNative,
  type xdr,
} from "@stellar/stellar-sdk";

export interface Signer {
  readonly address: string;
  readonly kind: "wallet" | "test";
  /** Signs a transaction envelope and returns it as base64 XDR. */
  sign(transactionXdr: string, networkPassphrase: string): Promise<string>;
}

export interface VaultRoles {
  owner: string;
  operator: string;
  treasury: string;
}

/** What the vault contract refused, by its error code. */
export type ContractRefusal = "invalid_amount" | "refund_limit" | "not_authorized";

export class ChainError extends Error {
  constructor(
    message: string,
    readonly refusal?: ContractRefusal,
  ) {
    super(message);
  }
}

// Simulations need a source account, but not one that exists.
const NULL_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const TIMEOUT_SECONDS = 60;
const BASE_FEE = "100000";

const address = (value: string) => new Address(value).toScVal();
const i128 = (value: bigint) => nativeToScVal(value, { type: "i128" });
const u64 = (value: bigint) => nativeToScVal(value, { type: "u64" });

function refusalOf(message: string): ContractRefusal | undefined {
  if (message.includes("Error(Contract, #1)")) return "invalid_amount";
  if (message.includes("Error(Contract, #2)")) return "refund_limit";
  if (message.includes("Error(Auth,")) return "not_authorized";
  return undefined;
}

export const isAccountOrContract = (value: string) =>
  StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value);

export class Chain {
  private readonly server: rpc.Server;

  constructor(
    rpcUrl: string,
    readonly networkPassphrase: string,
  ) {
    this.server = new rpc.Server(rpcUrl);
  }

  /** Simulates a read-only contract call and returns its result. */
  async read<T>(contractId: string, method: string, ...args: xdr.ScVal[]): Promise<T> {
    const transaction = new TransactionBuilder(new Account(NULL_ACCOUNT, "0"), {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(new Contract(contractId).call(method, ...args))
      .setTimeout(TIMEOUT_SECONDS)
      .build();
    const simulation = await this.server.simulateTransaction(transaction);
    if (rpc.Api.isSimulationError(simulation)) throw new ChainError(simulation.error, refusalOf(simulation.error));
    if (!simulation.result) throw new ChainError(`${method} returned nothing`);
    return scValToNative(simulation.result.retval) as T;
  }

  /** Builds, signs and submits one operation, then waits for the ledger to include it. */
  async submit(signer: Signer, operation: xdr.Operation): Promise<rpc.Api.GetSuccessfulTransactionResponse> {
    const account = await this.server.getAccount(signer.address);
    const transaction = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: this.networkPassphrase })
      .addOperation(operation)
      .setTimeout(TIMEOUT_SECONDS)
      .build();

    let prepared;
    try {
      prepared = await this.server.prepareTransaction(transaction);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ChainError(message, refusalOf(message));
    }

    const signed = await signer.sign(prepared.toXDR(), this.networkPassphrase);
    const sent = await this.server.sendTransaction(TransactionBuilder.fromXDR(signed, this.networkPassphrase));
    if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
      throw new ChainError(`The network did not accept the transaction (${sent.status}).`);
    }
    const result = await this.server.pollTransaction(sent.hash, { attempts: 40 });
    if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new ChainError(`Transaction ${sent.hash} did not succeed (${result.status}).`);
    }
    return result;
  }

  private invoke(signer: Signer, contractId: string, method: string, ...args: xdr.ScVal[]) {
    return this.submit(signer, new Contract(contractId).call(method, ...args));
  }

  /** Creates the account on testnet with friendbot if it does not exist yet. */
  async fund(account: string): Promise<void> {
    try {
      await this.server.getAccount(account);
    } catch {
      await this.server.requestAirdrop(account);
    }
  }

  async accountExists(account: string): Promise<boolean> {
    return this.server.getAccount(account).then(
      () => true,
      () => false,
    );
  }

  balance(token: string, holder: string): Promise<bigint> {
    return this.read<bigint>(token, "balance", address(holder));
  }

  roles(vault: string): Promise<VaultRoles> {
    return this.read<VaultRoles>(vault, "config");
  }

  refundLimit(vault: string, token: string): Promise<bigint> {
    return this.read<bigint>(vault, "refund_limit", address(token));
  }

  refundAvailable(vault: string, token: string): Promise<bigint> {
    return this.read<bigint>(vault, "refund_available", address(token));
  }

  /** A token payment. `to` may be a `W...` deposit address. */
  async pay(signer: Signer, token: string, to: string, amount: bigint): Promise<string> {
    const result = await this.invoke(signer, token, "transfer", address(signer.address), address(to), i128(amount));
    return result.txHash;
  }

  async sweep(signer: Signer, vault: string, token: string, amount: bigint): Promise<string> {
    return (await this.invoke(signer, vault, "sweep", address(token), i128(amount))).txHash;
  }

  async refund(
    signer: Signer,
    vault: string,
    refund: { token: string; to: string; amount: bigint; invoiceId: number },
  ): Promise<string> {
    const args = [address(refund.token), address(refund.to), i128(refund.amount), u64(BigInt(refund.invoiceId))];
    return (await this.invoke(signer, vault, "refund", ...args)).txHash;
  }

  async setRefundLimit(signer: Signer, vault: string, token: string, dailyLimit: bigint): Promise<string> {
    return (await this.invoke(signer, vault, "set_refund_limit", address(token), i128(dailyLimit))).txHash;
  }

  async setTreasury(signer: Signer, vault: string, treasury: string): Promise<string> {
    return (await this.invoke(signer, vault, "set_treasury", address(treasury))).txHash;
  }

  /** Deploys a vault owned by the signer, uploading the contract code first if the network lacks it. */
  async deployVault(signer: Signer, wasm: Uint8Array, operator: string, treasury: string): Promise<string> {
    const wasmHash = hash(wasm);
    const installed = await this.server.getContractWasmByHash(wasmHash).then(
      () => true,
      () => false,
    );
    if (!installed) await this.submit(signer, Operation.uploadContractWasm({ wasm }));

    const deployed = await this.submit(
      signer,
      Operation.createCustomContract({
        address: new Address(signer.address),
        wasmHash,
        constructorArgs: [address(signer.address), address(operator), address(treasury)],
      }),
    );
    if (!deployed.returnValue) throw new ChainError("The deployment returned no contract address.");
    return scValToNative(deployed.returnValue) as string;
  }
}
