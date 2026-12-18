import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { strToU8, unzipSync, zipSync } from "fflate";
import { create } from "fontkit";
import { family, readPlan, readRelease, hash } from "../scripts/family.ts";
import { downloadUrl, webfonts } from "../scripts/webfonts.ts";

const plan = readPlan("../font");
const zip = "../font/dist/" + plan.name + ".zip";
const bytes = readFileSync(zip);
const entries = unzipSync(bytes);
const key = (name: string) => plan.name + "/" + name;
const name = key("ttf/DewMono/DewMono-Regular.ttf");

test("reject broken archives with a specific file name", () => {
  const damaged = { ...entries };
  delete damaged[name];
  assert.throws(
    () => readRelease(zipSync(damaged, { level: 0 }), plan),
    /Missing ttf\/DewMono\/DewMono-Regular/,
  );
  const manifest = key("SHA256SUMS");
  const sums = Buffer.from(entries[manifest]).toString();
  const tamper = (changes: typeof entries) =>
    readRelease(zipSync({ ...entries, ...changes }, { level: 0 }), plan);
  assert.throws(() => tamper({ [name]: entries[name].slice(0, 100) }), /mismatch.*Regular/);
  const row = sums.split("\n").find((line) => line.endsWith("Regular.ttf"));
  assert.throws(() => tamper({ [manifest]: strToU8(sums + row + "\n") }), /Duplicate.*Regular/);
  assert.throws(() => readRelease(bytes, { ...plan, version: "0.0.0" }), /Regular.ttf.*version/);
  const record = key("faces.json");
  const raw = Buffer.from(entries[record]).toString();
  const wrong = strToU8(raw.replace(hash(entries[name]), "a".repeat(64)));
  assert.throws(
    () => tamper({ [record]: wrong, [manifest]: strToU8(sums.replace(hash(entries[record]), hash(wrong))) }),
    /Regular.ttf.*faces.json/,
  );
});

test("preview a complete local family without a release, reject missing and incorrect faces", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "dew-preview-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "src"));
  copyFileSync("../font/src/build-plan.toml", join(root, "src/build-plan.toml"));
  const dir = join(root, "dist/ttf");
  for (const family of ["DewMono", "DewMonoCursive"]) mkdirSync(join(dir, family), { recursive: true });
  for (const { file } of plan.faces) writeFileSync(join(dir, file), entries[key("ttf/" + file)]);
  assert.throws(() => family(root, false), /Check the release package.*zip/);
  const { meta } = await webfonts(root, true);
  assert.equal(meta.download, null);
  assert.equal(meta.nerdDownload, null);
  assert.ok(meta.faces.every((f) => f.preview));
  writeFileSync(join(dir, "DewMono/DewMono-Italic.ttf"), entries[name]);
  assert.throws(() => family(root, true), /DewMono-Italic.ttf.*Italic version/);
  rmSync(join(dir, "DewMono/DewMono-Italic.ttf"));
  assert.throws(() => family(root, true), /Missing .*Italic.ttf/);
  copyFileSync(zip, join(root, "dist", plan.name + ".zip"));
  writeFileSync(join(dir, "DewMono/DewMono-Italic.ttf"), entries[name]);
  assert.throws(() => family(root, false), /Check the release package.*DewMonoNerd/);
  const nerdZip = readPlan(root, true).name + ".zip";
  copyFileSync(zip, join(root, "dist", nerdZip));
  assert.throws(() => family(root, false), /DewMonoNerd.*Missing/);
  copyFileSync(join("../font/dist", nerdZip), join(root, "dist", nerdZip));
  assert.ok(family(root, false).selected.every((face) => !face.preview));
});

test("downloads point to the GitHub asset for the specific deployment", () => {
  const base = "https://github.com/DewTools/dewmono/releases/download/";
  assert.equal(downloadUrl("1.0.0"), base + "v1.0.0/DewMono-1.0.0.zip");
  assert.equal(downloadUrl("1.0.0", "v1.0.0-build.2"), base + "v1.0.0-build.2/DewMono-1.0.0.zip");
  assert.equal(downloadUrl("1.2.0", "v1.2.0-build.2", true), base + "v1.2.0-build.2/DewMonoNerd-1.2.0.zip");
  assert.throws(() => downloadUrl("1.2.0", "v1.1.0", true), /does not match/);
  assert.throws(() => downloadUrl("1.0.0", "v1.0.1"), /does not match/);
});

test("all web fonts retain the complete maps and features of their release TTFs", async () => {
  const { meta, assets, css } = await webfonts("../font", false);
  assert.equal(meta.download, downloadUrl(plan.version, process.env.DEW_RELEASE_TAG));
  assert.equal(meta.nerdDownload, downloadUrl(plan.version, process.env.DEW_RELEASE_TAG, true));
  assert.ok(![...assets.keys()].some((path) => path.endsWith(".zip")));
  assert.equal(plan.faces.length, 40);
  assert.equal(meta.faces.length, 30);
  const webFaces = plan.faces.filter((f) => f.web);
  assert.equal(new Set(meta.faces.map((f) => f.cssFamily + f.weight + f.italic)).size, 30);
  assert.equal(css.match(/@font-face/g)?.length, 30);
  for (const [i, face] of meta.faces.entries()) {
    const ttf = create(entries[key("ttf/" + webFaces[i].file)]);
    const web = create(assets.get(face.url.slice(1))!);
    assert.ok(ttf.type === "TTF" && web.type === "WOFF2");
    assert.equal(web.postscriptName, ttf.postscriptName);
    assert.deepEqual(web.characterSet, ttf.characterSet);
    assert.deepEqual(web.availableFeatures, ttf.availableFeatures);
    assert.ok(web.availableFeatures.includes("TXTR") && web.availableFeatures.includes("calt"));
  }
});
