# Task 02 — regex toolkit (the heart of the Witness)
Create src/regex/ with tests. Pure functions, no network.
1. `parseLiteral(s)` "/src/flags" -> {source, flags} | null; validates with new RegExp.
2. `checkRegex({source, flags})` -> recheck result {status: safe|vulnerable|unknown, complexity, attack}.
3. `timeAttack(regex, attack, timeoutMs)` -> ms | "timeout". MUST run in a child process (spawn node) reading
   the regex+attack from a temp JSON file (attack strings can be 70k chars; never pass them on the command line).
   Only a real timeout counts as "timeout"; a spawn error is an error, not a hang.
4. `growthCurve(regex, attack, lengths=[1000,5000,20000,50000])` -> [{len, ms}] (trim/repeat the pump part).
5. `equivalence(a, b)` -> {verdict: equivalent|different|unprovable, examples: string[] (<=5), reason}.
   Use refa: model JS test() search semantics — keep a top-level leading `^` / trailing `$` as anchors, otherwise
   wrap as `[\s\S]*(?:src)[\s\S]*`; multiline flag with anchors, inner anchors, lookarounds -> unprovable.
   **Backreferences (\1..\9, \k<name>) MUST return unprovable** (refa can silently mis-model them).
   DFA via `DFA.fromFA(nfa, new DFA.LimitedNodeFactory(20000))`, `minimize()`, `structurallyEqual()`.
   For `different`, produce example strings from the symmetric difference (intersect a with complement of b and
   vice versa, take shortest words).
6. `differential(a, b, n)` for unprovable cases: generate n short strings (<=24 chars) from both regexes' alphabets
   + random edits; compare `test()`; return mismatches.
Required tests (all must pass):
- `^(a+)+$` vs `^a+$` -> equivalent; `^(a+)+$` vs `^a*$` -> different (example includes "");
- `(ab|a)+c` vs `a(?:b?a)*b?c` -> equivalent (unanchored); `a` vs `^a` -> different;
- `^[a-z]+$`/i vs `^[A-Za-z]+$` -> equivalent; `(?=a)a` vs `a` -> unprovable; `(a)\1` vs `aa` -> unprovable;
- timeAttack(`^(a+)+$`, 32 x "a" + "\u0000", 2000) -> "timeout"; timeAttack(`^a+$`, same) < 50 ms;
- a 70,000-character attack string works (no command-line length error).
