// Mathematical italics embedded in the upright fonts have their own
// shoulders, hooks and pen lifts. Reuse the text face's pen and metrics.

export function drawCursiveS(p, stem, bowl, entry) {
    p.move(60 - entry * 0.35, 184 + entry * 0.45);
    p.curve(128 - entry * 0.5, 245 + entry * 0.45, 181 - entry * 0.33, 325, 219 - entry * 0.16, 397);
    p.curve(191 - entry * 0.5, 449, 210 - entry * 0.5, 512, 261, 524);
    p.curve(311 + entry * 0.6, 537, 331 + entry * 0.6, 499, 310 + entry * 0.33, 460);
    p.line(280 + entry * 0.24, 411);
    p.curve(306, 346, 411, 261, 453, 179);
    p.curve(516, 55, 418, -5, 283, -5);
    p.curve(212, -5, 155, 1, 107, 12);
    p.line(110, 12 + bowl * 0.83);
    p.curve(166, bowl * 0.74, 221, bowl * 0.70, 281, bowl * 0.70);
    p.curve(389, bowl * 0.70, 475 - stem, 105, 453 - stem, 155);
    p.curve(435 - stem, 207, 295 - stem * 0.53, 295, 232 + entry * 0.32, 351 - entry * 0.3);
    p.curve(202 + entry * 0.3, 288, 144 + entry * 0.24, 218, 84 + entry * 0.55, 169 - bowl * 0.24 - entry * 0.3);
}

export function drawCursiveR(p, stem, foot) {
    p.line(244, 458);
    p.curve(298, 453, 351, 478, 385, 508);
    p.line(432, 482);
    // The shoulder folds into the right downstroke. The bottom turn is
    // shallow so a following letter has space beside the foot.
    p.curve(414, 361, 381, 177, 386, 112);
    p.curve(389, foot * 0.82, 420, foot * 0.70, 494, foot * 1.12);
    p.line(511, foot * 0.37);
    p.curve(453, -1, 404, -10, 365, 3);
    p.curve(376 - stem, 17, 374 - stem, 75, 384 - stem, 158);
    p.line(414 - stem, 414 - foot * 0.22);
    p.curve(305, 394 - foot * 0.18, 262, 388 - foot * 0.18, 225, 393 - foot * 0.18);
}

export function drawCursiveF(p, top, stem, bar, cross) {
    p.curve(184, 610, 245, top + 5, 368, top + 5);
    p.curve(463, top + 5, 479, top - 69, 431, top - 139);
    p.line(431 - stem * 0.54, top - 117);
    p.curve(459 - stem * 0.60, top - 60, 430 - stem * 0.53, top - bar * 0.79, 369, top - bar * 0.79);
    p.curve(304, top - bar * 0.79, 189 + stem, 626, 173 + stem, cross);
}

export function drawShortExit(p, right, y, foot, left) {
    p.curve(right, y + foot + 5, right + 11, y + foot - 16, right + 83, y + foot + 15);
    p.line(right + 96, y + 14);
    p.curve(right + 59, y - 2, right + 33, y - 6, right + 12, y - 6);
    p.curve(left + 28, y - 6, left, y + 27, left, y + 118);
}

// A pen lift on the right, with a square cut. The outside of the turn stays
// on the baseline a little longer than the inside. Used by i, l and t.
function lift(p, left, stem, bar, tip) {
    const right = left + stem;
    const mid = (right + tip) / 2 - 25;
    p.line(right, 158);
    p.curve(right, 98, right + 8, bar - 6, mid, bar - 6);
    p.curve(mid + 41, bar - 6, tip - 51, bar + 11, tip - 14, bar + 29);
    p.line(tip, 36);
    p.curve(tip - 50, 9, mid + 63, -6, mid - 7, -6);
    p.curve(left + 34, -6, left, 43, left, 143);
}

// The dot is composed later by the generator. Match the flag to the stem
// under that anchor in the unskewed frame, including narrower TXTR forms.
export function dottedStem(p, stem, bar, descender, j) {
    const center = j ? 360 : 288;
    const left = center - stem / 2, right = center + stem / 2;
    const start = j ? 111 : 66;
    p.move(start, 479);
    p.line(right, 526);
    if (j) {
        const end = Math.max(148, 127 / p.sx);
        p.line(right, -26);
        p.curve(right, -161, center + 2, descender, end + 68, descender);
        p.line(end, descender);
        p.line(end, descender + bar);
        p.curve(left - 36, descender + bar, left, descender + bar + 24, left, -21);
    } else {
        lift(p, left, stem, bar, 548);
    }
    p.line(left, 526 - bar - 47 * stem / (right - start));
    p.line(start, 479 - bar);
}

export function crossedStem(p, stem, bar) {
    const left = 255 - stem / 2, right = left + stem;
    const cross = 487;
    p.move(66, cross);
    p.line(left - 2, cross);
    p.line(left + 14, 640);
    p.line(right, 656);
    p.line(right, cross);
    p.line(506, cross);
    p.line(506, cross - bar);
    p.line(right, cross - bar);
    lift(p, left, stem, bar, 534);
    p.line(left, cross - bar);
    p.line(66, cross - bar);
}

export function loopedStem(p, stem, bar, top) {
    // Let the return run diagonally through the stem. The loop stays open
    // above x-height even when the advance shrinks for texture healing.
    const left = 134, right = left + stem;
    const hair = bar * 0.84;
    const rim = 471 - stem * 0.72;
    p.move(66, 180);
    p.line(left, 220);
    p.line(left, 366);
    p.curve(left, 602, 211, top, 347, top);
    p.curve(426, top, 471, top - 48, 471, top - 136);
    p.curve(471, 431, 368, 305, right, 169 + stem * 0.64);
    lift(p, left, stem, bar, 515);
    p.line(75, 180 - hair);

    p.move(right, 220 + stem * 0.64 + hair * 0.25);
    p.curve(rim - 45, 409, rim, 518, rim, top - 146);
    p.curve(rim, top - hair - 26, rim - 18, top - hair, 337, top - hair);
    p.curve(right + 18, top - hair, right, 547, right, 371);
}
