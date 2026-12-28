import { describe, expect, it } from "vitest";
import { formatAmount, fromStroops, isAmount, toStroops, typedAmount } from "./amounts";

describe("toStroops", () => {
  it.each([
    ["10", 100_000_000n],
    ["10.5", 105_000_000n],
    ["0.0000001", 1n],
    [" 3 ", 30_000_000n],
    ["-2", -20_000_000n],
    ["100000000000000000000000", 10n ** 30n],
  ])("%s", (text, stroops) => expect(toStroops(text)).toBe(stroops));

  it.each(["", "abc", "1.", ".5", "1.00000001", "1e3", "1,5"])("rejects %j", (text) => {
    expect(() => toStroops(text)).toThrow();
    expect(isAmount(text)).toBe(false);
  });
});

describe("fromStroops", () => {
  it.each([
    [0n, "0"],
    [1n, "0.0000001"],
    [105_000_000n, "10.5"],
    [-30n, "-0.000003"],
    [10n ** 30n, "100000000000000000000000"],
  ])("%s", (stroops, text) => expect(fromStroops(stroops)).toBe(text));

  it("round-trips", () => {
    for (const text of ["0", "12.345678", "999999999.9999999"]) {
      expect(fromStroops(toStroops(text))).toBe(text);
    }
  });
});

describe("formatAmount", () => {
  it("groups thousands without rounding", () => {
    expect(formatAmount("1234567.0000001", "en")).toBe("1,234,567.0000001");
    expect(formatAmount("-2", "en")).toBe("-2");
  });

  it("uses the locale's marks", () => {
    expect(formatAmount("1234567.5", "es-AR")).toBe("1.234.567,5");
  });
});

describe("typedAmount", () => {
  it.each(["", "1", "10.", "10.5", ".5", "0.0000001"])("accepts %j", (text) => expect(typedAmount(text, "9")).toBe(text));

  it("turns a decimal comma into a dot", () => expect(typedAmount("10,5", "10")).toBe("10.5"));

  it.each(["a", "10a", "-1", "1e3", "1..", "1.234,5", "1.00000001"])("refuses %j and keeps the field", (text) =>
    expect(typedAmount(text, "10")).toBe("10"),
  );
});
