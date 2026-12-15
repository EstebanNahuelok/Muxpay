/** Ways to sign: the Varial wallet extension, or a throwaway testnet key kept in this browser. */

import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { getNetworkDetails, isConnected, requestAccess, signTransaction } from "@stellar/varial-sdk";
import type { Signer } from "./chain";

export class WalletError extends Error {
  constructor(readonly reason: "not_installed" | "rejected" | "wrong_network") {
    super(reason);
  }
}

export async function connectWallet(networkPassphrase: string): Promise<Signer> {
  const { isConnected: installed } = await isConnected();
  if (!installed) throw new WalletError("not_installed");
  const access = await requestAccess();
  if (access.error || !access.address) throw new WalletError("rejected");
  const network = await getNetworkDetails();
  if (network.error || network.networkPassphrase !== networkPassphrase) throw new WalletError("wrong_network");

  const address = access.address;
  return {
    address,
    kind: "wallet",
    async sign(transactionXdr, passphrase) {
      const signed = await signTransaction(transactionXdr, { networkPassphrase: passphrase, address });
      if (signed.error || !signed.signedTxXdr) throw new WalletError("rejected");
      return signed.signedTxXdr;
    },
  };
}

function keypairSigner(keypair: Keypair): Signer {
  return {
    address: keypair.publicKey(),
    kind: "test",
    async sign(transactionXdr, passphrase) {
      const transaction = TransactionBuilder.fromXDR(transactionXdr, passphrase);
      transaction.sign(keypair);
      return transaction.toXDR();
    },
  };
}

/**
 * A testnet-only account whose secret key lives in this browser's storage under `slot`,
 * so a reload keeps the same account. Never use one with real funds.
 */
export function testAccount(slot: "merchant" | "payer"): Signer {
  const storageKey = `muxpay.test.${slot}`;
  const saved = localStorage.getItem(storageKey);
  const keypair = saved ? Keypair.fromSecret(saved) : Keypair.random();
  if (!saved) localStorage.setItem(storageKey, keypair.secret());
  return keypairSigner(keypair);
}

export function hasTestAccount(slot: "merchant" | "payer"): boolean {
  return localStorage.getItem(`muxpay.test.${slot}`) !== null;
}

export function forgetTestAccount(slot: "merchant" | "payer"): void {
  localStorage.removeItem(`muxpay.test.${slot}`);
}

/** A fresh address for a testnet treasury. The key is discarded: funds sent there stay there. */
export function newTestAddress(): string {
  return Keypair.random().publicKey();
}
