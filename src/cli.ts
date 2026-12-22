#!/usr/bin/env node

import { doctor } from "./doctor.js";

const COMMANDS = ["run", "drill", "backtest", "report", "doctor"] as const;
export type Command = (typeof COMMANDS)[number];

export type CommandOutcome =
  | { kind: "usage"; exitCode: number }
  | { kind: "unknown"; command: string; exitCode: number }
  | { kind: "doctor"; exitCode: number }
  | { kind: "not-yet"; command: Exclude<Command, "doctor">; exitCode: number };

export function usage(): string {
  return [
    "Usage: backtrack <command> [args]",
    "",
    "Commands:",
    "  run [--until HH:MM] [--max-cases N]   Run the night shift (not yet implemented)",
    "  drill                                 Pull-the-plug demo helper (not yet implemented)",
    "  backtest                              Replay real advisories (not yet implemented)",
    "  report <night>                        Print a morning report (not yet implemented)",
    "  doctor                                Check local environment",
  ].join("\n");
}

function isCommand(value: string): value is Command {
  return (COMMANDS as readonly string[]).includes(value);
}

export function getCommandOutcome(argv: string[]): CommandOutcome {
  const command = argv[2];

  if (!command || command === "--help" || command === "-h") {
    return { kind: "usage", exitCode: command ? 0 : 1 };
  }

  if (!isCommand(command)) {
    return { kind: "unknown", command, exitCode: 1 };
  }

  if (command === "doctor") {
    return { kind: "doctor", exitCode: 0 };
  }

  return { kind: "not-yet", command, exitCode: 0 };
}

async function main(argv: string[]): Promise<void> {
  const outcome = getCommandOutcome(argv);

  switch (outcome.kind) {
    case "usage":
      console.log(usage());
      process.exitCode = outcome.exitCode;
      return;
    case "unknown":
      console.error(`Unknown command: ${outcome.command}`);
      console.error("");
      console.error(usage());
      process.exitCode = outcome.exitCode;
      return;
    case "doctor": {
      const exitCode = await doctor(process.stdout);
      process.exitCode = exitCode;
      return;
    }
    case "not-yet":
      console.log(`${outcome.command}: not yet implemented`);
      process.exitCode = outcome.exitCode;
      return;
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("cli.ts") ||
    process.argv[1].endsWith("cli.js") ||
    process.argv[1].endsWith("backtrack"));

if (isDirectRun) {
  main(process.argv).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`backtrack: ${message}`);
    process.exitCode = 1;
  });
}
