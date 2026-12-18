// This module runs in Iosevka's glyph generator, before OpenType compilation.
import { TransformedGeometry } from "@iosevka/geometry";
import { Transform } from "@iosevka/geometry/transform";
import repertoire from "./accents.json" with { type: "json" };

const letters = new Set(repertoire.vietnamese + repertoire.other);
const boundsCache = new WeakMap();

function bounds(shape) {
    if (boundsCache.has(shape)) return boundsCache.get(shape);
    const points = shape.toContours().flat();
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const left = Math.min(...xs), bottom = Math.min(...ys);
    const box = {left, bottom, width: Math.max(...xs) - left, height: Math.max(...ys) - bottom};
    boundsCache.set(shape, box);
    return box;
}

function fitMark(glyph, mark, cx, bottom, maxWidth, maxHeight, nominalScale) {
    const box = bounds(mark.geometry);
    const sy = Math.min(nominalScale, maxHeight / box.height);
    const sx = Math.min(nominalScale, maxWidth / box.width);
    const dx = cx - (box.left + box.width / 2) * sx;
    const dy = bottom - box.bottom * sy;
    const placement = new Transform(sx, 0, 0, sy, dx, dy);
    glyph.includeGeometry(TransformedGeometry.create(placement, mark.geometry));
    return bottom + sy * box.height;
}

export function drawCompactAccents(glyph, code, store) {
    const letter = typeof code === "number" ? String.fromCodePoint(code) : code;
    if (!letters.has(letter)) return false;
    const [, first, second] = [...letter.normalize("NFD")];
    const getMark = ch => store.queryByUnicode(ch.codePointAt(0));
    const lower = getMark(first), upper = getMark(second);
    const width = glyph.advanceWidth;
    const body = bounds(glyph.geometry);
    const bottom = body.bottom + body.height + 35;
    const center = Math.max(width * 0.43, Math.min(width * 0.57,
        glyph.baseAnchors.above?.x ?? width / 2));
    const vietnamese = repertoire.vietnamese.includes(letter);
    const ceiling = vietnamese ? 972 : 982;
    let top;
    if (vietnamese && first === "\u0302" && second !== "\u0303") {
        const direction = second === "\u0300" ? -1 : 1;
        fitMark(glyph, lower, center - direction * width * 0.13, bottom,
            width * 0.46, 155, 0.94);
        top = fitMark(glyph, upper, center + direction * width * 0.255, bottom + 42,
            width * 0.26, ceiling - bottom - 42, 0.83);
        top = Math.max(top, bottom + 155);
    } else {
        const room = ceiling - bottom - 26;
        const split = second === "\u0303" ? 0.60 : 0.50;
        const lowerTop = fitMark(glyph, lower, center, bottom, width * 0.74, room * split, 0.92);
        const shift = vietnamese && second !== "\u0303" ? (second === "\u0300" ? -1 : 1) * width * 0.10 : 0;
        top = fitMark(glyph, upper, center + shift, lowerTop + 26, width * 0.65,
            room * (1 - split), 0.88);
    }
    // A third mark can still attach above this cluster.
    if (glyph.baseAnchors.above) glyph.baseAnchors.above.y = top + 20;
    return true;
}
