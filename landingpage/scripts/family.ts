import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { create } from "fontkit";
import { parse } from "smol-toml";

export const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

export function readPlan(root: string, nerd = false) {
  const toml = parse(readFileSync(join(root, "src/build-plan.toml"), "utf8"));
  const {
    widths,
    namingOverride: { version },
  } = (
    toml.buildPlans as {
      DewMono: {
        widths: Record<string, { shape: number; menu: number }>;
        namingOverride: { version: string };
      };
    }
  ).DewMono;
  if (!/^\d+\.\d+\.\d+$/.test(version) || Object.keys(widths).length !== 5) {
    throw Error("Invalid Dew Mono version or widths in src/build-plan.toml");
  }
  const faces = ["Dew Mono", "Dew Mono Cursive"].flatMap((base) =>
    Object.entries(widths).flatMap(([width, { shape: cell, menu }]) =>
      ["Regular", "Italic", "Bold", "BoldItalic"].map((subfamily) => {
        const family = base + (nerd ? " Nerd" : "");
        const companion = base === "Dew Mono Cursive";
        const italic = subfamily.includes("Italic");
        const prefix = family.replaceAll(" ", "");
        const cut = width === "Normal" ? "" : width;
        const key = prefix + "-" + (cut + (subfamily === "Regular" ? "" : subfamily) || "Regular");
        const style = companion ? subfamily.replace("Italic", "Cursive") : subfamily;
        return {
          family,
          subfamily,
          key,
          file: prefix + "/" + key + ".ttf",
          width,
          cell,
          menu,
          style,
          suffix: cut + (style === "Regular" ? "" : style) || "Regular",
          cssFamily: (companion ? "DewCursive" : "Dew") + width,
          web: !companion || italic,
          italic,
          angle: italic ? (companion ? 11.8 : 15) : 0,
          weight: subfamily.includes("Bold") ? 700 : 400,
        };
      }),
    ),
  );
  return { version, faces, nerd, name: (nerd ? "DewMonoNerd-" : "DewMono-") + version };
}

type Plan = ReturnType<typeof readPlan>;
type Face = Plan["faces"][number];

function verifyFont(data: Uint8Array, face: Face, version: string) {
  const font = create(data);
  const family = face.family + (face.width === "Normal" ? "" : " " + face.width);
  if (
    font.type !== "TTF" ||
    font.version !== "Version " + version ||
    font.familyName !== (family.length > 31 ? family.replace("Condensed", "Cond") : family) ||
    font.subfamilyName?.replaceAll(" ", "") !== face.subfamily ||
    font["OS/2"].usWeightClass !== face.weight ||
    font["OS/2"].usWidthClass !== face.menu ||
    font.glyphForCodePoint(65).advanceWidth !== face.cell ||
    Math.abs(font.italicAngle + face.angle) > 0.02
  ) {
    throw Error("Expected " + family + " " + face.style + " version " + version);
  }
  return font;
}

export function readRelease(data: Uint8Array, plan: Plan) {
  const names = new Set<string>();
  const entries = unzipSync(data, {
    filter(entry) {
      if (names.has(entry.name)) throw Error("Duplicate file " + entry.name);
      names.add(entry.name);
      return true;
    },
  });
  const get = (name: string) => {
    const bytes = entries[plan.name + "/" + name];
    if (!bytes) throw Error("Missing " + name);
    return bytes;
  };
  const manifest = new Set<string>();
  for (const row of strFromU8(get("SHA256SUMS")).trimEnd().split("\n")) {
    const [sha, name] = row.split("  ");
    if (manifest.has(name)) throw Error("Duplicate manifest entry " + name);
    if (hash(get(name)) !== sha) throw Error("SHA256SUMS mismatch for " + name);
    manifest.add(name);
  }
  if (manifest.size + 1 !== names.size) throw Error("Unlisted file in " + plan.name);
  const { faces, added_codepoints } = JSON.parse(strFromU8(get("faces.json")));
  if (plan.nerd) {
    get("licenses/nerd/README.md");
    if (!added_codepoints?.includes("U+F07B")) throw Error("Missing Nerd Fonts repertoire");
  }
  const fonts = new Map<string, Uint8Array>();
  for (const face of plan.faces) {
    const bytes = get("ttf/" + face.file);
    try {
      const font = verifyFont(bytes, face, plan.version);
      const record = faces[face.key];
      if (
        record?.version !== plan.version ||
        record.file !== face.file ||
        record.family !== face.family ||
        record.angle !== face.angle ||
        record.sha256 !== hash(bytes) ||
        record.cell !== face.cell ||
        record.weight !== face.weight ||
        record.postscript !== font.postscriptName ||
        record.full_name !== font.fullName ||
        record.characters !== font.characterSet.length ||
        (plan.nerd && (record.icons !== added_codepoints.length ||
          ![0xf07b, 0xf0179, 0x27f6].every(cp => font.hasGlyphForCodePoint(cp) && font.glyphForCodePoint(cp).advanceWidth === face.cell)))
      )
        throw Error("Incorrect faces.json record");
    } catch (error) {
      throw Error(face.file + " — " + error);
    }
    fonts.set(face.file, bytes);
  }
  if (
    Object.keys(faces).length !== fonts.size ||
    [...manifest].filter((n) => n.endsWith(".ttf")).length !== fonts.size
  ) {
    throw Error("Expected both families in full in " + plan.name);
  }
  return {
    fonts,
    notes: {
      "INSTALL.md": get("INSTALL.md"),
      "Iosevka.md": get("licenses/Iosevka.md"),
      "Ioskeley.txt": get("licenses/Ioskeley.txt"),
    },
  };
}

function loadPackage(root: string, dev: boolean, plan: Plan) {
  const path = join(root, "dist", plan.name + ".zip");
  try {
    if (!dev || existsSync(path)) return readRelease(readFileSync(path), plan);
  } catch (error) {
    throw Error("Check the release package " + path + " — " + error);
  }
}

export function family(root: string, dev: boolean) {
  const plan = readPlan(root);
  const release = loadPackage(root, dev, plan);
  const nerd = readPlan(root, true);
  const nerdAvailable = Boolean(loadPackage(root, dev, nerd));
  // Both families share their upright drawings. Only the two slants need separate web fonts.
  const selected = plan.faces
    .filter((face) => face.web)
    .map((face) => {
      const local = join(root, "dist/ttf", face.file);
      const packaged = release?.fonts.get(face.file);
      let bytes = packaged;
      if (dev && existsSync(local)) {
        bytes = readFileSync(local);
        try {
          verifyFont(bytes, face, plan.version);
        } catch (error) {
          throw Error(local + " — " + error);
        }
      }
      if (!bytes) throw Error("Missing " + local + " and " + plan.name + ".zip");
      const sha = hash(bytes);
      return { ...face, bytes, sha, preview: !packaged || hash(packaged) !== sha };
    });
  return { version: plan.version, zip: plan.name + ".zip", nerdAvailable, release, selected };
}
