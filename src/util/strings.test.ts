import { test } from "node:test";
import assert from "node:assert";

import { showInvisible, stripTrailingSlashes, stripTrailingZerosAndDot } from "./strings.js";

function oldStripTrailingZerosAndDot(s: string): string {
  return s.replace(/0+$/, "").replace(/\.$/, "");
}

function oldStripTrailingSlashes(s: string): string {
  return s.replace(/\/+$/, "");
}

test("stripTrailingZerosAndDot explicit edge cases", () => {
  const cases: Array<[string, string]> = [
    ["1.50", "1.5"],
    ["2.00", "2"],
    ["0.00", "0"],
    ["-0.00", "-0"],
    ["100", "1"], // regex /0+$/ strips all trailing zeros
    ["10.10", "10.1"],
    ["", ""],
    [".", ""],
  ];
  for (const [input, expected] of cases) {
    assert.equal(stripTrailingZerosAndDot(input), expected, `input=${JSON.stringify(input)}`);
    assert.equal(stripTrailingZerosAndDot(input), oldStripTrailingZerosAndDot(input), `differential input=${JSON.stringify(input)}`);
  }
});

test("stripTrailingSlashes explicit edge cases", () => {
  const cases: Array<[string, string]> = [
    ["///", ""],
    ["a//", "a"],
    ["/", ""],
    ["", ""],
    ["/a/b/c/", "/a/b/c"],
    ["no-slash", "no-slash"],
  ];
  for (const [input, expected] of cases) {
    assert.equal(stripTrailingSlashes(input), expected, `input=${JSON.stringify(input)}`);
    assert.equal(stripTrailingSlashes(input), oldStripTrailingSlashes(input), `differential input=${JSON.stringify(input)}`);
  }
});

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

test("stripTrailingZerosAndDot differential random (5000)", () => {
  const rand = mulberry32(0x5eed1234);
  const alphabet = "0123456789.-+eEabcXYZ";
  for (let i = 0; i < 5000; i += 1) {
    const len = Math.floor(rand() * 40);
    let s = "";
    for (let j = 0; j < len; j += 1) {
      s += alphabet[Math.floor(rand() * alphabet.length)];
    }
    const expected = oldStripTrailingZerosAndDot(s);
    const actual = stripTrailingZerosAndDot(s);
    assert.equal(actual, expected, `iter=${i} input=${JSON.stringify(s)}`);
  }
});

test("stripTrailingSlashes differential random (5000)", () => {
  const rand = mulberry32(0x51a54e5);
  const alphabet = "abcXYZ0123456789/\\._-: ";
  for (let i = 0; i < 5000; i += 1) {
    const len = Math.floor(rand() * 50);
    let s = "";
    for (let j = 0; j < len; j += 1) {
      s += alphabet[Math.floor(rand() * alphabet.length)];
    }
    const expected = oldStripTrailingSlashes(s);
    const actual = stripTrailingSlashes(s);
    assert.equal(actual, expected, `iter=${i} input=${JSON.stringify(s)}`);
  }
});

test("showInvisible renders control and invisible characters readably", () => {
  assert.equal(showInvisible("\u0000[[]"), "\\x00[[]");
  assert.equal(showInvisible("a\\b"), "a\\\\b");
  assert.equal(showInvisible("\u200B"), "\\u200B");
  assert.equal(showInvisible(""), "(empty string)");
  assert.equal(showInvisible("\t"), "\t");
  assert.equal(showInvisible("abc"), "abc");
});
