import { describe, expect, it } from "vitest";
import { chunks, everyPage, parseRanges } from "./ranges";

describe("parseRanges", () => {
  it("parses ranges and single pages", () => {
    expect(parseRanges("1-3, 5; 8 - 10", 10)).toEqual([
      [0, 2],
      [4, 4],
      [7, 9],
    ]);
  });

  it("rejects invalid input", () => {
    expect(() => parseRanges("", 5)).toThrow();
    expect(() => parseRanges("abc", 5)).toThrow();
    expect(() => parseRanges("4-2", 5)).toThrow();
    expect(() => parseRanges("1-9", 5)).toThrow();
    expect(() => parseRanges("0", 5)).toThrow();
  });
});

describe("helpers", () => {
  it("splits every page and in chunks", () => {
    expect(everyPage(3)).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
    expect(chunks(5, 2)).toEqual([
      [0, 1],
      [2, 3],
      [4, 4],
    ]);
  });
});
