#!/usr/bin/env node
/**
 * Reads node --test --experimental-test-coverage text output from stdin,
 * finds the "all files" row, parses line coverage % and exits 1 if below threshold.
 *
 * Usage: node --test --experimental-test-coverage ... | node scripts/check-coverage.mjs 80
 *   or:  node scripts/check-coverage.mjs 80 < coverage.txt
 *
 * No regex with nested quantifiers. Split on "|".
 */

import fs from "node:fs";

const thresholdArg = process.argv[2];
const threshold = thresholdArg === undefined ? 80 : Number(thresholdArg);
if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
  console.error(`check-coverage: invalid threshold: ${thresholdArg ?? "(missing)"}`);
  process.exit(2);
}

function readStdin() {
  try {
    return fs.readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

const input = readStdin();
if (!input.trim()) {
  console.error("check-coverage: no coverage output received on stdin");
  process.exit(2);
}

// Node test coverage table rows look like:
// ℹ all files          |   85.23 |   90.12 |
// or on some versions:
// all files | 85.23 | 90.12 |
const lines = input.split(/\r?\n/);
let allFilesLine = null;
for (const line of lines) {
  const lower = line.toLowerCase();
  if (lower.includes("all files") && line.includes("|")) {
    allFilesLine = line;
    break;
  }
}

if (allFilesLine === null) {
  console.error("check-coverage: could not find 'all files' row in coverage output");
  process.exit(2);
}

// Split on "|" and extract numeric cells.
// Typical columns: name | line % | branch % | funcs % |
const parts = allFilesLine.split("|").map((p) => p.trim()).filter((p) => p.length > 0);
// parts[0] is the label (e.g. "ℹ all files" or "all files")
// parts[1] should be line coverage percent
if (parts.length < 2) {
  console.error(`check-coverage: could not parse coverage row: ${allFilesLine}`);
  process.exit(2);
}

// Find the first part that looks like a number (skip label)
let linePct = null;
for (let i = 1; i < parts.length; i += 1) {
  const cleaned = parts[i].replace(/%/g, "").trim();
  const num = Number(cleaned);
  if (cleaned !== "" && Number.isFinite(num)) {
    linePct = num;
    break;
  }
}

if (linePct === null) {
  console.error(`check-coverage: could not parse line coverage percent from: ${allFilesLine}`);
  process.exit(2);
}

console.log(`coverage: all files line ${linePct}% (threshold ${threshold}%)`);
if (linePct < threshold) {
  console.error(`coverage: FAIL - line coverage ${linePct}% is below threshold ${threshold}%`);
  process.exit(1);
}
console.log("coverage: PASS");
