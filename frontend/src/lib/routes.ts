/** The three pages of the app, picked from the address. */

export type Route = { page: "landing" } | { page: "panel" } | { page: "pay"; vaultId: string; invoiceId: number };

export function parseRoute(path: string): Route {
  const pay = path.match(/^\/pay\/(C[A-Z2-7]{55})\/(\d+)\/?$/);
  if (pay) return { page: "pay", vaultId: pay[1], invoiceId: Number(pay[2]) };
  return /^\/app\/?$/.test(path) ? { page: "panel" } : { page: "landing" };
}

export const payPath = (vaultId: string, invoiceId: number) => `/pay/${vaultId}/${invoiceId}`;
