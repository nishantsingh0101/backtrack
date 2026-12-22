import test from "node:test";
import assert from "node:assert/strict";
import { isEmail } from "../src/validate-email.mjs";

test("accepts normal emails", () => {
  const valid = [
    "a@b.co",
    "first.last+tag@mail.example.org",
    "user_name@example.com",
    "A-B+C@sub.domain.example.com",
    "person123@my-domain.io",
  ];
  for (const email of valid) {
    assert.equal(isEmail(email), true, `expected valid: ${email}`);
  }
});

test("rejects obvious non-emails", () => {
  const invalid = [
    "",
    "not-an-email",
    "@example.com",
    "user@",
    "user@.com",
    "user@example",
    "user example@example.com",
    "user@exam_ple.com",
    null,
    undefined,
    42,
  ];
  for (const value of invalid) {
    assert.equal(isEmail(value), false, `expected invalid: ${String(value)}`);
  }
});
