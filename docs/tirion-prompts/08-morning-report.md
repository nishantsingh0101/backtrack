# Task 08: the morning report ("Regex Autopsy")
Build only from the journal/events (never from memory). **Use the design system from docs/DESIGN.md and Task 11** (if Task 11 is not done yet, keep the markup semantic so Task 11 can restyle it). One self-contained HTML page (inline CSS, no scripts,
light/dark, readable on a phone) + Markdown copy + optional Discord webhook.
Top line: "Last night: N dangerous regexes found, M fixed and merged with proof, K need you."
Sections: 1) Needs you (each parked case: why, the exact strings that would now behave differently, PR link);
2) Merged (before/after, worst freeze -> new time, equivalence proof, gate); 3) The night's worst regex (big number:
"a 34-character input froze it for >5 s, now 0.2 ms"); 4) What went wrong (failures, Tirion retries, timeouts , 
honest); 5) Crash and resume events; 6) Numbers (shift length, cases, cost if known).
Tone: clear and a little fun ("Tonight's slowest regex took 41 s to say no."). Every claim links to its evidence file.
