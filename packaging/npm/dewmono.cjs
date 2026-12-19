#!/usr/bin/env node
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { writeFileSync, mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const release = require("./release.json");

async function run() {
  const name = "dewmono-" + process.platform + "-" + (process.arch === "x64" ? "amd64" : process.arch);
  const expected = release.hashes[name];
  if (!expected) throw Error("Supported platforms are macOS and Linux on ARM64 and x86-64");
  const url = "https://github.com/DewTools/dewmono/releases/download/" + release.tag + "/" + name;
  const response = await fetch(url);
  if (!response.ok) throw Error("Could not download " + url + " (HTTP " + response.status + ")");
  const data = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(data).digest("hex") !== expected) throw Error("Dew Mono checksum mismatch");
  const dir = mkdtempSync(join(tmpdir(), "dewmono-"));
  try {
    const file = join(dir, name);
    writeFileSync(file, data, { mode: 0o700, flag: "wx" });
    const child = spawnSync(file, process.argv.slice(2), { stdio: "inherit" });
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
