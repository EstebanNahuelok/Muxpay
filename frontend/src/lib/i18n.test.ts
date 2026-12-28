import { describe, expect, it } from "vitest";
import { dictionaries } from "./i18n";

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
const codeMarks = (text: string) => text.split("`").length - 1;

describe("translations", () => {
  const keys = Object.keys(dictionaries.en) as (keyof typeof dictionaries.en)[];

  it("has the same keys in both languages", () => {
    expect(Object.keys(dictionaries.es).sort()).toEqual([...keys].sort());
  });

  it("has no empty text", () => {
    for (const key of keys) {
      expect(dictionaries.en[key].trim(), `en ${key}`).not.toBe("");
      expect(dictionaries.es[key].trim(), `es ${key}`).not.toBe("");
    }
  });

  it("uses the same placeholders in both languages", () => {
    for (const key of keys) expect(placeholders(dictionaries.es[key]), key).toEqual(placeholders(dictionaries.en[key]));
  });

  it("closes every code span", () => {
    for (const key of keys) {
      expect(codeMarks(dictionaries.en[key]) % 2, `en ${key}`).toBe(0);
      expect(codeMarks(dictionaries.es[key]) % 2, `es ${key}`).toBe(0);
    }
  });
});
