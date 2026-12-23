#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(SCRIPT_DIR, "..");
const SRC_REPORT = path.join(WORKSPACE_ROOT, "src", "report");
const DIST_REPORT = path.join(WORKSPACE_ROOT, "dist", "report");

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "fixtures") {
        await walk(full);
      }
      continue;
    }
    if (!entry.isFile()) continue;
    if (/.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) continue;
    const dest = path.join(DIST_REPORT, path.relative(SRC_REPORT, full));
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(full, dest);
  }
}

await walk(SRC_REPORT);
