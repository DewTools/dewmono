"""One-cell terminal forms for the existing Dew Mono character set."""
import math

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables._g_l_y_f import flagOverlapSimple

LONG = (0x27DD, 0x27DE, *range(0x27F5, 0x2800), 0x2B33, *range(0x1F8D0, 0x1F8D9))


def long_symbol(cp, cell, bold, slope):
    """Draw on a 600-unit grid about the math axis, with smaller heads and longer shafts."""
    pen = TTGlyphPen(None)
    stroke = 84 if bold else 62

    def polygon(*points):
        # Clockwise contours keep intersections filled, including mirrored strokes.
        if sum(x * v - y * u for (x, y), (u, v) in zip(points, points[1:] + points[:1])) > 0:
            points = points[::-1]
        pen.moveTo(points[0])
        for point in points[1:]:
            pen.lineTo(point)
        pen.closePath()

    def bar(x, end, y=0, thickness=stroke):
        h = thickness / 2
        polygon((x, y-h), (x, y+h), (end, y+h), (end, y-h))

    def vertical(x, h):
        polygon((x, -h), (x, h), (x+stroke, h), (x+stroke, -h))

    def head(x, direction, y=0, size=133):
        # The long arrow has a compact chevron even when the ordinary arrow
        # already occupies nearly the entire cell.
        d = direction
        t = stroke * .64
        back = x - d * size
        polygon((x, y), (back, y+size), (back-d*t, y+size-t),
                (x-d*2*t, y), (back-d*t, y-size+t), (back, y-size))

    def harpoon(y, right, short):
        def at(x, dy):
            return (x if right else 600-x, y + dy * (1 if y > 0 else -1))
        start, end = (130, 470) if short else (12, 588)
        h = stroke / 2
        polygon(at(start, -h), at(end, -h), at(end-145, 145+h),
                at(end-145-stroke*.72, 145+h-stroke*.5), at(end-stroke*1.7, h), at(start, h))

    if cp in (0x27DD, 0x27DE):
        vertical(14 if cp == 0x27DD else 586-stroke, 294)
        bar(14, 586)
    elif 0x27F5 <= cp <= 0x27FE:
        double = cp in (0x27F8, 0x27F9, 0x27FA, 0x27FD, 0x27FE)
        left = cp in (0x27F5, 0x27F7, 0x27F8, 0x27FA, 0x27FB, 0x27FD)
        right = cp in (0x27F6, 0x27F7, 0x27F9, 0x27FA, 0x27FC, 0x27FE)
        if cp >= 0x27FB:
            vertical(586-stroke if left else 14, 190)
        if left:
            head(6, -1, size=184 if double else 133)
        if right:
            head(594, 1, size=184 if double else 133)
        inset = 113 if double else 54
        for y in (-72, 72) if double else (0,):
            bar(inset if left else 14, 600-inset if right else 586, y, stroke*.85 if double else stroke)
    elif cp in (0x27FF, 0x2B33):
        wave = [(12, 0), (78, 76), (166, -76), (254, 76), (342, -76), (418, 0), (548, 0)]
        h = stroke*.60
        outline = [(x, y+h) for x, y in wave] + [(x, y-h) for x, y in reversed(wave)]
        if cp == 0x2B33:
            outline = [(600-x, y) for x, y in outline]
            head(6, -1)
        else:
            head(594, 1)
        polygon(*outline)
    elif cp == 0x1F8D0:
        for dy, d in ((174, 1), (-174, -1)):
            bar(42, 558, dy)
            head(300 + d*294, d, dy)
    elif 0x1F8D1 <= cp <= 0x1F8D5:
        right = cp <= 0x1F8D3
        harpoon(108, right, cp in (0x1F8D3, 0x1F8D5))
        harpoon(-108, not right, cp in (0x1F8D2, 0x1F8D4))
    elif cp in (0x1F8D6, 0x1F8D7):
        head(594, 1)
        bar(12, 546)
        for x, delta in ((232, 128), (232, -128)) if cp == 0x1F8D6 else ((140, 70), (304, 70)):
            t = stroke*.42
            polygon((x-delta-t, -205), (x+delta-t, 205), (x+delta+t, 205), (x-delta+t, -205))
    elif cp == 0x1F8D8:
        bar(54, 546)
        head(6, -1, size=120)
        head(594, 1, size=120)
        # Dependent lobe under the shaft.
        pen.moveTo((412, 0))
        pen.qCurveTo((412, -300), (300, -300))
        pen.qCurveTo((188, -300), (188, 0))
        pen.lineTo((188+stroke*.8, 0))
        pen.qCurveTo((188+stroke*.8, -222), (300, -222))
        pen.qCurveTo((412-stroke*.8, -222), (412-stroke*.8, 0))
        pen.closePath()
    else:
        raise ValueError(f"Unknown long symbol {cp:X}")

    glyph = pen.glyph()
    glyph.flags[0] |= flagOverlapSimple
    # Slant each outline around the axis, then fit just the ink inside the cell.
    points = [(x * cell/600 + y*slope, 340+y) for x, y in glyph.coordinates]
    low, high = min(x for x, _ in points), max(x for x, _ in points)
    scale = min(1, (cell-42)/(high-low))
    for i, (x, y) in enumerate(points):
        glyph.coordinates[i] = (round((x-(low+high)/2)*scale + cell/2), round(y))
    glyph.recalcBounds(None)
    return glyph


def terminal_spacing(font):
    cmap = font.getBestCmap()
    cell = font["hmtx"][cmap[32]][0]
    gsub = font["GSUB"].table
    narrow = {src: dst for rec in gsub.FeatureList.FeatureRecord if rec.FeatureTag == "NWID"
              for i in rec.Feature.LookupListIndex for sub in gsub.LookupList.Lookup[i].SubTable
              for src, dst in sub.mapping.items()}
    # No existing glyph index changes. Leave the original GSUB bytes intact
    # instead of asking fontTools to repack all the lookups on save.
    font.tables.pop("GSUB")
    for table in font["cmap"].tables:
        if table.isUnicode():
            for cp, name in table.cmap.items():
                table.cmap[cp] = narrow.get(name, name)
    slope = math.tan(math.radians(-font["post"].italicAngle))
    for cp in LONG:
        name = cmap[cp]
        glyph = long_symbol(cp, cell, font["OS/2"].usWeightClass == 700, slope)
        font["glyf"][name] = glyph
        font["hmtx"][name] = cell, glyph.xMin
    wide = [hex(cp) for cp, name in cmap.items() if font["hmtx"][name][0] not in (0, cell)]
    if wide:
        raise ValueError(f"Unexpected widths after terminal conversion: {wide[:10]}")
