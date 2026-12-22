# Task 09 — backtest on real advisories
`backtrack backtest`: read data/advisories.json (vulnerable regex, fixed regex, package, CVE) and run Prosecutor ->
Fixer (Tirion) -> Witness on each vulnerable regex in a scratch dir. Output data/backtest.json + a report section:
detected X/Y, Tirion fix linear Z/Y, proven equivalent to the original W, differs-from-maintainer-fix V
(compare Tirion's regex to the maintainers' official fix with equivalence()). Resume-safe via the journal.
