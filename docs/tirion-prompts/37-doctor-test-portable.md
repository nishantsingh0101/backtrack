Fix two tests that fail on Linux CI (GitHub Actions ubuntu-latest) but pass on Windows.

src/doctor.test.ts, tests "checkTirionBinary uses TIRION_BIN absolute path when it exists" and "checkTirionBinary fails when absolute TIRION_BIN is missing", use the Windows path "C:/tools/tirion.exe" as an absolute path. On Linux, path.isAbsolute("C:/tools/tirion.exe") is false, so checkTirionBinary correctly goes down the PATH branch and calls the runner, and the tests fail with "runner should not be called for existing absolute TIRION_BIN".

Fix only the tests: build the absolute path in a platform-neutral way, for example `const fakeBin = path.join(os.tmpdir(), "tools", process.platform === "win32" ? "tirion.exe" : "tirion")` (import path and os), and use it in both tests (as the TIRION_BIN value, in the fileExists stub, and in the expected detail). Do not change src/doctor.ts.
Also search all *.test.ts files for other hard-coded Windows absolute paths (like "C:/" or "C:\\") that are used as absolute paths in assertions about isAbsolute behaviour, and make them platform-neutral the same way; leave paths that are only data (strings in logs or reports) alone.
Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not edit README.md, docs/ or runs/. Do not commit.
