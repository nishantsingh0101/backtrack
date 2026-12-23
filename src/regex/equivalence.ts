import { DFA, NFA, JS, Words, type ReadonlyNFA, type ReadonlyWord } from "refa";
import type { RegexLiteral } from "./parseLiteral.js";

export interface EquivalenceResult {
  verdict: "equivalent" | "different" | "unprovable";
  examples: string[];
  reason: string;
}

const MAX_NODES = 20000;
const MAX_EXAMPLES = 5;

function hasBackreference(source: string): boolean {
  // \1..\9, \k<name>
  // Be conservative but avoid matching escaped backslashes incorrectly.
  // A simple scan is enough for this use.
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch !== "\\") {
      continue;
    }
    const next = source[i + 1];
    if (next === undefined) {
      break;
    }
    if (/[1-9]/.test(next)) {
      return true;
    }
    if (next === "k" && source[i + 2] === "<") {
      return true;
    }
    // skip escaped char
    i += 1;
  }
  return false;
}

function hasLookaround(source: string): boolean {
  // (?= (? ! (?<= (?<!
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "(" && source[i + 1] === "?") {
      const a = source[i + 2];
      if (a === "=" || a === "!") {
        return true;
      }
      if (a === "<" && (source[i + 3] === "=" || source[i + 3] === "!")) {
        return true;
      }
    }
  }
  return false;
}

function isTopLevelStartAnchor(source: string): boolean {
  if (!source.startsWith("^")) {
    return false;
  }
  // ^ is top-level start anchor here; reject cases where it's escaped? not possible since startsWith("^")
  // But we must not treat [^...] as anchor - startsWith("[") would be false so ok.
  return true;
}

function isTopLevelEndAnchor(source: string): boolean {
  if (!source.endsWith("$")) {
    return false;
  }
  // Ensure the $ is not escaped.
  let backslashes = 0;
  for (let i = source.length - 2; i >= 0 && source[i] === "\\"; i -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 0;
}

function hasMultilineFlag(flags: string): boolean {
  return flags.includes("m");
}

function hasInnerAnchors(source: string): boolean {
  // Detect ^ or $ that are not at top-level start/end in a simple way.
  // We skip the first char if it's ^ and last if it's $ (top-level positions).
  // Also ignore chars inside character classes and escapes.
  const start = isTopLevelStartAnchor(source) ? 1 : 0;
  const end = isTopLevelEndAnchor(source) ? source.length - 1 : source.length;
  let inCharClass = false;
  for (let i = start; i < end; i += 1) {
    const ch = source[i];
    if (ch === "\\") {
      i += 1; // skip escaped char
      continue;
    }
    if (inCharClass) {
      if (ch === "]") {
        inCharClass = false;
      }
      continue;
    }
    if (ch === "[") {
      inCharClass = true;
      continue;
    }
    if (ch === "^" || ch === "$") {
      return true;
    }
  }
  return false;
}

function normalizeForJSSemantics(literal: RegexLiteral): { source: string; flags: string } | "unprovable" {
  const { source, flags } = literal;

  if (hasBackreference(source)) {
    return "unprovable";
  }
  if (hasLookaround(source)) {
    return "unprovable";
  }

  const multiline = hasMultilineFlag(flags);
  const anchoredStart = isTopLevelStartAnchor(source);
  const anchoredEnd = isTopLevelEndAnchor(source);

  if (multiline && (anchoredStart || anchoredEnd || hasInnerAnchors(source))) {
    // multiline with anchors changes semantics in ways we don't model here
    return "unprovable";
  }
  if (hasInnerAnchors(source)) {
    // inner anchors without multiline are rare but still tricky; be conservative
    return "unprovable";
  }

  // Model JS test() search semantics:
  // - keep a top-level leading ^ / trailing $ as anchors
  // - otherwise wrap as [\s\S]*(?:src)[\s\S]*
  let inner = source;
  const keepStart = anchoredStart;
  const keepEnd = anchoredEnd;

  if (keepStart) {
    inner = inner.slice(1);
  }
  if (keepEnd) {
    // Recompute end anchor on the possibly-sliced string
    if (inner.endsWith("$")) {
      // ensure not escaped
      let backslashes = 0;
      for (let i = inner.length - 2; i >= 0 && inner[i] === "\\"; i -= 1) {
        backslashes += 1;
      }
      if (backslashes % 2 === 0) {
        inner = inner.slice(0, -1);
      }
    }
  }

  // Model JS test() search semantics:
  // - keep a top-level leading ^ / trailing $ as anchors (full-string match on that side)
  // - otherwise wrap as [\s\S]*(?:src)[\s\S]*
  // We do NOT emit ^/$ characters; refa NFAs are full-match automata.
  let modeled = "";
  if (!keepStart) {
    modeled += "[\\s\\S]*";
  }
  modeled += "(?:" + inner + ")";
  if (!keepEnd) {
    modeled += "[\\s\\S]*";
  }

  // Normalize flags for refa: keep i, m, u, s, v as relevant; refa/JS parser handles them.
  // But we must avoid 'g','y','d' affecting parsing in odd ways; they don't affect language.
  const normalizedFlags = [...new Set(flags.split(""))]
    .filter((f) => "imsuv".includes(f))
    .join("");

  return { source: modeled, flags: normalizedFlags };
}

function parseToNFA(literal: { source: string; flags: string }): ReadonlyNFA {
  const parser = JS.Parser.fromLiteral({ source: literal.source, flags: literal.flags });
  const { expression, maxCharacter } = parser.parse({
    backreferences: "throw",
  });
  return NFA.fromRegex(expression, { maxCharacter }, { assertions: "throw", unknowns: "throw" });
}

function toDFA(nfa: ReadonlyNFA): DFA {
  // DFA.fromFA takes a TransitionIterable; use LimitedNodeFactory to cap size.
  return DFA.fromFA(nfa, new DFA.LimitedNodeFactory(MAX_NODES));
}

function pickExample(dfa: DFA): string | null {
  // Find a shortest accepted word, if any.
  // DFA.words() yields words as number arrays (char codes) in some refa versions;
  // iterate safely.
  const iter = dfa.words();
  const next = iter[Symbol.iterator]().next();
  if (next.done) {
    return null;
  }
  const word = next.value as ReadonlyWord;
  return wordToString(word);
}

function wordToString(word: ReadonlyWord): string {
  // ReadonlyWord is readonly number[] (code points)
  let out = "";
  for (const cp of word) {
    if (typeof cp === "number") {
      out += String.fromCodePoint(cp);
    }
  }
  return out;
}

function collectExamples(dfa: DFA, limit: number): string[] {
  const out: string[] = [];
  for (const word of dfa.words()) {
    out.push(wordToString(word as ReadonlyWord));
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}

function dfaIsEmpty(dfa: DFA): boolean {
  return dfa.isEmpty;
}

function buildCounterexamples(a: DFA, b: DFA): string[] {
  // Examples in A \ B and B \ A
  const examples: string[] = [];

  const aNotB = DFA.fromFA(NFA.fromIntersection(a, complementDfa(b)), new DFA.LimitedNodeFactory(MAX_NODES));
  aNotB.minimize();
  for (const ex of collectExamples(aNotB, MAX_EXAMPLES)) {
    examples.push(ex);
    if (examples.length >= MAX_EXAMPLES) {
      return examples;
    }
  }

  const bNotA = DFA.fromFA(NFA.fromIntersection(b, complementDfa(a)), new DFA.LimitedNodeFactory(MAX_NODES));
  bNotA.minimize();
  for (const ex of collectExamples(bNotA, MAX_EXAMPLES)) {
    if (!examples.includes(ex)) {
      examples.push(ex);
    }
    if (examples.length >= MAX_EXAMPLES) {
      break;
    }
  }
  return examples;
}

function complementDfa(dfa: DFA): DFA {
  // DFA.complement mutates; work on a copy.
  const copy = dfa.copy();
  copy.complement();
  // Ensure total? complement() on a DFA from refa should handle trap state.
  return copy;
}

export function equivalence(a: RegexLiteral, b: RegexLiteral): EquivalenceResult {
  // Fast path: syntactically identical
  if (a.source === b.source && a.flags === b.flags) {
    return { verdict: "equivalent", examples: [], reason: "identical literals" };
  }

  // Backreference guard (spec requires unprovable)
  if (hasBackreference(a.source) || hasBackreference(b.source)) {
    return {
      verdict: "unprovable",
      examples: [],
      reason: "backreferences are not supported for equivalence (refa can mis-model them)",
    };
  }

  const normA = normalizeForJSSemantics(a);
  const normB = normalizeForJSSemantics(b);
  if (normA === "unprovable" || normB === "unprovable") {
    return {
      verdict: "unprovable",
      examples: [],
      reason: "regex uses features not safely modelable for equivalence (lookaround, multiline anchors, or inner anchors)",
    };
  }

  try {
    const nfaA = parseToNFA(normA);
    const nfaB = parseToNFA(normB);

    const dfaA = toDFA(nfaA);
    const dfaB = toDFA(nfaB);

    dfaA.minimize();
    dfaB.minimize();

    if (dfaA.structurallyEqual(dfaB)) {
      return { verdict: "equivalent", examples: [], reason: "minimized DFAs are structurally equal" };
    }

    // Different: produce counterexamples from symmetric difference
    const examples = buildCounterexamples(dfaA, dfaB);
    // Fallback: if we couldn't extract from DFA words (should be rare), do a small differential probe
    if (examples.length === 0) {
      const fallback = differentialProbe(a, b, 200);
      if (fallback.length > 0) {
        return {
          verdict: "different",
          examples: fallback.slice(0, MAX_EXAMPLES),
          reason: "DFAs differ; counterexample found by differential probe",
        };
      }
      return {
        verdict: "different",
        examples: [],
        reason: "minimized DFAs differ structurally but no short counterexample was extracted",
      };
    }

    return {
      verdict: "different",
      examples: examples.slice(0, MAX_EXAMPLES),
      reason: "minimized DFAs differ; counterexample(s) from symmetric difference",
    };
  } catch (err) {
    // Any construction/limit error => unprovable (conservative)
    const message = err instanceof Error ? err.message : String(err);
    // If it was a node limit / too many nodes / unsupported, treat as unprovable
    return {
      verdict: "unprovable",
      examples: [],
      reason: `equivalence check failed: ${message}`,
    };
  }
}

function differentialProbe(a: RegexLiteral, b: RegexLiteral, n: number): string[] {
  const alphabet = buildAlphabet(a.source + b.source);
  const mismatches: string[] = [];
  const seen = new Set<string>();
  const rng = makeRng(0xC0FFEE);

  for (let i = 0; i < n; i += 1) {
    const s = randomString(alphabet, rng, 24);
    if (seen.has(s)) {
      continue;
    }
    seen.add(s);
    const ra = new RegExp(a.source, a.flags);
    const rb = new RegExp(b.source, b.flags);
    const ma = ra.test(s);
    const mb = rb.test(s);
    if (ma !== mb) {
      mismatches.push(s);
      if (mismatches.length >= MAX_EXAMPLES) {
        break;
      }
    }
  }
  return mismatches;
}

function buildAlphabet(sources: string): string[] {
  const set = new Set<string>();
  for (const ch of sources) {
    if (/[a-zA-Z0-9]/.test(ch)) {
      set.add(ch);
    }
  }
  // Ensure we have some baseline chars
  for (const ch of ["a", "b", "c", "0", "1", " "]) {
    set.add(ch);
  }
  // Include empty-string producer by allowing empty generation
  return [...set];
}

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomString(alphabet: string[], rng: () => number, maxLen: number): string {
  const len = Math.floor(rng() * (maxLen + 1));
  let out = "";
  for (let i = 0; i < len; i += 1) {
    const idx = Math.floor(rng() * alphabet.length);
    out += alphabet[idx] ?? "a";
  }
  return out;
}

// Re-export a small helper for tests / internal use
export const _internal = {
  hasBackreference,
  hasLookaround,
  normalizeForJSSemantics,
};

export { equivalenceIsolated } from "./equivalenceIsolated.js";
