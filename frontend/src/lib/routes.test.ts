import { describe, expect, it } from "vitest";
import { parseRoute, payPath } from "./routes";

const VAULT = "CCMUY2NUXNAX6ZUUSPLDIF3NSILFZMFMKQHMO2XYLAAS4D44S5I3RGK4";

describe("parseRoute", () => {
  it.each(["/", "", "/something", "/pay", "/pay/1", `/pay/${VAULT}`, `/pay/${VAULT}/abc`, `/pay/${VAULT.toLowerCase()}/1`, `/pay/G${VAULT.slice(1)}/1`, "/apps"])(
    "%j is the landing",
    (path) => expect(parseRoute(path)).toEqual({ page: "landing" }),
  );

  it.each(["/app", "/app/"])("%j is the panel", (path) => expect(parseRoute(path)).toEqual({ page: "panel" }));

  it("reads the vault and the invoice from a payment link", () => {
    expect(parseRoute(`/pay/${VAULT}/42`)).toEqual({ page: "pay", vaultId: VAULT, invoiceId: 42 });
    expect(parseRoute(`/pay/${VAULT}/42/`)).toEqual({ page: "pay", vaultId: VAULT, invoiceId: 42 });
  });

  it("round-trips the links the panel hands out", () => {
    expect(parseRoute(payPath(VAULT, 7))).toEqual({ page: "pay", vaultId: VAULT, invoiceId: 7 });
  });
});
