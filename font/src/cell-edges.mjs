import { Transform } from "@iosevka/geometry/transform";

// The terminal can clip ink at either edge of a cell. Shift the outline first.
// Reduce its span only when the outline itself is wider than the usable cell.
export function fitCellEdges(glyph, width) {
    const xs = glyph.geometry.toContours().flat().map(p => p.x);
    if (!xs.length) return;
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const inset = 4;
    if (left >= inset && right <= width - inset) return;
    const scale = Math.min(1, (width - 2 * inset) / (right - left));
    const dx = Math.max(inset - scale * left, Math.min(0, width - inset - scale * right));
    glyph.applyTransform(new Transform(scale, 0, 0, 1, dx, 0), true);
}

export function isCellLetter(name) {
    return /^[a-z]$/.test(name);
}
