# Feedback notes for Sonar (Tirion) and Future AGI (Omega)
Log things as they happen during the build; the form asks "what worked, what broke, what's missing".

## Tirion
| When (IST) | Worked / Broke / Missing | Note |
|---|---|---|
| 22 Dec | Worked | Windows installer was smooth: per-user, verified SHA-256 and SonarSource signature, CLI + Desktop in one command. |
| 22 Dec | Broke | `service = "openai_compatible"` always calls the Responses API (`POST /responses`). Our free provider only serves Chat Completions, so every request returned 404. No setting switches the wire protocol. |
| 22 Dec | Worked | Workaround: the `vllm` server preset speaks Chat Completions and works against a remote HTTPS OpenAI-compatible URL. |
| 22 Dec | Missing | A documented `wire_api = "chat" | "responses"` option for custom profiles, and an error that names the path it called (it said 'HTML page from an intermediary'). |
| 22 Dec | Broke | With the `vllm` preset, the follow-up request after a tool call was rejected by our provider for one model (beam-contributor); other models were fine. A per-model capability probe (multi-turn tool use) in `tirion doctor --probe` would have caught this in seconds. |
| 22 Dec | Missing | Tirion does not retry a provider 400. Our free provider returns intermittent 400 `request_rejected` (the same request passes on retry), so one flaky reply ended a whole build task. We added a local retrying relay. A configurable retry policy for 4xx-but-transient errors would help. |
| 22 Dec | Broke | Native `google` provider with gemini-2.5-flash: multi-turn tool use fails with Google `INVALID_ARGUMENT: Function call is missing a thought_signature in functionCall parts` (seen on `apply_patch`). Tirion does not pass Gemini's thought signatures back. `--reasoning-effort off` delays it but it still happens later in long sessions. |
| 22 Dec | Broke | Gemini free tier: one Tirion session sent ~1.5M input tokens in 10 min and hit the 250k input-tokens-per-minute limit. The error message explaining the 12k-token framing budget was genuinely helpful. A setting to trim tool schemas / context for small-quota providers would help. |
| 22 Dec | Worked | Error for a wrong `roles.build` told us the exact fix (`profile:freeai/<model>`). |

## Omega
| When (IST) | Worked / Broke / Missing | Note |
|---|---|---|
| 22 Dec | Worked | `runOmegaDurableTaskEpoch` with `FileOmegaDurableTaskJournalStore` gave us crash-safe cases in a few lines: each step is journaled, and after a hard kill (`taskkill /T /F`) the next run skips completed steps and repeats no side effects. |
| 22 Dec | Worked | `planOmegaDurableTaskRecovery` made the resume decision explicit and testable, which let our tests assert the side-effect count stays the same after a crash. |
| 22 Dec | Broke | Our build agent first called `new FileOmegaDurableTaskJournalStore({ filePath })`; the constructor takes a plain string path, and the mistake only surfaced at runtime. An options-object overload or a runtime type check with a clear message would help. |
| 22 Dec | Missing | The package scope is easy to mix up: the real packages are `@future-agi/*`, and the unrelated `@omega` scope on npm is a trap. A warning in the README would save new users time. |
| 22 Dec | Worked | `agent({ handoffs })` mapped cleanly onto our six-agent pipeline, so the handoff order in code matches the diagram in our README. |
| 22 Dec | Missing | A small example of driving a CLI coding agent (like Tirion) as a supervised subagent with timeouts and retries would have saved us an afternoon. |
