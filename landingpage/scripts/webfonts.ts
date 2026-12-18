import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compress } from "wawoff2";
import { family, hash } from "./family.ts";

export function downloadUrl(version: string, tag = "v" + version, nerd = false) {
  const base = "v" + version;
  if (tag !== base && !(tag.startsWith(base) && /^-build\.\d+$/.test(tag.slice(base.length)))) {
    throw Error("Release tag " + tag + " does not match Dew Mono " + version);
  }
  const file = nerd ? "DewMonoNerd" : "DewMono";
  return `https://github.com/DewTools/dewmono/releases/download/${tag}/${file}-${version}.zip`;
}

export async function webfonts(root: string, dev: boolean, cache = ".cache/woff2") {
  const { version, release, nerdAvailable, selected } = family(root, dev);
  mkdirSync(cache, { recursive: true });
  const assets = new Map<string, Uint8Array>();
  const store = (file: string, bytes: Uint8Array) => {
    const path = "assets/" + hash(bytes).slice(0, 16) + "/" + file;
    assets.set(path, bytes);
    return "/" + path;
  };
  const download = release ? downloadUrl(version, process.env.DEW_RELEASE_TAG) : null;
  const nerdDownload = nerdAvailable ? downloadUrl(version, process.env.DEW_RELEASE_TAG, true) : null;
  const notes = Object.entries(release?.notes ?? {}).map(([file, bytes]) => ({
    file,
    url: store(file, bytes),
  }));
  const faces = [];
  for (const { bytes, sha, width, cell, suffix, style, cssFamily, italic, weight, preview } of selected) {
    const path = join(cache, sha + ".woff2");
    if (!existsSync(path)) {
      const tmp = path + "." + process.pid;
      writeFileSync(tmp, await compress(bytes));
      renameSync(tmp, path);
    }
    const url = store("DewMono-" + suffix + ".woff2", readFileSync(path));
    faces.push({ width, cell, style, cssFamily, italic, weight, preview, url });
  }
  const css = faces
    .map(
      (f) =>
        `@font-face{font-family:${f.cssFamily};font-weight:${f.weight};font-style:${f.italic ? "italic" : "normal"};font-display:swap;src:url("${f.url}") format("woff2")}`,
    )
    .join("\n");
  return { assets, css, meta: { version, download, nerdDownload, notes, faces } };
}
export type Specimen = Awaited<ReturnType<typeof webfonts>>["meta"];
