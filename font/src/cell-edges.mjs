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

// Fit the sloped drawing before composite letters copy its contours and anchors.
// Compress along the upright x axis so vertical stems keep the 15° angle.
export function fitOblique(glyph, code, metrics) {
    if (typeof code !== "number" || code < 33 || code > 126) return;
    const { TanSlope, SymbolMid } = metrics;
    const width = glyph.advanceWidth;
    // A full shear would reverse the backslash in the narrowest bold face.
    if (code === 47 || code === 92) {
        glyph.applyTransform(new Transform(1, -TanSlope, 0, 1, TanSlope * SymbolMid, 0), true);
    }
    const points = glyph.geometry.toContours().flat();
    if (!points.length) return;
    const inset = 6;
    const span = scale => {
        const xs = points.map(p => scale * p.x + (1 - scale) * TanSlope * (p.y - SymbolMid));
        const left = Math.min(...xs), right = Math.max(...xs);
        return { left, right, size: right - left };
    };
    let scale = 1;
    let box = span(scale);
    if (box.left >= inset && box.right <= width - inset) return;
    if (box.size > width - 2 * inset) {
        let low = 0, high = 1;
        for (let i = 0; i < 12; i++) {
            const mid = (low + high) / 2;
            if (span(mid).size <= width - 2 * inset) low = mid;
            else high = mid;
        }
        scale = low;
        box = span(scale);
    }
    const shift = Math.max(inset - box.left, Math.min(0, width - inset - box.right));
    const skew = (1 - scale) * TanSlope;
    glyph.applyTransform(new Transform(scale, skew, 0, 1, shift - skew * SymbolMid, 0), true);
}
