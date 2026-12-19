// Run immediately before deploying the Worker, after publishing the GitHub release.
// No credentials here. A visitor must be able to fetch every file the commands need.
import { readFileSync, writeFileSync } from "node:fs";
import { hash, readPlan } from "./family.ts";
import { downloadUrl } from "./webfonts.ts";

export async function verifyDownloads(base: string, version: string, get = fetch) {
  const sums = await get(base + "SHA256SUMS");
  if (sums.status === 404) return null;
  if (!sums.ok) throw Error("Could not check the CLI release, HTTP " + sums.status);
  const manifest = await sums.text();
  async function verified(name: string) {
    const response = await get(base + name);
    if (!response.ok) throw Error(name + " is unavailable, HTTP " + response.status);
    const data = Buffer.from(await response.arrayBuffer());
    if (!manifest.split("\n").includes(hash(data) + "  " + name))
      throw Error("Checksum mismatch for " + name);
    return data;
  }
  for (const os of ["darwin", "linux"]) {
    for (const arch of ["arm64", "amd64"]) await verified("dewmono-" + os + "-" + arch);
  }
  const install = await verified("install");
  const tgz = await verified("dewmono-" + version + ".tgz");
  // Use the identical GitHub release package via our own domain until npm's latest tag matches.
  const npm = await get("https://registry.npmjs.org/dewmono/-/dewmono-" + version + ".tgz");
  const latest = await get("https://registry.npmjs.org/dewmono/latest");
  const published =
    npm.ok &&
    latest.ok &&
    (await latest.json()).version === version &&
    tgz.equals(Buffer.from(await npm.arrayBuffer()));
  return { install, tgz, spec: published ? "dewmono" : "https://mono.dew.tools/dewmono-" + version + ".tgz" };
}

if (import.meta.main) {
  const { version } = readPlan("../font");
  const tag = process.env.DEW_RELEASE_TAG ?? "v" + version;
  const base = new URL(".", downloadUrl(version, tag)).href;
  const result = await verifyDownloads(base, tag.slice(1));
  if (result) {
    writeFileSync("dist/install", result.install);
    writeFileSync("dist/dewmono-" + tag.slice(1) + ".tgz", result.tgz);
    console.log("Verified public downloads for " + tag + " and npx " + result.spec);
  } else {
    console.warn("The CLI release is private or unavailable. Hiding install commands.");
  }
  const html = readFileSync("dist/index.html", "utf8");
  writeFileSync(
    "dist/index.html",
    html.replace(/data-installer="[^"]*"/, 'data-installer="' + (result?.spec ?? "") + '"'),
  );
}
