/** Client for the Muxpay backend. */

export type InvoiceStatus = "pending" | "partial" | "paid" | "overpaid" | "refunded" | "expired";

export interface Token {
  code: string;
  contract: string;
  decimals: number;
}

export interface VaultInfo {
  contract_id: string | null;
  network_passphrase: string;
  rpc_url: string;
  explorer_url: string;
  tokens: Token[];
  synced_ledger: number | null;
  synced_at: string | null;
}

export interface PublicInvoice {
  id: number;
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

export const publicApi = {
  vault: () => request<VaultInfo>("/vault/"),
  invoice: (id: number) => request<PublicInvoice>(`/pay/${id}/`),
};

export function merchantApi(key: string) {
  const json = (body: unknown) => JSON.stringify(body);
  return {
    invoices: () => request<Invoice[]>("/invoices/", {}, key),
    createInvoice: (input: InvoiceInput) => request<Invoice>("/invoices/", { method: "POST", body: json(input) }, key),
    unmatched: () => request<UnmatchedDeposit[]>("/deposits/unmatched/", {}, key),
    registerVault: (contractId: string) =>
      request<VaultInfo>("/vault/", { method: "PUT", body: json({ contract_id: contractId }) }, key),
  };
}

export type MerchantApi = ReturnType<typeof merchantApi>;
