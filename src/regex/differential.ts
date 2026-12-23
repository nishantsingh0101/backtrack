import type { RegexLiteral } from "./parseLiteral.js";

export interface DifferentialResult {
  mismatches: string[];
  reason: string;
}

/**
 * `differential(a, b, n)` for unprovable cases:
 * generate n short strings (<=24 chars) from both regexes' alphabets
 * + random edits; compare test(); return mismatches.
 */
export { differentialIsolated } from "./differentialIsolated.js";

export function differential(
  a: RegexLiteral,
  b: RegexLiteral,
  n: number,
): DifferentialResult {
  const alphabet = buildAlphabet(a.source + b.source);
  const mismatches: string[] = [];
  const seen = new Set<string>();

  const ra = new RegExp(a.source, a.flags);
  const rb = new RegExp(b.source, b.flags);

  const tryString = (s: string): void => {
    if (seen.has(s)) {
      return;
    }
    seen.add(s);
    const ma = ra.test(s);
    const mb = rb.test(s);
    if (ma !== mb) {
      mismatches.push(s);
    }
  };

  // Always include the empty string as a candidate.
  tryString("");

  for (let i = 0; i < n; i += 1) {
    // Generate a short string from alphabet + random edits
    const s = randomFromAlphabetAndEdits(alphabet, 24);
    tryString(s);
  }

  // If no mismatches found, we still report what we tested; reason reflects the attempt
  let reason = "";
  if (mismatches.length > 0) {
    reason = `Found ${mismatches.length} mismatch(es) out of ${seen.size} generated strings`;
  } else {
    reason = `No mismatches found among ${seen.size} generated strings`;
  }

  return { mismatches, reason };
}

/**
 * Pick a short string (up to maxLen chars) from the alphabet with optional random edits.
 * This samples the alphabet + adds a few character-level perturbations.
 */
function randomFromAlphabetAndEdits(alphabet: string[], maxLen: number): string {
  // Base: pick a random length from 1..maxLen (but allow 0 to test empty string)
  const len = Math.floor(Math.random() * (maxLen + 1));
  // Ensure at least 1 char if there's an alphabet; we can also test empty string later.
  let out = "";
  for (let j = 0; j < len; j += 1) {
    const idx = Math.floor(Math.random() * alphabet.length);
    const ch = alphabet[idx] ?? "a";
    out += ch;
  }
  // Occasionally add an edit: mutate one character position (simple: replace with another alphabet char)
  if (out.length > 0 && Math.random() < 0.3 && alphabet.length > 1) {
    const pos = Math.floor(Math.random() * out.length);
    const newIdx = Math.floor(Math.random() * alphabet.length);
    const ch = alphabet[newIdx] ?? "a";
    out = out.slice(0, pos) + ch + out.slice(pos + 1);
  }
  // Trim to maxLen
  return out.slice(0, maxLen);
}

function buildAlphabet(sources: string): string[] {
  const set = new Set<string>();
  for (const ch of sources) {
    if (/[a-zA-Z0-9]/.test(ch)) {
      set.add(ch);
    }
  }
  // Ensure baseline chars
  for (const ch of ["a", "b", "c", "0", "1", " "]) {
    set.add(ch);
  }
  // Include escape-like sequences simple chars
  for (const ch of ["\\n", "\\t", "\\r"]) {
    set.add(ch);
  }
  return [...set];
}
