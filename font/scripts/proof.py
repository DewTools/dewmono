"""Render font proofs at the indicated ppem from the actual TTF files."""
import argparse
from pathlib import Path
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
from build import EVIDENCE, FACES, FONTS, NERD_FACES, NERD_FONTS, PROOF, ROOT, VERSION, WIDTHS, suffix
from terminal import LONG
from validate import Renderer

OUTPUT = EVIDENCE
TEXT = "Cage CcG 0O1l   observer   return   first   ś ṥ   minimum"
ACCENT_TEXT = "Ấấ Ầầ Ẩẩ Ẫẫ   Ắắ Ằằ   Ǖǖ Ǘǘ Ǚǚ Ǜǜ   Ǻǻ Ȫȫ ṥ"


def put(page, renderer, text, size, x, baseline, healing=False, color=0):
    ink = renderer.ink(renderer.shape(text, healing), size)
    page.paste(color, (x - size, baseline - 2 * size), ink)


DRAWINGS = {face.drawing: face.file for face in FACES if not face.companion or "Italic" in face.style}
STYLES = ("Regular", "Italic", "Cursive", "Bold", "BoldItalic", "BoldCursive")


def comparison():
    samples = ("flag.width  first refresh diff  0O1l  MW  / \\ |", "a f g i l m w M W / \\ |  ξ")
    page = Image.new("RGB", (1120, len(PROOF) * 206 + 20), "#faf9f5")
    label = ImageFont.load_default(size=17)
    draw = ImageDraw.Draw(page)
    for i, face in enumerate(PROOF):
        y = 12 + i * 206
        r = Renderer(FONTS / DRAWINGS[face])
        drawing = next(f for f in FACES if f.drawing == face)
        label_text = drawing.width + "  /  " + ("Bold " if "Bold" in drawing.style else "")
        label_text += "Cursive" if drawing.companion else "Italic" if "Italic" in drawing.style else "Upright"
        draw.text((30, y), label_text, fill="#006558", font=label)
        put(page, r, samples[1], 68, 30, y+91, color="#192421")
        for j, size in enumerate((12, 14, 16)):
            put(page, r, samples[0], size, 30, y+128+28*j, color="#192421")
            put(page, r, "minimum  ->  !=  Ấ Ǘ ṥ ḯ ǖ  first refresh diff", size, 600, y+128+28*j, True, "#192421")
        draw.line((30,y+197,page.width-30,y+197),fill="#b6bdb5")
    page.save(OUTPUT / "comparison.png")


def alphabet():
    """Align the same characters in all six styles at Normal width."""
    page = Image.new("RGB", (1440, 1600), "#f8f6ef")
    draw = ImageDraw.Draw(page)
    faces = [Renderer(FONTS / DRAWINGS[style]) for style in STYLES]
    put(page, faces[3], "DEW MONO   /   " + VERSION, 28, 62, 60, color="#192421")
    put(page, faces[0], "NORMAL    /    600 UNITS", 22, 1059, 59, color="#192421")
    rows = ("abcdefg hijklmn opqrst uvwxyz", "ABCDEFG HIJKLMN OPQRST UVWXYZ",
            "0123456789  (){}[]  => != // #")
    for index, (name, face) in enumerate(zip(("Regular", "Italic", "Cursive", "Bold", "Bold Italic", "Bold Cursive"), faces)):
        y = 88 + 248 * index
        if index == 3:
            draw.rectangle((0, y, page.width, page.height), fill="#142623")
        else:
            draw.line((64, y, 1376, y), fill="#b6bdb5" if index < 3 else "#57706a", width=2)
        put(page, faces[3], name, 25, 62, y + 67, color="#006558" if index < 3 else "#8ee5c2")
        for line, text in enumerate(rows):
            put(page, face, text, 60, 274, y + 70 + 68 * line, color="#192421" if index < 3 else "#f8f6ef")
    page.save(OUTPUT / "alphabet.png")


def sheet(faces, filename):
    label = ImageFont.load_default(size=13)
    page = Image.new("L", (970, 32 + 138 * len(faces)), 255)
    draw = ImageDraw.Draw(page)
    for index, name in enumerate(faces):
        top = 14 + index * 138
        renderer = Renderer(FONTS / DRAWINGS[name])
        draw.text((14, top), "Dew Mono   " + name, fill=45, font=label)
        for row, size in enumerate((12, 14, 16)):
            y = top + 36 + row * 22
            draw.text((15, y-11), f"{size} px", fill=75, font=label)
            put(page, renderer, TEXT, size, 90, y)
        put(page, renderer, "gjpqy  gjpqy  gjpqy  gjpqy  gjpqy", 16, 90, top+107)
        put(page, renderer, ACCENT_TEXT, 16, 90, top+127)
    page.save(OUTPUT / filename)


def construction():
    page = Image.new("L", (860, 510), 255)
    d = ImageDraw.Draw(page)
    for row, style in enumerate(("Regular", "Italic", "Cursive")):
        r = Renderer(FONTS / DRAWINGS[style])
        y = 16 + 165*row
        d.text((16, y), style, font=ImageFont.load_default(size=17), fill=40)
        put(page, r, "r s observer", 108, 40, y+125)
    page.save(OUTPUT / "cursive.png")


def cursive_study(fonts, faces):
    """Render each sample from its named face at native pixel scale."""
    with TTFont(fonts / DRAWINGS["Cursive"]) as font:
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
        path = fonts / DRAWINGS[name]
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
    renderer = Renderer(fonts / DRAWINGS["Cursive"])
    draw.text((20, 12), f"Dew Mono {version}  /  Normal Cursive  /  TXTR off", fill=35, font=label)
    draw.text((20, 37), "96 px", fill=75, font=label)
    put(page, renderer, "a e i j k l t fy", 96, 22, 126)
    draw.text((20, 160), "40 px", fill=75, font=label)
    put(page, renderer, words, 40, 22, 227)
    put(page, renderer, sample, 40, 22, 281)
    put(page, renderer, "á ấ é ế ḟ ḯ ĵ ḱ ĺ ñ ŕ ś ṥ ṫ ü ǖ", 40, 22, 346)
    page.save(out / "cursive-detail.png")


def terminal_proof():
    faces = [f for f in NERD_FACES if f.drawing in PROOF and (not f.companion or "Italic" in f.style)]
    page = Image.new("RGB", (1420, 40 + 160 * len(faces)), "#faf9f5")
    draw = ImageDraw.Draw(page)
    sample = "→ ⟶  " + " ".join(map(chr, LONG)) + "   \ue725 main   \uf07b src   \uf09b git   \ue0b0"
    for i, face in enumerate(faces):
        y = 28 + i * 160
        renderer = Renderer(NERD_FONTS / face.file)
        draw.text((32, y), f"{face.family}   /   {face.width} {face.style.replace('BoldItalic', 'Bold Italic')}",
                  font=ImageFont.load_default(size=17), fill="#006558")
        for size, offset in ((26, 54), (16, 91), (12, 118)):
            draw.text((32, y+offset-12), f"{size} px", font=ImageFont.load_default(size=13), fill="#006558")
            put(page, renderer, sample, size, 106, y+offset, color="#192421")
        draw.line((32, y+137, page.width-32, y+137), fill="#b6bdb5")
    dest = OUTPUT / "nerd"
    dest.mkdir(parents=True, exist_ok=True)
    page.save(dest / "terminal.png")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("stage", choices=("proof", "all", "cursive", "cursive-trial", "nerd"))
    p.add_argument("--font-dir", type=Path, default=FONTS, help="Font directory for a cursive study")
    args = p.parse_args()
    if args.stage == "nerd":
        terminal_proof()
        raise SystemExit
    if args.stage.startswith("cursive"):
        faces = [suffix(w, s) for w in WIDTHS for s in ("Cursive", "BoldCursive")]
        if args.stage == "cursive-trial":
            faces = ["Cursive", "UltraCondensedCursive", "UltraCondensedBoldCursive"]
        cursive_study(args.font_dir, faces)
        raise SystemExit
    OUTPUT.mkdir(parents=True, exist_ok=True)
    comparison()
    construction()
    if args.stage == "proof":
        sheet(PROOF, "proof-faces.png")
    else:
        alphabet()
        sheet([suffix(w,s) for w in WIDTHS for s in ("Regular","Bold")], "uprights.png")
        sheet([suffix(w,s) for w in WIDTHS for s in ("Italic", "Cursive", "BoldItalic", "BoldCursive")], "italics.png")
