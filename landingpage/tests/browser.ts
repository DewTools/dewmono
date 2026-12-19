import catalog from "../../internal/bundle/data/catalog.json" with { type: "json" };
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { create } from "fontkit";
import { createServer } from "vite";
import type { Page, Locator } from "playwright-core";
import { hash, readPlan, family } from "../scripts/family.ts";
import { launch } from "./chrome.ts";

const plan = readPlan("../font");
const source = family("../font", false);
const proof = process.env.DEW_EVIDENCE;
if (proof) mkdirSync(proof, { recursive: true });
const server = process.env.DEW_TEST_URL
  ? undefined
  : await createServer({ server: { host: "127.0.0.1", port: 0 } });
await server?.listen();
const url = process.env.DEW_TEST_URL || server!.resolvedUrls!.local[0];
const chrome = await launch();
const errors: string[] = [];
const reports: unknown[] = [];
const check = (page: Page) => {
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(7500);
};
const settle = (page: Page) =>
  page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
  });
async function screenshot(page: Page, name: string) {
  await settle(page);
  if (!proof) return;
  await page.mouse.move(0, 0);
  // A full-page capture includes sections beyond the browser's rendering margin.
  const layout = await page.addStyleTag({
    content: ".width-row,#glyphs {content-visibility:visible !important}",
  });
  await settle(page);
  await page.screenshot({ path: join(proof, name + ".png"), fullPage: true, animations: "disabled" });
  await layout.evaluate((el) => el.parentNode?.removeChild(el));
}
async function inspect(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  return async (selector: string) => {
    const { root } = await cdp.send("DOM.getDocument");
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
    const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
    assert.ok(
      fonts.length && fonts.every((f) => f.isCustomFont && f.familyName.startsWith("Dew Mono")),
      selector + " " + JSON.stringify(fonts),
    );
    return fonts[0].postScriptName;
  };
}

async function themes() {
  const page = await chrome.newPage({ viewport: { width: 1360, height: 980 } });
  check(page);
  await page.goto(url);
  await page.getByRole("link", { name: "Themes", exact: true }).click();
  const section = page.locator("#themes");
  const tool = section.getByLabel("Target tool");
  const command = section.locator(".install-line code");
  await section.waitFor();
  assert.equal(await tool.locator("option").count(), 23);
  assert.equal(await tool.inputValue(), "vscode");
  await screenshot(page, "themes-desktop");
  for (const app of ["VS Code", "OpenCode", "Terminal"]) {
    await section.getByRole("button", { name: app, exact: true }).click();
    for (const p of catalog.palettes) {
      await section.getByRole("button", { name: p.name, exact: true }).click();
      const colors = await section.locator(".theme-preview").evaluate(el => getComputedStyle(el).backgroundColor);
      const rgb = p.canvas.slice(1).match(/../g)!.map(x => parseInt(x, 16));
      assert.equal(colors, "rgb(" + rgb.join(", ") + ")");
      assert.ok((await command.innerText()).endsWith("--use " + p.id));
    }
    await section.getByRole("button", { name: "Git diff" }).click();
    assert.equal(await section.locator(".deleted").count(), 1);
    assert.equal(await section.locator(".inserted").count(), 15);
    await screenshot(page, "themes-" + app);
    await section.getByRole("button", { name: "Git diff" }).click();
    assert.match(await section.locator(".source-scroll").innerText(), /Windows GDI/);
  }
  await section.getByRole("button", { name: "curl" }).click();
  for (const id of Object.keys(catalog.tools)) {
    await tool.selectOption(id);
    assert.equal(await command.innerText(), "curl -fsSL https://mono.dew.tools/install | sh -s -- theme install " + id + " --use rime-light");
  }
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await section.getByRole("button", { name: "Copy" }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await command.innerText());
  for (const width of [320, 375, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await settle(page);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (width === 375) await screenshot(page, "themes-phone");
  }
  await page.getByRole("link", { name: "Font", exact: true }).click();
  await page.locator("#playground").waitFor();
  await page.close();
  console.log("Theme previews, palettes, diffs, clipboard and 23 install targets passed.");
}

async function specimens(page: Page) {
  const requests = new Set<string>();
  page.on("response", (response) => {
    if (response.url().endsWith(".woff2") && response.ok()) requests.add(response.url());
  });
  await page.goto(url, { waitUntil: "networkidle" });
  await settle(page);
  assert.ok(requests.size > 0 && requests.size < 30);
  console.log("Initial WOFF2 responses", requests.size);
  const font = await inspect(page);
  const title = page.locator(".title-switch");
  assert.equal(await font("h1 em"), "Dew-Mono-Bold-Italic");
  await title.getByText("Cursive").click();
  await settle(page);
  assert.equal(await font("h1 em"), "Dew-Mono-Cursive-Bold-Italic");
  await title.getByText("Upright").click();
  await settle(page);
  assert.equal(await font("h1 em"), "Dew-Mono-Bold");
  await title.getByText("Italic").click();
  await settle(page);
  assert.equal(await font("h1 em"), "Dew-Mono-Bold-Italic");
  const tag = process.env.DEW_RELEASE_TAG || "v" + plan.version;
  const expected = `https://github.com/DewTools/dewmono/releases/download/${tag}/${source.zip}`;
  const downloads = await page
    .locator("a[download]")
    .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  const nerd = expected.replace("/DewMono-", "/DewMonoNerd-");
  assert.deepEqual(downloads, [expected, nerd, expected, nerd]);
  assert.ok([...requests].every(url => !url.includes("Nerd")));
  const notes = await page
    .locator(".notes a")
    .evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
  assert.equal(notes.length, 3);
  for (const link of notes) {
    const result = await page.request.get(link);
    const file = link.split("/").pop()! as keyof NonNullable<typeof source.release>["notes"];
    assert.equal(hash(await result.body()), hash(source.release!.notes[file]));
  }
  await screenshot(page, "desktop-light");
  await page.getByLabel("Dark theme").click();
  await screenshot(page, "desktop-dark");
  await page.getByLabel("Light theme").click();
  const sample = page.getByLabel("Comparison text");
  await sample.fill("first refresh diff 0O1l");
  await page.locator(".comparisons").scrollIntoViewIfNeeded();
  let sizes: number[] = [];
  for (const style of ["Regular", "Italic", "Cursive", "Bold", "Bold Italic", "Bold Cursive"]) {
    await page.locator("#widths").getByRole("button", { name: style, exact: true }).click();
    await settle(page);
    const rows = page.locator(".example span");
    assert.deepEqual(await rows.allTextContents(), Array(5).fill("first refresh diff 0O1l"));
    const widths = await rows.evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().width));
    if (style === "Regular") sizes = widths;
    assert.deepEqual(widths, sizes);
    for (let i = 0; i < 5; i++) {
      const expected = source.selected.find((f) => f.menu === 5 - i && f.style === style.replace(" ", ""))!;
      const actual = await font(".width-row:nth-child(" + (i + 1) + ") .example span");
      const ttf = create(expected.bytes);
      assert.ok(ttf.type === "TTF");
      assert.equal(actual, ttf.postscriptName);
    }
  }
  assert.ok(sizes.every((x, i) => !i || x < sizes[i - 1]));
  assert.equal(requests.size, 30);
  const grid = page.locator(".characters");
  await grid.locator("button[aria-pressed=true]").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator(".unicode").textContent(), "U+0067");
  for (const char of ["f", "s", "r", "0", "O", "-", "Ấ"]) {
    await grid.getByText(char, { exact: true }).press("Space");
    await settle(page);
    assert.deepEqual(await page.locator(".letter").allTextContents(), [char, char, char]);
    assert.equal(await font(".glyph-view:first-child .letter"), "Dew-Mono");
    assert.equal(await font(".glyph-view:nth-child(2) .letter"), "Dew-Mono-Italic");
    assert.equal(await font(".glyph-view:last-child .letter"), "Dew-Mono-Cursive-Italic");
    if (proof && ["f", "s", "r", "Ấ"].includes(char))
      await page.locator(".details").screenshot({ path: join(proof, "glyph-" + char + ".png") });
  }
  console.log("Title, release files, 30 web fonts, widths and glyphs passed.");
}

async function setText(page: Page, text: string) {
  const editor = page.locator(".cm-content:visible");
  await editor.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);
  await settle(page);
}

async function interaction(page: Page) {
  await page.reload({ waitUntil: "networkidle" });
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  const control = (label: string) => page.getByRole("switch", { name: label });
  const prompt = page.getByLabel("Project command");
  const log = page.getByRole("log", { name: "Project output" });
  const command = async (item: Locator, text: string) => {
    await item.fill(text);
    await item.press("Enter");
    await settle(page);
  };
  const editor = page.locator(".cm-content:visible");
  const width = page.getByLabel("Width", { exact: true });
  await width.focus();
  await page.keyboard.press("s");
  await settle(page);
  assert.equal(await width.inputValue(), "SemiCondensed");
  await page.getByRole("slider").press("ArrowLeft");
  await settle(page);
  assert.equal(await page.locator("output").textContent(), "15px");
  for (const label of ["Ligatures", "Healing"]) {
    await control(label).press("Space");
    await settle(page);
    assert.equal(await control(label).getAttribute("aria-checked"), "false");
  }
  await tab("main.ts").press("ArrowRight");
  await settle(page);
  assert.equal(await tab("main.py").getAttribute("aria-selected"), "true");
  for (const name of ["main.py", "main.go", "main.rs", "main.ts"]) {
    await tab(name).click();
    assert.ok(await editor.locator(".keyword").count());
    assert.ok(await page.locator(".cm-lineNumbers:visible").count());
  }
  const input = '<script>window.untrustedDew = "demoXYZ"</script>';
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url() + (r.postData() ?? "")));
  await setText(page, input);
  await editor.press("Tab");
  assert.ok(!(await editor.evaluate((el) => el.contains(document.activeElement))));
  await tab("main.py").click();
  await setText(page, "# Python draft");
  await tab("main.ts").click();
  assert.equal(await editor.innerText(), input);
  await command(prompt, "git diff");
  assert.ok((await log.innerText()).includes("+ " + input));
  assert.match(await log.innerText(), /\+ # Python draft/);
  await page.getByLabel("Reset active file").click();
  await command(prompt, "clear");
  assert.equal(await log.innerText(), "");
  await command(prompt, "git diff");
  assert.doesNotMatch(await log.innerText(), /main.ts/);
  assert.match(await log.innerText(), /main.py/);
  await command(prompt, "tree && " + input);
  assert.match(await log.innerText(), /Unknown command/);
  assert.ok(!(await page.evaluate(() => "untrustedDew" in window)));
  assert.ok(requests.every((r) => !r.includes("demoXYZ")));
  await command(prompt, "help");
  await command(prompt, "tree");
  await prompt.fill("draft");
  await tab("Logs").click();
  const other = page.getByLabel("Logs command");
  await command(other, "logs");
  await other.press("ArrowUp");
  await settle(page);
  assert.equal(await other.inputValue(), "logs");
  await tab("Project").click();
  assert.equal(await prompt.inputValue(), "draft");
  await prompt.press("ArrowUp");
  await settle(page);
  assert.equal(await prompt.inputValue(), "tree");
  await prompt.press("ArrowDown");
  await settle(page);
  assert.equal(await prompt.inputValue(), "draft");
  await setText(page, "// custom comment\nconst example = 1");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowRight");
  const selected = await page.evaluate(() => window.getSelection()?.toString());
  assert.equal(selected, "/");
  for (const choice of ["Normal", "Condensed", "SemiCondensed", "UltraCondensed"])
    await width.selectOption(choice);
  const comments = page.getByRole("group", { name: "Comment style" });
  const font = await inspect(page);
  const comment = ".editor [role=tabpanel]:not([hidden]) .cm-line .comment";
  const before = await editor.innerText();
  await settle(page);
  assert.equal(await font(comment), "Dew-Mono-UltraCondensed-Italic");
  await comments.getByText("Cursive").press("Space");
  await settle(page);
  assert.equal(await font(comment), "Dew-Mono-Cursive-UltraCondensed-Italic");
  assert.equal(await font(".editor [role=tabpanel]:not([hidden]) .keyword"), "Dew-Mono-Bold-UltraCondensed");
  assert.equal(await editor.innerText(), before);
  assert.equal(await width.inputValue(), "UltraCondensed");
  await editor.focus();
  assert.equal(await page.evaluate(() => window.getSelection()?.toString()), selected);
  await comments.getByText("Italic").click();
  await settle(page);
  assert.equal(await font(comment), "Dew-Mono-UltraCondensed-Italic");
  await page.getByLabel("Dark theme").click();
  await settle(page);
  assert.equal(await prompt.inputValue(), "draft");
  assert.match(await log.innerText(), /directory/);
  for (const loc of [prompt, editor])
    assert.match(await loc.evaluate((el) => getComputedStyle(el).fontFamily), /DewUltraCondensed/);
  await editor.focus();
  assert.equal(await page.evaluate(() => window.getSelection()?.toString()), selected);
  await page.keyboard.insertText("!");
  assert.ok((await editor.innerText()).startsWith("!/"));
  await page.reload({ waitUntil: "networkidle" });
  await tab("main.py").click();
  assert.doesNotMatch(await editor.innerText(), /Python draft/);
  assert.equal(await prompt.inputValue(), "");
  assert.doesNotMatch(await log.innerText(), /Unknown command/);
  assert.equal(
    await page.evaluate(() => {
      const editors = Array.from(document.querySelectorAll(".cm-editor"));
      window.dispatchEvent(new PageTransitionEvent("pagehide"));
      return editors.length > 0 && editors.every((e) => !e.isConnected);
    }),
    true,
  );
  console.log("Controls, editable files, terminal commands, isolated input and reset passed.");
}

async function shaping() {
  const page = await chrome.newPage({ viewport: { width: 1440, height: 940 }, deviceScaleFactor: 2 });
  check(page);
  await page.goto(url, { waitUntil: "networkidle" });
  const font = await inspect(page);
  await page.getByLabel("Width", { exact: true }).selectOption("UltraCondensed");
  await setText(page, "// minimum ->");
  const prompt = page.getByLabel("Project command");
  await prompt.fill("minimum ->");
  await prompt.press("Enter");
  await page.locator("#playground").scrollIntoViewIfNeeded();
  const selectors = [
    ".editor [role=tabpanel]:not([hidden]) .cm-line .comment",
    ".terminal [role=tabpanel]:not([hidden]) .command:nth-last-child(2) > span:last-child",
  ];
  const slider = page.getByRole("slider");
  const set = async (label: string, state: boolean) => {
    const control = page.getByRole("switch", { name: label });
    if ((await control.getAttribute("aria-checked")) !== String(state)) await control.click();
  };
  for (const size of [12, 14, 16]) {
    await slider.press("Home");
    for (let i = 10; i < size; i++) await slider.press("ArrowRight");
    await settle(page);
    assert.equal(await page.locator("output").textContent(), size + "px");
    const readings: {
      healing: boolean;
      ligature: boolean;
      samples: { actual: string; width: number; ink: string }[];
    }[] = [];
    for (const [healing, ligature] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ]) {
      await set("Healing", healing);
      await set("Ligatures", ligature);
      await settle(page);
      const samples = [];
      for (const [index, selector] of selectors.entries()) {
        const node = page.locator(selector);
        await node.waitFor();
        const actual = await font(selector);
        assert.equal(actual, index ? "Dew-Mono-UltraCondensed" : "Dew-Mono-UltraCondensed-Italic");
        const box = await node.boundingBox();
        assert.ok(box);
        const pixels = await node.screenshot({ animations: "disabled" });
        samples.push({ actual, width: box.width, ink: hash(pixels) });
      }
      readings.push({ healing, ligature, samples });
    }
    for (const index of [0, 1]) {
      const samples = readings.map((r) => r.samples[index]);
      assert.equal(new Set(samples.map((s) => s.width)).size, 1);
      assert.equal(
        new Set(samples.map((s) => s.ink)).size,
        4,
        "Ink variants at " + size + " px in " + selectors[index],
      );
    }
    reports.push({ size, readings });
    console.log(
      "Shaping",
      size,
      readings[0].samples.map((x) => x.width),
    );
  }
  await page.close();
}

async function accessibility() {
  const page = await chrome.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  check(page);
  await page.goto(url, { waitUntil: "networkidle" });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  await screenshot(page, "phone-light");
  await page.getByLabel("Dark theme").tap();
  await screenshot(page, "phone-dark");
  await page.getByRole("switch", { name: "Healing" }).tap();
  await page.getByRole("tab", { name: "Logs" }).tap();
  await page.getByLabel("Logs command").tap();
  await page.keyboard.type("help");
  await page.keyboard.press("Enter");
  await settle(page);
  assert.match(await page.getByRole("log", { name: "Logs output" }).innerText(), /clear/);
  await page.locator(".characters").getByText("Ấ", { exact: true }).tap();
  await settle(page);
  assert.equal(await page.locator(".unicode").textContent(), "U+1EA4");
  await page.getByLabel("Width", { exact: true }).selectOption("UltraCondensed");
  await page.getByRole("group", { name: "Comment style" }).getByText("Cursive").tap();
  for (const width of [320, 681, 768, 861, 1024, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await settle(page);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    const controls = page.locator(".segmented, .segmented button");
    assert.ok(await controls.evaluateAll((items) => items.every((el) => el.scrollWidth <= el.clientWidth)));
  }
  await setText(page, "//" + "x".repeat(150));
  await page.getByLabel("Logs command").fill("y".repeat(200));
  await page.getByLabel("Logs command").press("Enter");
  await page.getByLabel("Comparison text").fill("w".repeat(200));
  await settle(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  for (const name of [".cm-editor:visible .cm-scroller", ".console-body:visible", ".example"]) {
    const loc = name.includes("example") ? page.locator(".example").first() : page.locator(name);
    assert.ok(await loc.evaluate((e) => e.scrollWidth > e.clientWidth), name);
  }
  await page.reload({ waitUntil: "networkidle" });
  const focus = new Set<string>();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const value = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (el === document.body) return "";
      const key = el.getAttribute("aria-label") || el.innerText;
      const visible =
        Boolean(el.closest(".cm-editor,.entry,.sample,.knob")) ||
        getComputedStyle(el).outlineStyle !== "none";
      return visible && key ? key : "Missing focus or label on " + el.outerHTML.slice(0, 200);
    });
    assert.ok(!value.startsWith("Missing"), value);
    focus.add(value);
    if (value === "Back to top") break;
  }
  for (const key of [
    "Edit main.ts",
    "Project command",
    "Font size",
    "Comparison text",
    "f",
    "Download Dew Mono Standard",
    "Download Dew Mono Nerd",
    "Back to top",
  ]) {
    assert.ok(focus.has(key), key + " not in " + Array.from(focus).join(", "));
  }
  await page.close();
  console.log("Phone, touch, keyboard and long lines passed.");
}

async function unavailable() {
  const page = await chrome.newPage();
  check(page);
  await page.route("**/DewMono-CondensedItalic.woff2", (route) => route.abort());
  await page.goto(url, { waitUntil: "networkidle" });
  await page.getByLabel("Width", { exact: true }).selectOption("Condensed");
  await page.getByRole("alert").waitFor();
  assert.match(await page.getByRole("alert").innerText(), /Condensed Italic/);
  await page.getByLabel("Width", { exact: true }).selectOption("Normal");
  await settle(page);
  assert.ok(await page.locator("a[download]").first().isVisible());
  assert.deepEqual(errors, []);
  console.log("Missing face recovery passed.");
  await page.close();
}
try {
  const page = await chrome.newPage({ viewport: { width: 1440, height: 960 } });
  check(page);
  await themes();
  await specimens(page);
  await interaction(page);
  await unavailable();
  await shaping();
  await accessibility();
  if (proof)
    writeFileSync(
      join(proof, "shaping.json"),
      JSON.stringify({ browser: chrome.version(), version: plan.version, reports }, null, 2) + "\n",
    );
  assert.deepEqual(errors, []);
  console.log("Chrome", chrome.version(), url);
} finally {
  await chrome.close();
  await server?.close();
}
