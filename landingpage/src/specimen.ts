import type { Specimen } from "../scripts/webfonts";

export const release: Specimen = JSON.parse(document.getElementById("specimen")!.textContent!);
export const widths = release.faces.filter((f) => f.style === "Regular");
export const previews = release.faces.filter((f) => f.preview).map((f) => f.width + " " + f.style);
export const styles = ["Regular", "Italic", "Bold", "Bold Italic"];
export const family = (width: string) => "Dew" + width + ", monospace";
