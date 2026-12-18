import type { Specimen } from "../scripts/webfonts";

export const release: Specimen = JSON.parse(document.getElementById("specimen")!.textContent!);
export const widths = release.faces.filter((f) => f.style === "Regular");
export const previews = release.faces.filter((f) => f.preview).map((f) => f.width + " " + f.style);

export const slopes = ["Upright", "Italic", "Cursive"] as const;
export type Slope = (typeof slopes)[number];

export const styles = [400, 700].flatMap((weight) =>
  slopes.map((slope) => ({
    slope,
    weight,
    name:
      slope === "Upright" ? (weight === 400 ? "Regular" : "Bold") : (weight === 400 ? "" : "Bold ") + slope,
  })),
);

export const family = (width: string, slope: Slope = "Upright") =>
  (slope === "Cursive" ? "DewCursive" : "Dew") + width + ", monospace";

export const sampleStyle = (slope: Slope, width = "Normal") => ({
  "font-family": family(width, slope),
  "font-style": slope === "Upright" ? "normal" : "italic",
});
