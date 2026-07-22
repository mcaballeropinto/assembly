import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "fs";
import { resolve } from "path";
import { assertBuiltBundle } from "./check-dashboard-release";

const TEMP_DIR = resolve("/tmp", `assembly-dashboard-release-test-${Date.now()}-${process.pid}`);

afterEach(() => rmSync(TEMP_DIR, { recursive: true, force: true }));

function writeBundle(js: string): string {
  const distDir = resolve(TEMP_DIR, crypto.randomUUID());
  const assetsDir = resolve(distDir, "assets");
  mkdirSync(assetsDir, { recursive: true });
  writeFileSync(
    resolve(distDir, "index.html"),
    '<!doctype html><script type="module" src="/assets/index.js"></script><link rel="stylesheet" href="/assets/index.css">',
  );
  writeFileSync(resolve(assetsDir, "index.js"), js);
  writeFileSync(resolve(assetsDir, "index.css"), ".dashboard { display: block; }\n");
  return distDir;
}

describe("dashboard release check", () => {
  const validBundle = "console.log('Overview', 'Activity', 'Loading overview...', 'No lines discovered.')";

  test("accepts a built dashboard with required markers", () => {
    expect(() => assertBuiltBundle(writeBundle(validBundle))).not.toThrow();
  });

  test("rejects a stale smoke bundle", () => {
    expect(() => assertBuiltBundle(writeBundle(`${validBundle}; console.log('shadcn/ui smoke check')`)))
      .toThrow(/banned placeholder text/);
  });

  test("rejects an index that references a missing asset", () => {
    const distDir = resolve(TEMP_DIR, crypto.randomUUID());
    mkdirSync(resolve(distDir, "assets"), { recursive: true });
    writeFileSync(resolve(distDir, "index.html"), '<script src="/assets/missing.js"></script>');
    expect(() => assertBuiltBundle(distDir)).toThrow(/missing asset/);
  });
});
