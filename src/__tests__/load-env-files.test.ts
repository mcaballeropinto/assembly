import { describe, it, expect, afterEach } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join, resolve } from "path";

const KEY = "ASSEMBLY_LOAD_ENV_PROBE";
const PATHS_MODULE = resolve(import.meta.dir, "..", "paths.ts");

let root = "";

function probe(workFiles: Record<string, string>): string {
  root = mkdtempSync(join(tmpdir(), "load-env-"));
  const home = join(root, "home");
  const start = join(root, "start");
  const work = join(root, "work");
  for (const dir of [home, start, work]) mkdirSync(dir);
  writeFileSync(join(home, ".secrets.env"), `${KEY}=from-secrets-file\n`);
  for (const [name, content] of Object.entries(workFiles)) {
    writeFileSync(join(work, name), content);
  }

  const script = `
    import { loadEnvFiles } from ${JSON.stringify(PATHS_MODULE)};
    process.chdir(${JSON.stringify(work)});
    loadEnvFiles();
    console.log(process.env.${KEY} ?? "unset");
  `;
  const child = Bun.spawnSync([process.execPath, "-e", script], {
    cwd: start,
    env: { HOME: home, PATH: process.env.PATH ?? "" },
  });
  expect(child.exitCode).toBe(0);
  return child.stdout.toString().trim();
}

describe("loadEnvFiles", () => {
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("does not read ~/.secrets.env", () => {
    expect(probe({})).toBe("unset");
  });

  it("reads .env of the working directory", () => {
    expect(probe({ ".env": `${KEY}=from-cwd-env\n` })).toBe("from-cwd-env");
  });
});
