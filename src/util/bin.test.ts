import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveBin, clearBinCache } from "./bin.js";

function withEnv<T>(patch: Record<string, string | undefined>, fn: () => T): T {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(patch)) {
    prev[k] = process.env[k];
    if (v === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = v;
    }
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  }
}

test("resolveBin returns env override and wins over lookup", () => {
  clearBinCache();
  const fake = path.join(os.tmpdir(), "fake-git-override");
  const result = withEnv({ GIT_BIN: fake }, () => resolveBin("git"));
  assert.equal(result, fake);
  clearBinCache();
});

test("resolveBin caches result", () => {
  clearBinCache();
  const fake = path.join(os.tmpdir(), "fake-gh-cached");
  withEnv({ GH_BIN: fake }, () => {
    const first = resolveBin("gh");
    const second = resolveBin("gh");
    assert.equal(first, fake);
    assert.equal(second, fake);
  });
  // After env is removed, cached value should still be returned until cleared.
  const stillCached = resolveBin("gh");
  assert.equal(stillCached, fake);
  clearBinCache();
});

test("resolveBin clearBinCache clears cached value", () => {
  clearBinCache();
  const fake = path.join(os.tmpdir(), "fake-git-clear");
  withEnv({ GIT_BIN: fake }, () => {
    assert.equal(resolveBin("git"), fake);
  });
  clearBinCache();
  // Now without override, it should resolve via lookup or throw - but we can't assume git is missing.
  // Instead verify that a different override is picked up after clear.
  const fake2 = path.join(os.tmpdir(), "fake-git-clear-2");
  const result = withEnv({ GIT_BIN: fake2 }, () => resolveBin("git"));
  assert.equal(result, fake2);
  clearBinCache();
});

test("resolveBin throws clear error when not found", () => {
  clearBinCache();
  // Force lookup to fail by pointing PATH/where to nowhere via a name that won't exist
  // and no override. Use a fake binary name cast through env manipulation isn't possible since
  // BinName is limited. Instead, use GH_BIN absent and override PATH to empty so where/which fails.
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-emptybin-"));
  try {
    withEnv({ GH_BIN: undefined, PATH: emptyDir, Path: emptyDir }, () => {
      assert.throws(
        () => resolveBin("gh"),
        (err: unknown) => {
          assert.ok(err instanceof Error);
          assert.match(err.message, /Could not resolve absolute path for 'gh'/);
          assert.match(err.message, /GH_BIN/);
          return true;
        },
      );
    });
  } finally {
    fs.rmSync(emptyDir, { recursive: true, force: true });
    clearBinCache();
  }
});

test("resolveBin resolves taskkill on Windows via SystemRoot or throws clear error", () => {
  clearBinCache();
  if (process.platform === "win32") {
    const systemRoot = process.env.SystemRoot || "C:\\Windows";
    const expected = path.join(systemRoot, "System32", "taskkill.exe");
    const result = withEnv({ TASKKILL_BIN: undefined }, () => resolveBin("taskkill"));
    assert.equal(result.toLowerCase(), expected.toLowerCase());
  } else {
    // On non-Windows, taskkill is unlikely to exist; with empty PATH it should throw.
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-emptybin-"));
    try {
      withEnv({ TASKKILL_BIN: undefined, PATH: emptyDir }, () => {
        assert.throws(() => resolveBin("taskkill"), /Could not resolve absolute path for 'taskkill'/);
      });
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  }
  clearBinCache();
});
