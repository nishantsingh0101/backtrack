import type { Diagnostics } from "recheck";
import type { RegexLiteral } from "./parseLiteral.js";
import { timeAttack, type TimeAttackResult } from "./timeAttack.js";

export interface GrowthPoint {
  len: number;
  ms: TimeAttackResult;
}

/**
 * Extracts the pump string from a recheck vulnerable diagnostic.
 * For polynomial/exponential attacks we use the first pump's pump string.
 * Returns null when no pump is available.
 */
export function extractPump(attack: Diagnostics): string | null {
  if (attack.status !== "vulnerable") {
    return null;
  }
  const first = attack.attack.pumps[0];
  if (!first) {
    return null;
  }
  return first.pump;
}

/**
 * Builds an attack string of the requested total length by repeating/trimming
 * the pump segment. The prefix/suffix come from the recheck attack pattern.
 */
export function buildAttackString(
  diagnostic: Extract<Diagnostics, { status: "vulnerable" }>,
  targetLen: number,
): string {
  const prefix = diagnostic.attack.prefix;
  const suffix = diagnostic.attack.suffix;
  const pumps = diagnostic.attack.pumps;

  if (pumps.length === 0) {
    // Fallback: just repeat prefix to fill.
    const base = prefix || "a";
    return base.repeat(Math.ceil(targetLen / base.length)).slice(0, targetLen);
  }

  // For multi-pump patterns, distribute the remaining budget across pumps evenly.
  const fixed = prefix.length + suffix.length + pumps.reduce((n, p) => n + (p.prefix.length), 0);
  const remaining = Math.max(0, targetLen - fixed);
  const pumpBudget = Math.floor(remaining / pumps.length);

  let body = prefix;
  for (const pump of pumps) {
    body += pump.prefix;
    const pumpStr = pump.pump || "a";
    const repeats = Math.max(0, Math.ceil(pumpBudget / pumpStr.length));
    body += pumpStr.repeat(repeats).slice(0, pumpBudget);
  }
  body += suffix;

  // Trim or pad to exact target length.
  if (body.length > targetLen) {
    return body.slice(0, targetLen);
  }
  if (body.length < targetLen) {
    const padChar = pumps[0]?.pump?.[0] ?? "a";
    return body + padChar.repeat(targetLen - body.length);
  }
  return body;
}

/**
 * Measures how the regex behaves on the attack as the input grows.
 * Uses recheck's attack pattern to construct strings at the requested lengths.
 */
export function growthCurve(
  regex: RegexLiteral,
  diagnostic: Extract<Diagnostics, { status: "vulnerable" }>,
  lengths: number[] = [1000, 5000, 20000, 50000],
  timeoutMs = 2000,
): GrowthPoint[] {
  return lengths.map((len) => {
    const attack = buildAttackString(diagnostic, len);
    const ms = timeAttack(regex, attack, timeoutMs);
    return { len, ms };
  });
}
