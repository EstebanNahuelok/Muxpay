/** Narrowing the invoice list: by status, by words, by the day it was created. */

import type { Invoice, InvoiceStatus } from "./api";

export interface InvoiceQuery {
  status: InvoiceStatus | "all";
  /** Free text: matches the number, description, amount, date or deposit address. */
  words: string;
  /** First and last day to include, as YYYY-MM-DD (what a date field holds); "" for no bound. */
  from: string;
  to: string;
}

/** The day an invoice was created in the viewer's time zone, as YYYY-MM-DD. */
export function createdDay(invoice: Pick<Invoice, "created_at">): string {
  const date = new Date(invoice.created_at);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function createdOn(invoice: Pick<Invoice, "created_at">, locale: string): string {
  return new Date(invoice.created_at).toLocaleDateString(locale);
}

export function filterInvoices(invoices: Invoice[], query: InvoiceQuery, locale: string): Invoice[] {
  const words = query.words.trim().toLowerCase();
  return invoices.filter((invoice) => {
    const day = createdDay(invoice);
    const text = `${invoice.id} ${invoice.description} ${invoice.deposit_address} ${invoice.amount} ${createdOn(invoice, locale)}`;
    return (
      (query.status === "all" || invoice.status === query.status) &&
      (query.from === "" || day >= query.from) &&
      (query.to === "" || day <= query.to) &&
      (words === "" || text.toLowerCase().includes(words))
    );
  });
}
