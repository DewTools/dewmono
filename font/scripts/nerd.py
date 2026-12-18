"""Generate single-cell Nerd editions without round-tripping native glyphs through FontForge."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import hashlib
from pathlib import Path
import shutil
import subprocess
import tempfile
import urllib.request
from zipfile import ZipFile

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import flagOverlapSimple

from build import CACHE, FACES, FONTS, NERD_FONTS, WIDTHS, sha
from terminal import terminal_spacing

PATCHER = "3.5.1"
ARCHIVE_HASH = "42bcb32145499a35732274c7fc48deb434ad0d2e0e118f98527c1479c6fa251a"
# Sorted UTF-8 characters added by --complete --careful against Dew Mono's repertoire.
ICON_HASH = "7812ef9b1b997eb35ed384ee4c2eb7b52fbc88636e40ef4356932d5d8674b2e4"


def check_icons(points):
    if hashlib.sha256("".join(map(chr, sorted(points))).encode()).hexdigest() != ICON_HASH:
        raise ValueError(f"Unexpected Nerd Fonts repertoire ({len(points)} additions)")


def prepare(work):
    if not shutil.which("fontforge"):
        raise RuntimeError("Install the FontForge CLI with Python support to build the Nerd edition")
    CACHE.mkdir(exist_ok=True)
    archive = CACHE / f"FontPatcher-{PATCHER}.zip"
    if not archive.exists():
        url = f"https://github.com/ryanoasis/nerd-fonts/releases/download/v{PATCHER}/FontPatcher.zip"
        with urllib.request.urlopen(url, timeout=90) as response, tempfile.NamedTemporaryFile(dir=CACHE) as tmp:
            shutil.copyfileobj(response, tmp)
            tmp.flush()
            if sha(Path(tmp.name)) != ARCHIVE_HASH:
                raise ValueError("Invalid Nerd Fonts patcher download")
            shutil.copyfile(tmp.name, archive)
    if sha(archive) != ARCHIVE_HASH:
        raise ValueError(f"Incorrect patcher archive: {archive}")
    with ZipFile(archive) as z:
        z.extractall(work)


def rename(font, face):
    for record in font["name"].names:
        value = record.toUnicode()
        if record.nameID == 1:
            value = face.nerd.legacy_family
        elif record.nameID in (3, 4, 16, 21):
            value = value.replace(face.family, face.nerd.family, 1)
        elif record.nameID == 6:
            value = value.replace(face.family.replace(" ", "-"), face.nerd.family.replace(" ", "-"), 1)
        elif record.nameID == 10:
            value = f"{face.nerd.family}. Based on Ioskeley Mono and Iosevka. Nerd Fonts {PATCHER}."
        else:
            continue
        record.string = value.encode(record.getEncoding())


def donor(work, face):
    # All eight faces of a width share a grid. Use the upright regular as
    # the patcher input so icons do not skew or move as text changes style.
    folder = work / face.width
    folder.mkdir()
    source = folder / face.file.name
    with TTFont(FONTS / face.file, recalcTimestamp=False) as font:
        terminal_spacing(font)
        font.save(source)
    result = subprocess.run([
        "fontforge", "-script", str(work / "font-patcher"), "--mono", "--complete", "--careful",
        "--quiet", "--outputdir", str(folder / "output"), str(source),
    ], cwd=work, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    files = list((folder / "output").glob("*.ttf"))
    if result.returncode or len(files) != 1:
        raise RuntimeError(f"Failed patching {face.key}:\n{result.stdout.decode(errors='replace')[-3000:]}")
    return files[0]


def add_icons(font, patched, cell):
    source = patched.getBestCmap()
    additions = sorted(source.keys() - font.getBestCmap().keys())
    check_icons(additions)
    names = {cp: f"nf{cp:05X}" for cp in additions}
    glyf = font["glyf"]
    metrics = font["hmtx"].metrics
    for cp, name in names.items():
        glyph = patched["glyf"][source[cp]]
        advance, lsb = patched["hmtx"][source[cp]]
        # The pinned patcher emits simple outlines. Never silently import
        # component indices or instructions tied to a different font.
        if glyph.isComposite() or advance != cell or name in glyf.glyphs:
            raise ValueError(f"Unexpected patcher glyph U+{cp:04X} at width {cell}")
        glyph.removeHinting()
        glyf.glyphs[name] = glyph
        metrics[name] = advance, lsb
    font.setGlyphOrder(font.getGlyphOrder() + list(names.values()))
    # Iosevka can encode OVERLAP_SIMPLE on a repeated first flag. Expanding
    # that run and writing it as separate flags trips Chromium's sanitizer.
    # Only the first point may carry this outline-wide flag.
    for glyph in glyf.values():
        if glyph.numberOfContours > 0 and glyph.flags[0] & flagOverlapSimple:
            for i in range(1, len(glyph.flags)):
                if not glyph.flags[i] & flagOverlapSimple:
                    break
                glyph.flags[i] &= ~flagOverlapSimple
    bmp = {cp: name for cp, name in names.items() if cp <= 0xFFFF}
    for table in font["cmap"].tables:
        if table.isUnicode() and table.format in (4, 12):
            table.cmap.update(bmp if table.format == 4 else names)


def convert_width(width, path):
    with TTFont(path) as patched:
        for face in FACES:
            if face.width != width:
                continue
            target = NERD_FONTS / face.nerd.file
            target.parent.mkdir(parents=True, exist_ok=True)
            with TTFont(FONTS / face.file, recalcTimestamp=False) as font:
                terminal_spacing(font)
                rename(font, face)
                add_icons(font, patched, WIDTHS[width])
                with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as tmp:
                    font.save(tmp)
                tmp_path = Path(tmp.name)
                tmp_path.chmod(0o644)
                tmp_path.replace(target)
                print(f"{face.nerd.key}: converted", flush=True)


def build_width(work, width):
    face = next(f for f in FACES if f.width == width and not f.companion and f.style == "Regular")
    convert_width(width, donor(work, face))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs", type=int, default=3)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        prepare(work)
        with ProcessPoolExecutor(max_workers=min(len(WIDTHS), args.jobs)) as pool:
            jobs = [pool.submit(build_width, work, width) for width in WIDTHS]
            for job in jobs:
                job.result()
