"""Render font proofs at the indicated ppem from the actual TTF files."""
import argparse
from pathlib import Path
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
from build import EVIDENCE, FONTS, ROOT, STYLES, VERSION, WIDTHS, suffix
from validate import Renderer

OUTPUT = EVIDENCE
TEXT = "Cage CcG 0O1l   observer   return   first   ś ṥ   minimum"
ACCENT_TEXT = "Ấấ Ầầ Ẩẩ Ẫẫ   Ắắ Ằằ   Ǖǖ Ǘǘ Ǚǚ Ǜǜ   Ǻǻ Ȫȫ ṥ"


def put(page, renderer, text, size, x, baseline, healing=False, color=0):
    ink = renderer.ink(renderer.shape(text, healing), size)
    page.paste(color, (x - size, baseline - 2 * size), ink)


def alphabet():
    """Align the same characters in all four styles at Normal width."""
    page = Image.new("RGB", (1440, 1104), "#f8f6ef")
    draw = ImageDraw.Draw(page)
    faces = [Renderer(FONTS / f"DewMono-{style}.ttf") for style in STYLES]
    put(page, faces[2], "DEW MONO   /   " + VERSION, 28, 62, 60, color="#192421")
    put(page, faces[0], "NORMAL    /    600 UNITS", 22, 1059, 59, color="#192421")
    rows = ("abcdefg hijklmn opqrst uvwxyz", "ABCDEFG HIJKLMN OPQRST UVWXYZ",
            "0123456789  (){}[]  => != // #")
    for index, (name, face) in enumerate(zip(("Regular", "Italic", "Bold", "Bold Italic"), faces)):
        y = 88 + 248 * index
        if index == 2:
            draw.rectangle((0, y, page.width, page.height), fill="#142623")
        else:
            draw.line((64, y, 1376, y), fill="#b6bdb5" if index < 2 else "#57706a", width=2)
        put(page, faces[2], name, 25, 62, y + 67, color="#006558" if index < 2 else "#8ee5c2")
        for line, text in enumerate(rows):
            put(page, face, text, 60, 274, y + 70 + 68 * line, color="#192421" if index < 2 else "#f8f6ef")
    page.save(OUTPUT / "alphabet.png")


def sheet(faces, filename):
    label = ImageFont.load_default(size=13)
    page = Image.new("L", (970, 32 + 138 * len(faces)), 255)
    draw = ImageDraw.Draw(page)
    for index, name in enumerate(faces):
        top = 14 + index * 138
        renderer = Renderer(FONTS / f"DewMono-{name}.ttf")
        draw.text((14, top), "Dew Mono   " + name, fill=45, font=label)
        for row, size in enumerate((12, 14, 16)):
            y = top + 36 + row * 22
            draw.text((15, y-11), f"{size} px", fill=75, font=label)
            put(page, renderer, TEXT, size, 90, y)
        put(page, renderer, "gjpqy  gjpqy  gjpqy  gjpqy  gjpqy", 16, 90, top+107)
        put(page, renderer, ACCENT_TEXT, 16, 90, top+127)
    page.save(OUTPUT / filename)


def construction():
    page = Image.new("L", (1020, 340), 255)
    d = ImageDraw.Draw(page)
    for row, style in enumerate(("Regular", "Italic")):
        r = Renderer(FONTS / f"DewMono-{style}.ttf")
        y = 16 + 165*row
        d.text((16, y), style, font=ImageFont.load_default(size=17), fill=40)
        put(page, r, "r s observer", 108, 40, y+125)
    page.save(OUTPUT / "cursive.png")


def cursive_study(fonts, faces):
    """Render each sample from its named face at native pixel scale."""
    with TTFont(fonts / "DewMono-Italic.ttf") as font:
        version = font["name"].getDebugName(5).removeprefix("Version ")
    if len(version.split(".")) != 3 or not all(part.isdecimal() for part in version.split(".")):
        raise ValueError(f"Unexpected font version: {version}")
    out = ROOT / "evidence" / version
    out.mkdir(exist_ok=True, parents=True)
    words = "observer return first refresh diff"
    sample = "async filter jolly keys light yield"
    label = ImageFont.load_default(size=13)
    page = Image.new("L", (985, 32 + 176 * len(faces)), 255)
    draw = ImageDraw.Draw(page)
    for index, name in enumerate(faces):
        top = 14 + index * 176
        path = fonts / f"DewMono-{name}.ttf"
        with TTFont(path) as font:
            if font["name"].getDebugName(5) != f"Version {version}":
                raise ValueError(f"Mixed versions in cursive proof: {name}")
        renderer = Renderer(path)
        draw.text((14, top), f"Dew Mono {version}  /  {name}", fill=35, font=label)
        for column, healing in enumerate((False, True)):
            x = 70 + 458 * column
            draw.text((x, top + 18), "TXTR on" if healing else "TXTR off", fill=75, font=label)
            for row, size in enumerate((12, 14, 16)):
                baseline = top + 49 + 21 * row
                for y, line in ((baseline, "s f r   " + words), (baseline + 65, "a i l   " + sample)):
                    if column == 0:
                        draw.text((14, y - 12), f"{size} px", fill=75, font=label)
                    put(page, renderer, line, size, x, y, healing)
    page.save(out / ("cursive-widths.png" if len(faces) == 10 else "cursive-trials.png"))

    page = Image.new("L", (990, 394), 255)
    draw = ImageDraw.Draw(page)
    renderer = Renderer(fonts / "DewMono-Italic.ttf")
    draw.text((20, 12), f"Dew Mono {version}  /  Normal Italic  /  TXTR off", fill=35, font=label)
    draw.text((20, 37), "96 px", fill=75, font=label)
    put(page, renderer, "a e i j k l t fy", 96, 22, 126)
    draw.text((20, 160), "40 px", fill=75, font=label)
    put(page, renderer, words, 40, 22, 227)
    put(page, renderer, sample, 40, 22, 281)
    put(page, renderer, "á ấ é ế ḟ ḯ ĵ ḱ ĺ ñ ŕ ś ṥ ṫ ü ǖ", 40, 22, 346)
    page.save(out / "cursive-detail.png")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("stage", choices=("proof", "all", "cursive", "cursive-trial"))
    p.add_argument("--font-dir", type=Path, default=FONTS, help="Font directory for a cursive study")
    args = p.parse_args()
    if args.stage.startswith("cursive"):
        faces = [suffix(w, s) for w in WIDTHS for s in ("Italic", "BoldItalic")]
        if args.stage == "cursive-trial":
            faces = ["Italic", "UltraCondensedItalic", "UltraCondensedBoldItalic"]
        cursive_study(args.font_dir, faces)
        raise SystemExit
    OUTPUT.mkdir(parents=True, exist_ok=True)
    construction()
    if args.stage == "proof":
        sheet(["Regular", "Italic", "UltraCondensed", "UltraCondensedItalic", "UltraCondensedBoldItalic"], "proof-faces.png")
    else:
        alphabet()
        sheet([suffix(w,s) for w in WIDTHS for s in ("Regular","Bold")], "uprights.png")
        sheet([suffix(w,s) for w in ("Normal", "UltraCondensed") for s in ("Italic", "BoldItalic")], "italics.png")
