/** Client for the Muxpay backend. */

export type InvoiceStatus = "pending" | "partial" | "paid" | "overpaid" | "refunded" | "expired";

export interface Token {
  code: string;
  contract: string;
  decimals: number;
}

/** The chain this server reads and the assets it knows by code. */
export interface Network {
  network_passphrase: string;
  rpc_url: string;
  explorer_url: string;
  tokens: Token[];
}

export interface VaultStatus {
  contract_id: string;
  synced_ledger: number | null;
  synced_at: string | null;
}

export type VaultInfo = Network & VaultStatus;

export interface PublicInvoice {
  id: number;
  vault: string;
  deposit_address: string;
  token: string;
  asset: string | null;
  amount: string;
  balance_due: string;
  status: InvoiceStatus;
  description: string;
  expires_at: string | null;
}

export interface DepositLine {
  tx_hash: string;
  ledger: number;
  sender: string | null;
  amount: string;
}

export interface Invoice extends PublicInvoice {
  received: string;
  refunded: string;
  created_at: string;
  deposits: DepositLine[];
}

export interface UnmatchedDeposit {
  tx_hash: string;
  ledger: number;
  token: string;
  asset: string | null;
  sender: string | null;
  amount: string;
  muxed_id: string | null;
  reason: "no_id" | "unknown_id" | "wrong_token";
  refunded: string;
  /** What is still in the vault from this payment. */
  remaining: string;
  /** The u64 reference a refund of this payment carries, as text. */
  refund_ref: string;
}

export interface InvoiceInput {
  amount: string;
  asset: string;
  description: string;
  expires_at: string | null;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`API responded ${status}`);
  }
}

async function request<T>(path: string, init: RequestInit = {}, key?: string): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.body) headers["Content-Type"] = "application/json";
  if (key) headers["X-Api-Key"] = key;
  const response = await fetch(`/api${path}`, { ...init, headers });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, body);
  return body as T;
}

const json = (body: unknown) => JSON.stringify(body);

export const publicApi = {
  network: () => request<Network>("/network/"),
  invoice: (vault: string, id: number) => request<PublicInvoice>(`/pay/${vault}/${id}/`),
  /** Starts a book for a deployed vault. The key in the answer opens it and is shown only once. */
  registerVault: (contractId: string) =>
    request<VaultStatus & { api_key: string }>("/vaults/", { method: "POST", body: json({ contract_id: contractId }) }),
};

/** The book of one vault, opened with the key the server gave when the vault was registered. */
export function merchantApi(key: string) {
  return {
    vault: () => request<VaultStatus>("/vault/", {}, key),
    invoices: () => request<Invoice[]>("/invoices/", {}, key),
    createInvoice: (input: InvoiceInput) => request<Invoice>("/invoices/", { method: "POST", body: json(input) }, key),
    unmatched: () => request<UnmatchedDeposit[]>("/deposits/unmatched/", {}, key),
  };
}

export type MerchantApi = ReturnType<typeof merchantApi>;
