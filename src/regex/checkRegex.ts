import { checkSync, type Diagnostics } from "recheck";
import type { RegexLiteral } from "./parseLiteral.js";

export type CheckResult = Diagnostics;

/**
 * Checks a regex for catastrophic backtracking / non-linear behavior using recheck.
 * This is a pure wrapper around recheck.checkSync.
 */
export function checkRegex(literal: RegexLiteral): CheckResult {
  return checkSync(literal.source, literal.flags);
}
