import * as symbols from "./math-cursive.mjs";
import { fitCellEdges, isCellLetter } from "./cell-edges.mjs";
import { ContourSetGeometry, TransformedGeometry } from "@iosevka/geometry";
import { Point } from "@iosevka/geometry/point";

// Coordinates use a 600-unit design cell and a 520-unit x-height. Stroke
// widths are converted back to this frame so narrow faces keep their weight.
class CursivePen {
    constructor(width, xHeight) {
        this.sx = width / 600;
        this.sy = xHeight / 520;
        this.contours = [];
    }

    move(x, y) {
        this.path = [];
        this.contours.push(this.path);
        this.line(x, y);
    }

    line(x, y) {
        this.path.push(Point.corner(x * this.sx, y * this.sy));
    }

    curve(x1, y1, x2, y2, x, y) {
        this.path.push(new Point(Point.Type.CubicStart, x1 * this.sx, y1 * this.sy),
                       new Point(Point.Type.CubicEnd, x2 * this.sx, y2 * this.sy));
        this.line(x, y);
    }

    finish(glyph) {
        const outline = new ContourSetGeometry(this.contours);
        glyph.includeGeometry(TransformedGeometry.create(glyph.gizmo, outline));
    }
}

export function drawCursiveS(glyph, width, xHeight, stroke, math) {
    const p = new CursivePen(width, xHeight);
    const stem = Math.min(140, stroke / p.sx);
    const bowl = Math.min(108, stroke / p.sy);
    // The thin left entry rises to a folded nib at the top. The broad stroke
    // then travels down the right side before turning back along the baseline.
    const entry = Math.min(37, 10 + (stem - 73) * 0.41);
    if (math) {
        symbols.drawCursiveS(p, stem, bowl, entry);
    } else {
        p.move(51 - entry * 0.3, 216 + entry * 0.4);
        p.curve(111, 254, 184 - entry * 0.38, 330, 220 - entry * 0.2, 394);
        p.curve(188 - entry * 0.5, 461, 220 - entry * 0.5, 527, 283, 527);
        p.curve(332 + entry * 0.6, 527, 343 + entry * 0.6, 478, 283 + entry * 0.3, 405);
        p.curve(337, 319, 482, 229, 482, 127);
        p.curve(482, 33, 401, -5, 261, -5);
        p.curve(201, -5, 142, 1, 104, 8);
        p.line(108, 8 + bowl * 0.86);
        p.curve(161, bowl * 0.78, 214, bowl * 0.74, 260, bowl * 0.74);
        p.curve(349, bowl * 0.74, 482 - stem, 83, 482 - stem, 133);
        p.curve(482 - stem, 199, 282 - stem * 0.25, 295, 239 + entry * 0.32, 346 - entry * 0.3);
        p.curve(194 + entry * 0.5, 279, 122 + entry * 0.4, 201, 77 + entry * 0.5, 180 - entry * 0.5);
    }
    p.finish(glyph);
}

export function drawCursiveR(glyph, width, xHeight, stroke, math) {
    const p = new CursivePen(width, xHeight);
    const stem = Math.min(144, stroke / p.sx);
    const foot = Math.min(104, stroke / p.sy);
    const entry = Math.min(32, 4 + (stem - 73) * 0.44);
    p.move(56 - entry * 0.25, 165 + entry * 0.5);
    p.curve(115 - entry * 0.4, 224 + entry * 0.5, 169 - entry * 0.45, 321, 184 - entry * 0.4, 398);
    p.curve(143 - entry * 0.6, 415, 150 - entry * 0.5, 475, 185, 508);
    p.curve(227, 548, 267, 518, 252, 479);
    if (math) {
        symbols.drawCursiveR(p, stem, foot);
    } else {
        p.line(247, 459);
        p.curve(298, 460, 365, 482, 402, 506);
        p.line(444, 481);
        // Both sides of the downstroke bow inward before lifting off the baseline.
        p.curve(412, 380, 373, 211, 373, 128);
        p.curve(373, foot * 0.78, 407, foot * 0.66, 499, foot * 0.88 + 30);
        p.line(519, 32);
        p.curve(476, 9, 426, -5, 385, -5);
        p.curve(411 - stem, -5, 373 - stem, 40, 373 - stem, 118);
        p.curve(373 - stem, 191, 388 - stem, 308, 419 - stem, 414 - foot * 0.2);
        p.curve(364 - stem * 0.79, 394 - foot * 0.18, 259, 388 - foot * 0.18, 225, 393 - foot * 0.18);
    }
    p.curve(202 + entry * 0.6, 305, 147 + entry * 0.7, 205, 87 + entry * 0.45, 144 - foot * 0.17 - entry * 0.24);
    p.finish(glyph);
}

export function drawCursiveF(glyph, width, xHeight, ascender, descender, stroke, math) {
    const p = new CursivePen(width, xHeight);
    const top = ascender / p.sy;
    const bottom = descender / p.sy + 14;
    const stem = Math.min(135, stroke / p.sx);
    const bar = Math.min(96, stroke * 0.80 / p.sy);
    const cross = 487;

    // Walk the outside from the crossbar up over the hook, then around the
    // descender. The counter below runs in the opposite direction.
    p.move(85, cross);
    p.line(173, cross);
    if (math) {
        symbols.drawCursiveF(p, top, stem, bar, cross);
    } else {
        p.curve(190, 625, 256, top + 5, 368, top + 5);
        p.curve(465, top + 5, 492, top - 86, 425, top - 165);
        p.line(425 - stem * 0.51, top - 136);
        p.curve(469 - stem * 0.62, top - 75, 422 - stem * 0.50, top - bar * 0.79, 366, top - bar * 0.79);
        p.curve(301, top - bar * 0.79, 191 + stem, 603, 173 + stem, cross);
    }
    p.line(466, cross);
    p.line(466, cross - bar);
    p.line(174 + stem, cross - bar);
    p.curve(282 + stem, 328, 494, 146, 495, 1);
    p.curve(495, bottom + 76, 434, bottom, 346, bottom);
    p.curve(192, bottom, 156, -28, 161, 168);
    p.line(170, cross - bar);
    p.line(85, cross - bar);
    p.line(85, cross);

    p.move(169 + stem, cross - bar - 79);
    p.curve(153 + stem, 102, 166 + stem, bottom + bar * 0.97, 343, bottom + bar * 0.97);
    p.curve(396, bottom + bar * 0.97, 495 - stem * 0.77, -83, 495 - stem * 0.77, -2);
    p.curve(495 - stem * 0.77, 107, 300 + stem * 0.45, 256, 169 + stem, cross - bar - 79);
    p.finish(glyph);
}

// Keep the squared cut but lift the pen along a continuous turn. The two
// sides share a horizontal tangent at the bottom of the i, l and t.
function lift(p, left, stem, bar, tip, rise = 52) {
    const right = left + stem;
    const mid = right + (tip - right) * 0.36;
    p.line(right, 163);
    p.curve(right, 101, right + 19, bar - 6, mid, bar - 6);
    p.curve(mid + 43, bar - 6, tip - 67, bar + rise * 0.4, tip - 21, bar + rise - 6);
    p.line(tip, rise);
    p.curve(tip - 59, 18, mid + 41, -6, mid - 11, -6);
    p.curve(left + 47, -6, left, 47, left, 157);
}

// The dot is composed later by the generator. Match the flag to the stem
// under that anchor in the unskewed frame, including narrower TXTR forms.
function dottedStem(p, stem, bar, descender, j) {
    const center = j ? 360 : 288;
    const left = center - stem / 2, right = center + stem / 2;
    const start = j ? 111 : 66;
    p.move(start, 472);
    p.curve(start + 58, 487, left - 12, 526, right, 526);
    if (j) {
        const end = Math.max(148, 127 / p.sx);
        p.line(right, -26);
        p.curve(right, -161, center + 2, descender, end + 68, descender);
        p.line(end, descender);
        p.line(end, descender + bar);
        p.curve(left - 36, descender + bar, left, descender + bar + 24, left, -21);
    } else {
        lift(p, left, stem, bar, 554, 37);
    }
    p.line(left, 518 - bar);
    p.curve(left - 40, 512 - bar, start + 53, 485 - bar, start + 3, 472 - bar);
}

function crossedStem(p, stem, bar) {
    const left = 255 - stem / 2, right = left + stem;
    const cross = 487;
    p.move(66, cross);
    p.line(left - 2, cross);
    p.line(left + 32, 644);
    p.line(right, 656);
    p.line(right, cross);
    p.line(506, cross);
    p.line(506, cross - bar);
    p.line(right, cross - bar);
    lift(p, left, stem, bar, 534);
    p.line(left, cross - bar);
    p.line(66, cross - bar);
}

function loopedStem(p, stem, bar, top) {
    // Let the return run diagonally through the stem. The loop stays open
    // above x-height even when the advance shrinks for texture healing.
    const left = 134, right = left + stem;
    const hair = bar * 0.84;
    const rim = 471 - stem * 0.72;
    p.move(56, 166);
    p.line(left, 216);
    p.line(left, 366);
    p.curve(left, 602, 211, top, 347, top);
    p.curve(426, top, 471, top - 48, 471, top - 136);
    p.curve(471, 431, 361, 292, right, 156 + stem * 0.64);
    lift(p, left, stem, bar, 528);
    p.line(74, 166 - hair);

    p.move(right, 207 + stem * 0.64 + hair * 0.25);
    p.curve(rim - 45, 409, rim, 518, rim, top - 146);
    p.curve(rim, top - hair - 26, rim - 18, top - hair, 337, top - hair);
    p.curve(right + 18, top - hair, right, 547, right, 371);
}

// The e has a rising cross stroke. Keep the same outside height and weight
// as the geometric bowls, leaving the bottom right open even in Bold.
function loopedE(p, stem, bar) {
    const left = 64, right = 528;
    const inside = left + stem, rim = right - stem * 0.94;
    const cross = 203 + bar * 0.88;
    p.move(left, 234);
    p.curve(left, 416, 162, 528, 320, 528);
    p.curve(456, 528, right, 470, right, 386);
    p.curve(right, 260, 387, 209, inside, 203);
    p.curve(inside, 115, inside + 57, bar - 8, 308, bar - 8);
    p.curve(376, bar - 8, 450, bar + 13, 489, bar + 36);
    p.line(514, 47);
    p.curve(469, 19, 387, -8, 302, -8);
    p.curve(144, -8, left, 69, left, 234);

    p.move(inside + 1, cross);
    p.curve(inside + 119, cross + 5, rim, 309, rim, 383);
    p.curve(rim, 430, rim - 40, 528 - bar * 0.93, 318, 528 - bar * 0.93);
    p.curve(225, 528 - bar * 0.93, inside + 13, 381, inside + 1, cross);
}

// Replace only the drawing of the selected base. Keep Iosevka's metrics,
// ranks and attachment points for accent composition and texture forks.
export function refineLetter(glyph, name, italic, metrics, math) {
    if (name !== "one.lnum" && !italic) return;
    if ((math && name === "e") || !["one.lnum", "dotlessi", "dotlessj", "t", "l", "e"].includes(name)) {
        if (isCellLetter(name)) fitCellEdges(glyph, glyph.advanceWidth);
        return;
    }
    const p = new CursivePen(glyph.advanceWidth, metrics.XH);
    const stem = Math.min(140, metrics.HSwToV(metrics.Stroke) / p.sx);
    const bar = metrics.Stroke / p.sy;
    switch (name) {
        case "one.lnum": {
            const left = 352 - stem / 2;
            const top = metrics.CAP / p.sy;
            p.move(89, top - 157);
            p.line(left, top);
            p.line(left + stem, top);
            p.line(left + stem, 0);
            p.line(left, 0);
            p.line(left, top - bar * 1.23);
            p.line(89, top - 157 - bar * 1.23);
            break;
        }
        case "e":
            loopedE(p, stem, bar);
            break;
        case "dotlessi":
        case "dotlessj":
            (math ? symbols.dottedStem : dottedStem)(p, stem, bar * 0.90, metrics.Descender / p.sy, name === "dotlessj");
            break;
        case "l":
            (math ? symbols.loopedStem : loopedStem)(p, stem, bar * 0.91, metrics.Ascender / p.sy + 7);
            break;
        case "t":
            (math ? symbols.crossedStem : crossedStem)(p, stem, bar * 0.91);
            break;
    }
    glyph.clearGeometry();
    p.finish(glyph);
    if (italic) fitCellEdges(glyph, glyph.advanceWidth);
}

// A narrow exit beside a bowl or shoulder. The stem joins the generator's
// existing curves, so these points are in font units before the slant.
export function drawShortExit(glyph, right, y, top, stem, bar, math) {
    const p = new CursivePen(600, 520);
    const left = right - stem;
    const foot = bar * 0.84;
    p.move(left, top);
    p.line(right, top);
    p.line(right, y + 131);
    if (math) {
        symbols.drawShortExit(p, right, y, foot, left);
    } else {
        p.curve(right, y + foot + 3, right + 17, y + foot - 20, right + 81, y + foot + 26);
        p.line(right + 100, y + 27);
        p.curve(right + 67, y + 6, right + 40, y - 6, right + 8, y - 6);
        p.curve(left + 32, y - 6, left, y + 32, left, y + 122);
    }
    p.finish(glyph);
}

// Keep the generator's u-shaped bowl. Turn the right stem into a shallow
// return, leaving daylight below the bowl in the narrow bold face.
export function drawYTail(glyph, right, top, bottom, stem, bar) {
    const p = new CursivePen(600, 520);
    const left = right - stem;
    const tip = Math.max(137, glyph.advanceWidth * 0.24);
    const mid = tip + (left - tip) * 0.4;
    p.move(left, top);
    p.line(right, top);
    p.line(right, -12);
    p.curve(right, -164, right - 52, bottom, mid, bottom);
    p.curve(mid - 47, bottom, tip + 23, bottom + 7, tip, bottom + 14);
    p.line(tip + 6, bottom + bar + 13);
    p.curve(tip + 38, bottom + bar + 4, mid - 24, bottom + bar, mid, bottom + bar);
    p.curve(left - 32, bottom + bar, left, -106, left, -7);
    p.finish(glyph);
}
