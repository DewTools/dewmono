"""Check the release fonts and render the input with HarfBuzz and FreeType."""
import argparse
import itertools
import json
import math
from pathlib import Path
from statistics import mean
from string import ascii_lowercase, ascii_letters, digits, punctuation
import unicodedata as ud

import freetype
from fontTools.ttLib import TTFont
from PIL import Image, ImageChops, ImageDraw
import uharfbuzz as hb

from build import EVIDENCE, FACES, FONTS, NERD_FACES, NERD_FONTS, ROOT, VERSION, WIDTHS, sha
from nerd import PATCHER, check_icons
from terminal import LONG

ACCENTS = json.loads((ROOT / "src/accents.json").read_text())
HEALING = "minimum"
FEATURES = tuple(itertools.product((False, True), repeat=2))
WORDS = ("observer", "return", "first", "refresh", "diff",
         "async", "function", "yield", "filter", "list", "jolly", "keys", "quick",
         "from", "sys", "import", "stdin", "data", "itertools", "islice", "print", "strip")


def need(condition, message):
    if not condition:
        raise ValueError(message)


def inventory(records, expected):
    by_name = {}
    for family_style, ps_name in records:
        need(ps_name and ps_name not in by_name.values(), f"Duplicate PostScript name: {ps_name}")
        need(family_style not in by_name, f"Duplicate face: {family_style}")
        by_name[family_style] = ps_name
    missing = set(expected) - by_name.keys()
    need(not missing, f"Missing faces: {sorted(missing)}")
    need(set(by_name) == set(expected), "Unexpected face in collection")


def repertoire():
    chars = "".join(ACCENTS.values())
    need(len(chars) == len(set(chars)) == 74, "Expected 74 distinct accent fixtures")
    for ch in chars:
        d = ud.normalize("NFD", ch)
        need(len(d) == 3 and ud.normalize("NFC", d) == ch, f"Bad fixture: {ch}")
        need(all(ud.combining(mark) == 230 for mark in d[1:]), f"Bad mark order: {ch}")
    return chars


def coverage():
    values = set()
    for line in (ROOT / "tests/ioskeley-coverage.txt").read_text().splitlines():
        if line.startswith("#"):
            continue
        lo, hi = (int(s, 16) for s in line.split("-"))
        values.update(range(lo, hi + 1))
    return values


class Renderer:
    def __init__(self, path):
        self.face = freetype.Face(str(path))
        self.font = hb.Font(hb.Face(path.read_bytes()))

    def shape(self, text, txtr=False, calt=False, lang="und"):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        buf.language = lang
        hb.shape(self.font, buf, {"TXTR": txtr, "calt": calt})
        return [(i.codepoint, i.cluster, p.x_advance, p.x_offset, p.y_offset)
                for i, p in zip(buf.glyph_infos, buf.glyph_positions)]

    def ink(self, run, ppem):
        """Draw in a padded box, with one common baseline and origin per input."""
        self.face.set_pixel_sizes(0, ppem)
        factor = ppem / self.font.face.upem
        advance = sum(g[2] for g in run)
        out = Image.new("L", (round(advance * factor) + 2 * ppem, 3 * ppem))
        pen = 0
        for gid, _, dx, ox, oy in run:
            self.face.load_glyph(gid, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
            slot = self.face.glyph
            bitmap = slot.bitmap
            if bitmap.width and bitmap.rows:
                mask = Image.frombytes("L", (bitmap.width, bitmap.rows), bytes(bitmap.buffer),
                                       "raw", "L", bitmap.pitch)
                x = ppem + round((pen + ox) * factor) + slot.bitmap_left
                y = 2 * ppem - round(oy * factor) - slot.bitmap_top
                box = (x, y, x + mask.width, y + mask.height)
                out.paste(ImageChops.lighter(out.crop(box), mask), (x, y))
            pen += dx
        return out


def check_metrics(font, face):
    width, style = face.width, face.style
    os2, hhea = font["OS/2"], font["hhea"]
    cmap = font.getBestCmap()
    cell = WIDTHS[width]
    need(coverage() <= cmap.keys(), "Missing Ioskeley character")
    blank = {int(cp, 16) for cp in (ROOT / "tests/ioskeley-blank.txt").read_text().split()}
    if face in NERD_FACES:
        blank.add(0xEC03)  # Codicons intentionally includes cod-blank.
    empty = {cp for cp, name in cmap.items() if font["glyf"][name].numberOfContours == 0}
    need(not (empty - blank), f"Empty mapped outlines: {sorted(empty - blank)}")
    need((font["head"].unitsPerEm, os2.sCapHeight, os2.sxHeight) == (1000, 690, 520), "Bad vertical metrics")
    need(hhea.ascent - hhea.descent + hhea.lineGap == 1250, "Bad line height")
    need(all(font["hmtx"][cmap[ch]][0] == cell for ch in range(32, 127)), "Bad ASCII advance")
    for ch in "ᶂ𝑒𝑓𝑠𝑟𝑦":
        symbol = cmap[ord(ch)]
        need(font["hmtx"][symbol][0] == cell, f"Bad symbol advance: {ch}")
        need(font["glyf"][symbol].numberOfContours != 0, f"Empty symbol: {ch}")
    weight = 700 if "Bold" in style else 400
    italic = "Italic" in style
    need(os2.usWeightClass == weight and os2.usWidthClass == 5 - list(WIDTHS).index(width), "Bad width or weight")
    need(bool(os2.fsSelection & 1) == italic and bool(os2.fsSelection & 32) == (weight == 700), "Bad style links")
    angle = (11.8 if face.companion else 15) if italic else 0
    need(abs(font["post"].italicAngle + angle) < 0.02, f"Bad italic angle in {face.key}")
    need(hhea.caretSlopeRise > 0 and
         abs(hhea.caretSlopeRun / hhea.caretSlopeRise - math.tan(math.radians(angle))) < .001,
         f"Bad caret angle in {face.key}")
    name = font["name"].getDebugName
    need((name(16) or name(1)) == face.family, "Bad typographic family")
    expected_legacy = face.legacy_family
    need(name(1) == expected_legacy and name(2).replace(" ", "") == style, f"Bad legacy name: {name(1)}, {name(2)}")
    major, minor, patch = map(int, VERSION.split("."))
    revision = major + (minor * 100 + patch) / 10000
    versions = {n.toUnicode() for n in font["name"].names if n.nameID == 5}
    need(versions == {f"Version {VERSION}"} and abs(font["head"].fontRevision - revision) <= 0.5 / 65536,
         f"Unexpected version: {versions}, {font['head'].fontRevision}")
    return {"family": face.family, "file": face.file.as_posix(), "angle": angle,
            "version": VERSION, "cell": cell, "weight": weight, "characters": len(cmap),
            "postscript": name(6), "full_name": name(4), "unique_id": name(3)}


def check_accents(renderer, font, cell):
    maxima = {}
    for group, chars in ACCENTS.items():
        limit = 975 if group == "vietnamese" else 985
        maximum = 0
        for ch in chars:
            name = font.getBestCmap()[ord(ch)]
            g = font["glyf"][name]
            need(g.yMax <= limit, f"Accent exceeds height: {ch} {g.yMax}")
            maximum = max(maximum, g.yMax)
            coords, _, _ = g.getCoordinates(font["glyf"])
            above = [x for x, y in coords if y > (715 if ch.isupper() else 550)]
            need(above and min(above) >= 0 and max(above) <= cell, f"Accent cell overflow: {ch}")
            base_run = renderer.shape(ch)
            expected = renderer.ink(base_run, 64).tobytes()
            for lang, txtr, form in itertools.product(("und", "vi"), (False, True), ("NFC", "NFD")):
                run = renderer.shape(ud.normalize(form, ch), txtr, lang=lang)
                need(sum(g[2] for g in run) == cell, f"Accent advance: {ch}")
                need(renderer.ink(run, 64).tobytes() == expected, f"Accent changed: {ch}, {lang}, {form}, TXTR={txtr}")
            for txtr in (False, True):
                composed = renderer.shape("i" + ch + "m", txtr, lang="vi")
                decomposed = renderer.shape("i" + ud.normalize("NFD", ch) + "m", txtr, lang="vi")
                need(sum(g[2] for g in composed) == sum(g[2] for g in decomposed) == 3 * cell,
                     f"Accent context moved: {ch}")
                need(renderer.ink(composed, 64).tobytes() == renderer.ink(decomposed, 64).tobytes(),
                     f"Accent context lost equivalence: {ch}")
        maxima[group] = maximum
    for txtr in (False, True):
        reverse = renderer.ink(renderer.shape("A\u0301\u0302", txtr), 64)
        correct = renderer.ink(renderer.shape("Ấ", txtr), 64)
        need(reverse.tobytes() != correct.tobytes(), "Reversed marks lost their order")
    return maxima


def check_healing(renderer, cell):
    masks = {}
    arrows = {}
    for txtr, calt in FEATURES:
        run = renderer.shape(HEALING, txtr, calt)
        need([g[1:3] for g in run] == [(i, cell) for i in range(len(HEALING))], "Texture grid moved")
        masks[txtr, calt] = renderer.ink(run, 64).tobytes()
        arrow = renderer.shape("->", txtr, calt)
        need(sum(g[2] for g in arrow) == 2 * cell, "Arrow width changed")
        arrows[txtr, calt] = renderer.ink(arrow, 64).tobytes()
        for word in WORDS:
            shaped = renderer.shape(word, txtr, calt)
            need([g[1:3] for g in shaped] == [(i, cell) for i in range(len(word))], f"Grid moved: {word}")
    for calt in (False, True):
        need(masks[False, calt] != masks[True, calt], "TXTR failed to change ink")
    for txtr in (False, True):
        need(arrows[txtr, False] != arrows[txtr, True], "calt failed to change arrow ink")
    for calt in (False, True):
        need(arrows[False, calt] == arrows[True, calt], "TXTR affected the ligature control")
    for ch in "sfr":
        plain = renderer.ink(renderer.shape(ch), 64)
        need(plain.tobytes() == renderer.ink(renderer.shape(ch, True), 64).tobytes(), ch)


def check_cursive_ink(renderer, item, ch):
    # Test the rendered glyph selected by shaping, including contextual variants.
    size = 128
    ink = renderer.ink([item], size)
    mask = ink.point(lambda gray: 255 if gray >= 128 else 0)
    bounds = mask.getbbox()
    need(bounds, f"Empty cursive {ch}")
    top_row = mask.crop((0, bounds[1], mask.width, bounds[1] + 1)).getbbox()
    ImageDraw.floodfill(mask, (top_row[0], bounds[1]), 128)
    need(mask.getextrema()[1] == 128, f"Disconnected ink in {ch}")

    if ch in "flke":
        # After coloring the outside, only the enclosed counter is still zero.
        ImageDraw.floodfill(mask, (0, 0), 64)
        counter = mask.point(lambda gray: 255 if gray == 0 else 0).getbbox()
        need(counter, f"Closed counter missing from {ch}")
        if ch == "f":
            need(counter[3] > 2 * size, "Missing f loop below baseline")
        elif ch == "l":
            need(counter[1] < size * 1.48 and counter[3] < 2 * size, "Missing upper l loop")
        elif ch == "k":
            need(counter[1] >= size * 1.48 and counter[3] < 2 * size, "Misplaced k loop")
        else:
            need(counter[3] < 2 * size - size * 0.18, "Misplaced e counter")
    elif ch == "s":
        # A horizontal cut through the rising entry and the bowl crosses two strokes.
        y = 2 * size - round(size * 0.23)
        row = list(mask.crop((0, y, mask.width, y + 1)).get_flattened_data())
        need(sum(a == 0 and b != 0 for a, b in zip(row, row[1:])) == 2, "Missing s entry")
    elif ch == "r":
        # Locate the center of the low downstroke on the right half of the design cell.
        y = 2 * size - round(size * 0.10)
        low = mask.crop((0, y, mask.width, y + 1)).getbbox()
        # Allow for the slant shifting the lower stem left in the rendered cell.
        center = (low[0] + low[2]) / 2 - size if low else 0
        need(center > size * item[2] / renderer.font.face.upem * 0.40, "Missing right downstroke of r")


def check_lowercase_pairs(renderer, font, cell):
    """Include the left, right and both-sided texture alternates of each letter."""
    seen = set()
    for a, b in itertools.product(ascii_lowercase, repeat=2):
        word = a + b + a
        for txtr in (False, True):
            run = renderer.shape(word, txtr)
            need([g[1:3] for g in run] == [(0, cell), (1, cell), (2, cell)], f"Grid moved: {word}")
            for gid, i, _, dx, dy in run:
                key = (gid, dx, dy)
                if key in seen:
                    continue
                glyph = font["glyf"][font.getGlyphName(gid)]
                need(0 <= glyph.xMin + dx < glyph.xMax + dx <= cell, f"Clipped {word[i]} in {word}")
                seen.add(key)
    return len(seen)


def check_narrow_loop(renderer, cell):
    # Sample the inside of the lower loop in the native 12-ppem word raster.
    # This row crosses both sides of the loop, two pixels above the baseline.
    samples = []
    size = 12
    for word, txtr in itertools.product(("first", "refresh", "diff"), (False, True)):
        ink = renderer.ink(renderer.shape(word, txtr), size)
        for index, ch in enumerate(word):
            if ch != "f":
                continue
            x = size + round(index * cell * size / renderer.font.face.upem) + 2
            y = 2 * size - 2
            left, inside, right = ink.crop((x-1, y, x+2, y+1)).get_flattened_data()
            need(inside < 128 and left >= 128 and right >= 128,
                 f"Loop filled in {word} at 12 ppem, TXTR={txtr}: {left}, {inside}, {right}")
            samples.append(inside)
    return max(samples)


def check_compact_base(font, base, accent):
    # Flattening a double accent can round the same control point differently
    # from its standalone glyph. Allow one design unit, including off-curves.
    table = font["glyf"]
    body = table[font.getBestCmap()[ord(base)]]
    marked = table[font.getBestCmap()[ord(accent)]]
    points = list(body.getCoordinates(table)[0])
    remaining = [(x, y) for x, y in marked.getCoordinates(table)[0] if y <= body.yMax + 1]
    need(len(remaining) == len(points), f"Changed contour size in {accent}")
    for x, y in points:
        nearest = min(remaining, key=lambda p: max(abs(p[0] - x), abs(p[1] - y)))
        need(max(abs(nearest[0] - x), abs(nearest[1] - y)) <= 1, f"Changed base in {accent}")
        remaining.remove(nearest)


def check_cursive(renderer, font, width):
    checked = set()
    for txtr, calt in FEATURES:
        for word in WORDS:
            for item in renderer.shape(word, txtr, calt):
                gid, cluster, cell, offset, _ = item
                ch = word[cluster]
                if ch not in "sfrlktaenhuy" or (ch, gid, offset) in checked:
                    continue
                glyph = font["glyf"][font.getGlyphName(gid)]
                need(0 <= glyph.xMin + offset <= glyph.xMax + offset <= cell, f"Clipped {ch} in {word}")
                check_cursive_ink(renderer, item, ch)
                checked.add((ch, gid, offset))

    for ch, derivatives in (("r", "ŕ"), ("s", "śṥ"), ("f", "ḟ"), ("a", "áấ"),
                            ("e", "éế"), ("l", "ĺ"), ("n", "ñ"), ("u", "üǖ"),
                            ("t", "ṫ"), ("k", "ḱ"), ("ı", "íḯ"), ("ȷ", "ĵ"), ("y", "ý")):
        body = renderer.ink(renderer.shape(ch), 64)
        box = (0, body.getbbox()[1], body.width, body.height)
        for accent in derivatives:
            plain = renderer.ink(renderer.shape(accent), 64).tobytes()
            if accent in "ấếǖḯ":
                check_compact_base(font, ch, accent)
            for txtr, calt, form in itertools.product((False, True), (False, True), ("NFC", "NFD")):
                run = renderer.shape(ud.normalize(form, accent), txtr, calt)
                need(sum(g[2] for g in run) == WIDTHS[width], f"Accent advance: {accent}")
                ink = renderer.ink(run, 64)
                need(ink.getbbox()[1] < box[1] and ink.tobytes() == plain, f"Accent changed: {accent}, {form}")
                if accent not in "ấếǖḯ":
                    need(ink.crop(box).tobytes() == body.crop(box).tobytes(), f"Wrong cursive base: {accent}")
    if width == "UltraCondensed":
        for txtr, calt in FEATURES:
            for gid, _, cell, dx, _ in renderer.shape(HEALING, txtr, calt):
                glyph = font["glyf"][font.getGlyphName(gid)]
                need(0 <= glyph.xMin + dx <= glyph.xMax + dx <= cell,
                     f"Clipped {font.getGlyphName(gid)} in {HEALING}: {glyph.xMin + dx}, {glyph.xMax + dx}")


def check_oblique(font, renderer, cell):
    table, cmap = font["glyf"], font.getBestCmap()
    for ch in ascii_letters + digits + punctuation:
        glyph = table[cmap[ord(ch)]]
        need(0 <= glyph.xMin < glyph.xMax <= cell, f"Oblique overflow: {ch} [{glyph.xMin}, {glyph.xMax}]")
    need(table[cmap[ord("f")]].yMin >= -10, "Cursive f in Italic")

    # The counter of Upright's double-storey a sits below half the x-height.
    size = 128
    ink = renderer.ink(renderer.shape("a"), size)
    mask = ink.point(lambda gray: 255 if gray >= 128 else 0)
    ImageDraw.floodfill(mask, (0, 0), 64)
    counter = mask.point(lambda gray: 255 if gray == 0 else 0).getbbox()
    need(counter and 2 * size - counter[1] < size * 0.26, "Expected a double-storey a in Italic")

    # Measure the actual stem as well as the slope in the font metadata.
    points = table[cmap[ord("l")]].getCoordinates(table)[0]
    slopes = [(x1 - x0) / (y1 - y0) for (x0, y0), (x1, y1) in itertools.pairwise(points)
              if abs(y1 - y0) > 360]
    need(slopes and all(abs(s - math.tan(math.radians(15))) < .003 for s in slopes), "Bad Italic stem slope")
    for ch, direction in (("/", 1), ("\\", -1), ("|", 0)):
        glyph = table[cmap[ord(ch)]]
        pts = glyph.getCoordinates(table)[0]
        top = mean(x for x, y in pts if y == glyph.yMax)
        bottom = mean(x for x, y in pts if y == glyph.yMin)
        if direction:
            need(direction * (top - bottom) > cell / 4, f"Ambiguous {ch} in Italic")
        else:
            need(abs(top - bottom) <= 1, "Slanted vertical bar in Italic")
    for ch, marked in (("a", "ấ"), ("e", "ế"), ("u", "ǖ")):
        check_compact_base(font, ch, marked)


def check_terminal(font, original, renderer):
    cmap = font.getBestCmap()
    cell = WIDTHS[original.width]
    with TTFont(FONTS / original.file) as source:
        native = source.getBestCmap()
        need(native.keys() <= cmap.keys(), "Lost a native character")
        additions = cmap.keys() - native.keys()
        check_icons(additions)
        for cp, name in native.items():
            advance = source["hmtx"][name][0]
            if advance <= cell:
                need(cmap[cp] == name, f"Replaced native glyph U+{cp:04X}")
            need(font["hmtx"][cmap[cp]][0] == min(cell, advance), f"Grid changed at U+{cp:04X}")
        for tag in ("GSUB", "GPOS", "GDEF"):
            need(font.reader[tag] == source.reader[tag], f"Shaping changed: {tag}")
        need(font["cmap"].getcmap(0, 5).uvsDict == source["cmap"].getcmap(0, 5).uvsDict,
             "Changed variation sequences")
    need(all(font["hmtx"][cmap[cp]][0] == cell for cp in additions), "Icon advance mismatch")
    for table in font["cmap"].tables:
        if table.format in (4, 12):
            expected = cmap if table.format == 12 else {cp: n for cp, n in cmap.items() if cp <= 0xFFFF}
            need(table.cmap == expected, "Inconsistent character map")
    for cp in LONG:
        glyph = font["glyf"][cmap[cp]]
        need(0 <= glyph.xMin < glyph.xMax <= cell, f"Long symbol overflow U+{cp:04X}")
    for symbol in ("→", "⟶", "\ue0b0", "\ue725", "\uf07b", "\uf09b", "\U000f0179"):
        run = renderer.shape(symbol)
        need(len(run) == 1 and run[0][0] and run[0][2] == cell, f"Bad terminal symbol {symbol}")
    for size in (12, 16):
        short, long = [renderer.ink(renderer.shape(ch), size) for ch in "→⟶"]
        need(short.tobytes() != long.tobytes(), f"Identical arrows at {size}px")
    return additions


def check_upright(face, root, collection):
    main = next(f for f in collection if not f.companion and f.drawing == face.drawing)
    with TTFont(root / main.file) as a, TTFont(root / face.file) as b:
        for tag in ("glyf", "loca", "cmap", "hmtx", "GDEF", "GSUB", "GPOS"):
            need(a.reader[tag] == b.reader[tag], f"Uprights differ in {tag}: {face.key}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--available", action="store_true", help="Check an incomplete proof batch")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--nerd", action="store_true")
    args = parser.parse_args()
    repertoire()
    faces = {}
    expected = []
    collection, root, reports = (NERD_FACES, NERD_FONTS, EVIDENCE / "nerd") if args.nerd else (FACES, FONTS, EVIDENCE)
    for original, face in zip(FACES, collection, strict=True):
        width, style = face.width, face.style
        expected.append(face.key)
        path = root / face.file
        if args.available and not path.exists():
            continue
        need(path.is_file(), f"Missing face: {face}")
        with TTFont(path) as font:
            record = check_metrics(font, face)
            renderer = Renderer(path)
            record["accent_max_y"] = check_accents(renderer, font, WIDTHS[width])
            check_healing(renderer, WIDTHS[width])
            if "Italic" in style:
                if face.companion:
                    check_cursive(renderer, font, width)
                    record["f_tail"] = "loop"
                else:
                    check_oblique(font, renderer, WIDTHS[width])
                record["lowercase_variants_checked"] = check_lowercase_pairs(renderer, font, WIDTHS[width])
                if face.companion and width == "UltraCondensed":
                    record["f_loop_12ppem_max_ink"] = check_narrow_loop(renderer, WIDTHS[width])
            elif face.companion and not args.available:
                check_upright(face, root, collection)
            if args.nerd:
                additions = check_terminal(font, original, renderer)
                record.update(icons=len(additions), source_sha256=sha(FONTS / original.file))
            record["sha256"] = sha(path)
            faces[face.key] = record
            print(f"{face.key}: passed", flush=True)
    need(bool(faces), "No faces available")
    if not args.available:
        need(set(root.glob("*/*.ttf")) == {root / f.file for f in collection}, "Unexpected TTF file")
        all_faces = faces
        if args.nerd:
            standard = json.loads((EVIDENCE / "faces.json").read_text())["faces"]
            for original in FACES:
                need(standard[original.key]["sha256"] == faces[original.nerd.key]["source_sha256"],
                     f"Standard font changed: {original.key}")
            all_faces = standard | faces
            expected.extend(f.key for f in FACES)
        for field in ("postscript", "full_name", "unique_id"):
            inventory([(k, v[field]) for k, v in all_faces.items()], expected)
    output = args.output or (None if args.available else reports / "faces.json")
    if output:
        output.parent.mkdir(exist_ok=True, parents=True)
        report = {"texture_sample": HEALING, "faces": faces}
        if args.nerd:
            report.update(nerd_fonts=PATCHER, added_codepoints=[f"U+{cp:04X}" for cp in sorted(additions)])
        output.write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main()
