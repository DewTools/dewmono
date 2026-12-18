import assert from "node:assert/strict";
import {
  readFileSync,
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  renameSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { create } from "fontkit";
import { build, createServer } from "vite";
import solid from "@solidjs/vite-plugin";
import tailwind from "@tailwindcss/vite";
import { fontPlugin } from "../scripts/font-plugin.ts";
import { hash, readPlan } from "../scripts/family.ts";
import { downloadUrl } from "../scripts/webfonts.ts";
import { launch } from "./chrome.ts";

const tmp = mkdtempSync(join(tmpdir(), "dew-releases-"));
const { name, version } = readPlan("../font");
const archive = name + ".zip";
const zip = readFileSync("../font/dist/" + archive);
const initial = hash(zip);
const expected = downloadUrl(version, process.env.DEW_RELEASE_TAG);
const config = {
  configFile: false as const,
  plugins: [solid(), tailwind(), fontPlugin(tmp)],
  logLevel: "error" as const,
};
const browser = await launch();
try {
  mkdirSync(join(tmp, "src"));
  mkdirSync(join(tmp, "dist/ttf/DewMono"), { recursive: true });
  copyFileSync("../font/src/build-plan.toml", join(tmp, "src/build-plan.toml"));
  writeFileSync(join(tmp, "dist", archive), zip);
  const server = await createServer({ ...config, server: { host: "127.0.0.1", port: 0 } });
  try {
    await server.listen();
    const page = await browser.newPage();
    const fonts = new Set<string>();
    page.on("response", (response) => {
      if (response.ok() && response.url().endsWith("Italic.woff2")) fonts.add(response.url());
    });
    page.setDefaultTimeout(180000);
    await page.goto(server.resolvedUrls!.local[0]);
    const ink = async () => {
      await page.evaluate(async () => {
        await document.fonts.load("italic 96px DewNormal");
      });
      return page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 750;
        const ctx = canvas.getContext("2d")!;
        ctx.font = "italic 96px DewNormal";
        ctx.fillText("first light", 10, 95);
        return canvas.toDataURL();
      });
    };
    async function checkDownload() {
      await page.getByText("v" + version, { exact: true }).waitFor();
      const link = await page.locator("a[download]").first().getAttribute("href");
      assert.equal(link, expected);
    }
    await checkDownload();
    const previous = await ink();
    const before = fonts.size;
    // Widen the f in a temporary TTF so a stale web font changes the canvas result.
    const italic = Buffer.from(unzipSync(zip)[name + "/ttf/DewMono/DewMono-Italic.ttf"]);
    const font = create(italic);
    assert.ok(font.type === "TTF");
    const f = font.glyphForCodePoint("f".charCodeAt(0));
    const table = italic.indexOf("hmtx");
    assert.ok(table >= 12 && table < 12 + 16 * italic.readUInt16BE(4));
    const advance = italic.readUInt32BE(table + 8) + 4 * f.id;
    assert.equal(italic.readUInt16BE(advance), f.advanceWidth);
    italic.writeUInt16BE(f.advanceWidth + 200, advance);
    writeFileSync(join(tmp, "draft"), italic);
    renameSync(join(tmp, "draft"), join(tmp, "dist/ttf/DewMono/DewMono-Italic.ttf"));
    await page.getByText(/Local preview.*Normal Italic/).waitFor();
    await checkDownload();
    assert.notEqual(hash(Buffer.from(await ink())), hash(Buffer.from(previous)));
    assert.ok(fonts.size > before);
    console.log("Changed italic and unchanged release link passed.");
  } finally {
    await server.close();
  }
  const nerd = readPlan("../font", true).name + ".zip";
  copyFileSync(join("../font/dist", nerd), join(tmp, "dist", nerd));
  const outDir = join(tmp, "site");
  await build({ ...config, plugins: [solid(), tailwind(), fontPlugin(tmp)], build: { outDir } });
  const html = readFileSync(join(outDir, "index.html"), "utf8");
  const meta = JSON.parse(html.match(/<script[^>]*id="specimen"[^>]*>(.*?)<\/script>/s)![1]);
  assert.equal(meta.faces.length, 30);
  assert.ok(meta.faces.every((face: { preview: boolean }) => !face.preview));
  assert.equal(meta.download, expected);
  assert.equal(meta.nerdDownload, downloadUrl(version, process.env.DEW_RELEASE_TAG, true));
  for (const note of meta.notes) assert.ok(readFileSync(join(outDir, note.url)).length);
  assert.equal(hash(readFileSync("../font/dist/" + archive)), initial);
  console.log("Production used only the verified archive. ZIP and notices passed.");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
