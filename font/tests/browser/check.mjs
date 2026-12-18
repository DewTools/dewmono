import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { basename, dirname, join, resolve, extname, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const project = await readFile(join(root, "pyproject.toml"), "utf8");
const version = /^version = "([^"]+)"$/m.exec(project)[1];
const nerd = process.argv.includes("--nerd");
const edition = nerd ? "DewMonoNerd" : "DewMono";
const evidence = join(root, "evidence", version, nerd ? "nerd" : "");
await mkdir(evidence, {recursive:true});
const work = await mkdtemp(join(tmpdir(), "dew-mono-proof-"));
const archive = edition + "-" + version;
const extracted = join(work, archive);
const types = {".ttf":"font/ttf",".html":"text/html",".css":"text/css",".js":"application/javascript"};
const fontHashes = new Map();
const app = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const route = decodeURIComponent(url.pathname);
    let path;
    if (route === "/") path = join(here, "proof.html");
    for (const [prefix, directory] of [["/ttf/",join(extracted,"ttf")], ["/deps/",join(here,"node_modules")]]) {
      if (route.startsWith(prefix)) {
        const candidate = resolve(directory, route.slice(prefix.length));
        if (candidate.startsWith(directory + sep)) path = candidate;
      }
    }
    if (!path) { res.writeHead(404).end(); return; }
    const content = await readFile(path);
    if (extname(path) === ".ttf") fontHashes.set(basename(path), createHash("sha256").update(content).digest("hex"));
    res.writeHead(200, {"Content-Type": types[extname(path)] ?? "application/octet-stream"});
    res.end(content);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => app.listen(0, "127.0.0.1", resolve));
let browser;
try {
  execFileSync("python3", ["-m", "zipfile", "-e", join(root, "dist", archive + ".zip"), work]);
  browser = await chromium.launch({executablePath:process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless:true});
  const errors = [];
  const validated = JSON.parse(await readFile(join(evidence, "faces.json"), "utf8"));
  const report = {version, chromium:browser.version(), editor:"CodeMirror 5.65.21", terminal:"hterm (libapps 1.70.0)", fontSizePx:16, families:{}};
  for (const base of ["Dew Mono", "Dew Mono Cursive"]) {
    const family = base + (nerd ? " Nerd" : "");
    const prefix = family.replaceAll(" ", "");
    const psFamily = family.replaceAll(" ", "-");
    const query = new URLSearchParams({family});
    const page = await browser.newPage({viewport:{width:800,height:360}, deviceScaleFactor:2});
    page.on("console", msg => { if (msg.type() === "warning" || msg.type() === "error") console.error(msg.text()); });
    page.on("pageerror", err => { errors.push(err.message); console.error(err.message); });
    await page.goto(`http://127.0.0.1:${app.address().port}/?${query}`);
    await page.waitForFunction(() => window.termReady === true, null, {timeout:18000});
    const frame = page.frames().find(f => f.parentFrame());
    const rows = frame.locator("x-row").filter({hasText:"first refresh diff minimum"});
    assert.equal(await rows.count(), 2);
    const editor = page.locator(".CodeMirror-line").first();
    const sampleText = await editor.innerText();
    assert.deepEqual(await rows.allTextContents(), [sampleText, sampleText], "Terminal sample wrapped or changed");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root: doc } = await cdp.send("DOM.getDocument", {depth:-1,pierce:true});
    async function platformFont(selector, nodeId) {
      const node = await cdp.send("DOM.querySelector", {nodeId,selector});
      const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", {nodeId:node.nodeId});
      assert(fonts.length && fonts.every(f => f.isCustomFont && f.familyName.includes("Dew Mono")), JSON.stringify(fonts));
      return fonts.map(f => f.postScriptName);
    }
    const iframe = await cdp.send("DOM.querySelector", {nodeId:doc.nodeId,selector:"iframe"});
    const described = await cdp.send("DOM.describeNode", {nodeId:iframe.nodeId,depth:1,pierce:true});
    const inner = described.node.contentDocument.nodeId;
    const familyReport = {sample:sampleText, features:{}};
    const shots = [];
    for (const enabled of [false, true]) {
      await page.evaluate(v => setHealing(v), enabled);
      const record = {};
      for (const [label, element] of [["editor",editor],["italic",rows.nth(0)],["boldItalic",rows.nth(1)]]) {
        const details = await element.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const child = el.querySelector("span") || el;
          const cs = getComputedStyle(child);
          return {width:range.getBoundingClientRect().width, lineHeight:cs.lineHeight, features:cs.fontFeatureSettings, style:cs.fontStyle, weight:cs.fontWeight};
        });
        // Record only the text region. Cursor and blink states must not affect the proof.
        const bounds = await element.boundingBox();
        const clip = {x:Math.floor(bounds.x),y:Math.floor(bounds.y),width:Math.ceil(details.width),height:Math.ceil(bounds.height)};
        const data = await page.screenshot({clip});
        if (enabled) assert(!data.equals(shots.shift()), label + " did not respond to TXTR");
        else shots.push(data);
        record[label] = details;
      }
      record.editor.fonts = await platformFont(".CodeMirror-line > span",doc.nodeId);
      record.italic.fonts = await platformFont("x-row span[style*='italic']",inner);
      record.boldItalic.fonts = await platformFont("x-row span[style*='bold']",inner);
      for (const label of ["editor", "italic", "boldItalic"]) {
        const bold = label === "boldItalic";
        const file = `${prefix}-UltraCondensed${bold ? "Bold" : ""}Italic.ttf`;
        const expected = `${psFamily}${bold ? "-Bold" : ""}-UltraCondensed-Italic`;
        assert.deepEqual(record[label].fonts, [expected]);
        assert(fontHashes.has(file), "Missing font response for " + file);
        record[label].file = file;
        record[label].sha256 = fontHashes.get(file);
      }
      familyReport.features[enabled ? "on" : "off"] = record;
      await page.locator("#terminal").screenshot({path:join(evidence,`${prefix}-terminal-${enabled ? "on":"off"}.png`)});
    }
    for (const name of ["editor","italic","boldItalic"]) {
      assert.equal(familyReport.features.on[name].width, familyReport.features.off[name].width);
      const face = familyReport.features.on[name];
      assert.equal(face.sha256, validated.faces[face.file.slice(0, -4)].sha256);
    }
    report.families[family] = familyReport;
    await page.close();
  }
  // Open the same file a reader gets after extraction, without a web server.
  const specimen = await browser.newPage({viewport:{width:1280, height:880}, offline:true});
  specimen.on("pageerror", err => errors.push(err.message));
  await specimen.goto(pathToFileURL(join(extracted, "specimen.html")).href);
  const sample = "first light   minimum   0O1il   ->" + (nerd ? " \ue725 \uf07b \uf09b \u{f0179} → ⟶" : "");
  if (nerd) assert.ok((await specimen.locator("#sample").inputValue()).includes("\uf07b"));
  await specimen.locator("#sample").fill(sample);
  await specimen.locator("#heal").check();
  await specimen.locator("#liga").check();
  await specimen.locator("#theme").click();
  report.specimen = {};
  for (const cut of ["", "SemiCondensed", "Condensed", "ExtraCondensed", "UltraCondensed"]) {
    await specimen.locator("#width").selectOption({value:cut});
    const styles = await specimen.locator("pre").evaluateAll(async elements => {
      await document.fonts.ready;
      return Promise.all(elements.map(async el => {
        const css = getComputedStyle(el);
        const font = [css.fontStyle, css.fontWeight, css.fontSize, css.fontFamily].join(" ");
        const fonts = await document.fonts.load(font, el.textContent);
        return [el.textContent, fonts.map(f => [f.family, f.style, f.weight, f.status])];
      }));
    });
    const expected = ["400", "700"].flatMap(weight => [
      ["Dew", "normal", weight], ["Dew", "italic", weight], ["DewCursive", "italic", weight]
    ]);
    assert.deepEqual(styles, expected.map(([family, slant, weight]) =>
      [sample, [[family + cut, slant, weight, "loaded"]]]));
    report.specimen[cut || "Normal"] = styles.map(([, fonts]) => fonts[0]);
  }
  await specimen.locator("button[type=reset]").click();
  await specimen.locator("#theme").click();
  await specimen.waitForFunction(() => document.querySelector("pre").textContent.startsWith("const "));
  await specimen.evaluate(() => document.fonts.ready);
  await specimen.screenshot({path:join(evidence,"specimen.png"),fullPage:true});
  await specimen.setViewportSize({width:375,height:720});
  await specimen.reload();
  assert.equal(await specimen.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await specimen.locator("#error").textContent(), "");
  assert.deepEqual(errors,[]);
  await writeFile(join(evidence,"applications.json"),JSON.stringify(report,null,2)+"\n");
  console.log(edition, "passed in CodeMirror and hterm. All 30 offline samples loaded.");
} finally {
  await browser?.close();
  await rm(work, {recursive:true, force:true});
  app.closeAllConnections();
  app.close();
}
