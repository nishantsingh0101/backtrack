// Rewritten for linear time: the local part uses [A-Z0-9_+-]+(\.[A-Z0-9_+-]+)* instead of
// a nested-quantifier form (([A-Z0-9_+-]+\.?)*...) that caused catastrophic backtracking (CVE-2023-4316).
// Advisory: https://github.com/advisories/GHSA-m95q-7qp3-xv42
const EMAIL_REGEX = /^[A-Z0-9_+-]+(\.[A-Z0-9_+-]+)*@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;

/**
 * Returns true when s is a string that matches the (intentionally vulnerable) email pattern.
 * @param {unknown} s
 * @returns {boolean}
 */
export function isEmail(s) {
  return typeof s === "string" && EMAIL_REGEX.test(s);
}
