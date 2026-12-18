// Final sigma at narrow widths. A cubic turn keeps the tail open when the
// generator derives the extra-heavy mathematical alphabets from Bold.
import { ContourSetGeometry, TransformedGeometry } from "@iosevka/geometry";
import { Point } from "@iosevka/geometry/point";

export function drawNarrowSigma(glyph, width, height, descender, stroke) {
    const left = width * 0.17, right = width * 0.85;
    const sw = Math.min(stroke, (right - left) * 0.37);
    const mid = width * 0.48;
    const tail = Math.max(descender, -height * 0.40);
    const c = [];
    const vertex = (x, y) => c.push(Point.corner(x, y));
    function cubic(x1, y1, x2, y2, x3, y3) {
        c.push(new Point(Point.Type.CubicStart, x1, y1),
               new Point(Point.Type.CubicEnd, x2, y2), Point.corner(x3, y3));
    }
    vertex(right, height - sw * 0.25);
    cubic(right - sw * 0.42, height, mid + sw * 0.3, height + 5, mid, height + 5);
    cubic(left + sw * 0.16, height + 5, left, height * 0.73, left, height * 0.51);
    cubic(left, height * 0.18, left + sw * 0.4, sw * 0.06, mid, -sw * 0.3);
    cubic(right - sw * 0.35, -sw * 0.78, right - sw * 0.90, tail + sw, mid, tail + sw);
    vertex(mid - sw * 0.22, tail + sw);
    vertex(mid - sw * 0.22, tail);
    cubic(right - sw * 0.12, tail, right, tail + sw * 0.36, right, tail + sw * 1.10);
    cubic(right, -sw * 0.18, right - sw * 0.40, sw * 0.04, mid + sw * 0.35, sw * 0.51);
    cubic(left + sw, sw * 0.96, left + sw, height * 0.25, left + sw, height * 0.52);
    cubic(left + sw, height * 0.82, mid, height - sw * 0.90, mid + sw * 0.28, height - sw * 0.90);
    cubic(right - sw * 0.45, height - sw * 0.90, right - sw * 0.26, height - sw * 1.15, right, height - sw * 1.30);
    glyph.includeGeometry(TransformedGeometry.create(glyph.gizmo, new ContourSetGeometry([c])));
}
