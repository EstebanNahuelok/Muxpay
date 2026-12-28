import { describe, expect, it } from "vitest";
import type { Invoice } from "./api";
import { createdDay, filterInvoices, type InvoiceQuery } from "./invoices";

// Midday local time, so the day is the same whatever time zone the tests run in.
const at = (day: string) => new Date(`${day}T12:00:00`).toISOString();

function invoice(id: number, fields: Partial<Invoice> = {}): Invoice {
  return {
    id,
    vault: "CCMUY2NUXNAX6ZUUSPLDIF3NSILFZMFMKQHMO2XYLAAS4D44S5I3RGK4",
    deposit_address: `WCMUY2NUXNAX6ZUUSPLDIF3NSILFZMFMKQHMO2XYLAAS4D44S5I3QAAAAAAAAAAAA${id}`,
    token: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    asset: "XLM",
    amount: "10",
    balance_due: "10",
    status: "pending",
    description: "",
    expires_at: null,
    received: "0",
    refunded: "0",
    created_at: at("2026-12-20"),
    deposits: [],
    ...fields,
  };
}

const ALL: InvoiceQuery = { status: "all", words: "", from: "", to: "" };
const ids = (invoices: Invoice[]) => invoices.map((entry) => entry.id);

const BOOK = [
  invoice(1, { description: "Juan, remera", amount: "50", status: "paid", created_at: at("2026-12-18") }),
  invoice(2, { description: "María, zapatillas", amount: "25", created_at: at("2026-12-20") }),
  invoice(3, { description: "Pedido 1042", amount: "7.5", status: "partial", created_at: at("2026-12-22") }),
];

describe("filterInvoices", () => {
  it("returns everything for an empty query, in the order given", () => {
    expect(ids(filterInvoices(BOOK, ALL, "en-US"))).toEqual([1, 2, 3]);
  });

  it("filters by status", () => {
    expect(ids(filterInvoices(BOOK, { ...ALL, status: "partial" }, "en-US"))).toEqual([3]);
    expect(ids(filterInvoices(BOOK, { ...ALL, status: "expired" }, "en-US"))).toEqual([]);
  });

  it.each([
    ["remera", [1]],
    ["  JUAN ", [1]],
    ["maría", [2]],
    ["1042", [3]],
    ["7.5", [3]],
    ["nothing like this", []],
  ])("finds %j in the description, number or amount", (words, expected) => {
    expect(ids(filterInvoices(BOOK, { ...ALL, words }, "en-US"))).toEqual(expected);
  });

  it("finds an invoice by the tail of its deposit address", () => {
    expect(ids(filterInvoices(BOOK, { ...ALL, words: "aaaaaaaaaaaa3" }, "en-US"))).toEqual([3]);
  });

  it("finds by the date as the viewer reads it", () => {
    expect(ids(filterInvoices(BOOK, { ...ALL, words: "22/12/2026" }, "es-AR"))).toEqual([3]);
    expect(ids(filterInvoices(BOOK, { ...ALL, words: "12/22/2026" }, "en-US"))).toEqual([3]);
  });

  it("keeps the days from the first to the last, both included", () => {
    expect(ids(filterInvoices(BOOK, { ...ALL, from: "2026-12-20" }, "en-US"))).toEqual([2, 3]);
    expect(ids(filterInvoices(BOOK, { ...ALL, to: "2026-12-20" }, "en-US"))).toEqual([1, 2]);
    expect(ids(filterInvoices(BOOK, { ...ALL, from: "2026-12-19", to: "2026-12-21" }, "en-US"))).toEqual([2]);
    expect(ids(filterInvoices(BOOK, { ...ALL, from: "2027-01-01" }, "en-US"))).toEqual([]);
  });

  it("applies every condition at once", () => {
    const query: InvoiceQuery = { status: "pending", words: "zapa", from: "2026-12-19", to: "2026-12-21" };
    expect(ids(filterInvoices(BOOK, query, "en-US"))).toEqual([2]);
    expect(ids(filterInvoices(BOOK, { ...query, status: "paid" }, "en-US"))).toEqual([]);
  });
});

describe("createdDay", () => {
  it("uses the viewer's calendar day, not the UTC one", () => {
    const lateEvening = new Date(2026, 11, 31, 23, 30).toISOString();
    expect(createdDay({ created_at: lateEvening })).toBe("2026-12-31");
    const justAfterMidnight = new Date(2027, 0, 1, 0, 15).toISOString();
    expect(createdDay({ created_at: justAfterMidnight })).toBe("2027-01-01");
  });
});
