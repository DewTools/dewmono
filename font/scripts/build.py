"""Build Dew Mono from the pinned Iosevka generator."""
import argparse
from dataclasses import dataclass
import fcntl
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import tomllib
import urllib.request


ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".build"
COMMIT = "8eb49cd124eb96e3817dd660f720c8d2885d2864"
SOURCE = CACHE / f"Iosevka-{COMMIT}"
ARCHIVE_HASH = "a5a9fbdf60242a70e94b97333379d9b24048b63012cb987faa3a2a13b696e1b3"
IOSKELEY_HASH = "ab5a4b7d92b6f32479c1e82de987a2bec5ed7fa48b56e9b6de2123f7858041fc"
WIDTHS = {"Normal": 600, "SemiCondensed": 562, "Condensed": 525, "ExtraCondensed": 488, "UltraCondensed": 450}
STYLES = ("Regular", "Italic", "Bold", "BoldItalic")
FAMILIES = ("Dew Mono", "Dew Mono Cursive")
NERD_FAMILIES = tuple(f"{name} Nerd" for name in FAMILIES)
PROOF = ("Regular", "Italic", "Cursive", "UltraCondensedBold", "UltraCondensedBoldItalic", "UltraCondensedBoldCursive")
FONTS = ROOT / "dist" / "ttf"
NERD_FONTS = ROOT / "dist" / "nerd" / "ttf"
with (ROOT / "src/build-plan.toml").open("rb") as plan_file:
    VERSION = tomllib.load(plan_file)["buildPlans"]["DewMono"]["namingOverride"]["version"]
EVIDENCE = ROOT / "evidence" / VERSION


def suffix(width, style):
    return (("" if width == "Normal" else width) + ("" if style == "Regular" else style)) or "Regular"


@dataclass(frozen=True)
class Face:
    family: str
    width: str
    style: str

    @property
    def companion(self):
        return self.family in (FAMILIES[1], NERD_FAMILIES[1])

    @property
    def legacy_family(self):
        if self.width == "Normal":
            return self.family
        # Windows GDI has 31 usable characters in the legacy family field.
        width = self.width
        if len(self.family + " " + width) > 31:
            width = width.replace("Condensed", "Cond")
        return f"{self.family} {width}"

    @property
    def nerd(self):
        return Face(self.family + " Nerd", self.width, self.style)

    @property
    def drawing(self):
        # Both packages use identical uprights. Only the slanted drawings differ.
        style = self.style.replace("Italic", "Cursive") if self.companion else self.style
        return suffix(self.width, style)

    @property
    def key(self):
        return self.family.replace(" ", "") + "-" + suffix(self.width, self.style)

    @property
    def file(self):
        return Path(self.family.replace(" ", "")) / (self.key + ".ttf")


FACES = tuple(Face(family, w, s) for family in FAMILIES for w in WIDTHS for s in STYLES)
NERD_FACES = tuple(face.nerd for face in FACES)


def drawings_for_width(width=None):
    """Generate each shared upright once, for one width or the full collection."""
    return tuple(dict.fromkeys(face.drawing for face in FACES if width is None or face.width == width))


def write_face(face):
    # The release workflow reads VERSION before installing the build dependencies.
    from fontTools.ttLib import TTFont

    source = SOURCE / "dist/DewMono/TTF-Unhinted" / f"DewMono-{face.drawing}.ttf"
    path = FONTS / face.file
    path.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        if face.companion:
            # Rename every platform's family, ID, full, PostScript and WWS names.
            # Keep the standard subfamily names so editor style linking works.
            with TTFont(source, recalcTimestamp=False) as font:
                for record in font["name"].names:
                    if record.nameID in (1, 3, 4, 6, 16, 21):
                        old, new = ("Dew-Mono", "Dew-Mono-Cursive") if record.nameID == 6 else FAMILIES
                        record.string = record.toUnicode().replace(old, new, 1).encode(record.getEncoding())
                font.save(tmp)
        else:
            with source.open("rb") as font:
                shutil.copyfileobj(font, tmp)
    os.chmod(tmp.name, 0o644)
    os.replace(tmp.name, path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def update(path, data):
    if not path.exists() or path.read_bytes() != data:
        path.write_bytes(data)


def prepare():
    archive = CACHE / "iosevka.tar.gz"
    if not archive.exists():
        url = f"https://codeload.github.com/be5invis/Iosevka/tar.gz/{COMMIT}"
        with tempfile.NamedTemporaryFile(dir=CACHE) as download:
            with urllib.request.urlopen(url) as response:
                shutil.copyfileobj(response, download)
            download.flush()
            if sha(Path(download.name)) != ARCHIVE_HASH:
                raise ValueError("Invalid Iosevka download")
            shutil.copyfile(download.name, archive)
    if sha(archive) != ARCHIVE_HASH:
        raise ValueError(f"Incorrect source archive: {archive}")
    upstream = ROOT / "vendor/ioskeley/private-build-plans.toml"
    if sha(upstream) != IOSKELEY_HASH:
        raise ValueError("The pinned Ioskeley build plan has changed")
    patch = ROOT / "src/iosevka.patch"
    marker = SOURCE / ".dew-patch"
    with tarfile.open(archive, "r:gz") as tar:
        if not (SOURCE / "verdafile.mjs").is_file():
            with tempfile.TemporaryDirectory(dir=CACHE) as staging:
                tar.extractall(staging, filter="data")
                Path(staging, SOURCE.name).rename(SOURCE)
        if not marker.exists() or marker.read_text() != sha(patch):
            for line in patch.read_text().splitlines():
                if line.startswith("--- a/"):
                    path = line[6:]
                    (SOURCE / path).write_bytes(tar.extractfile(f"{SOURCE.name}/{path}").read())
            subprocess.run(["patch", "-p1", "-i", str(patch)], cwd=SOURCE, check=True)
            marker.write_text(sha(patch))
    for file in ("compact-accents.mjs", "cursive.mjs", "math-cursive.mjs", "final-sigma.mjs", "cell-edges.mjs", "accents.json"):
        update(SOURCE / "packages/font-glyphs" / file, (ROOT / "src" / file).read_bytes())
    base = upstream.read_text()
    # Keep upstream metric expressions verbatim, allowing local overrides.
    metrics = base.split("[buildPlans.IoskeleyMono.metricOverride]", 1)[1].split("# ===", 1)[0]
    plan = (ROOT / "src/build-plan.toml").read_text()
    overrides = tomllib.loads(plan)["buildPlans"]["DewMono"]["metricOverride"]
    inherited = "\n".join(line for line in metrics.splitlines()
                          if line.partition("=")[0].strip() not in overrides)
    header = "[buildPlans.DewMono.metricOverride]"
    plan = plan.replace(header, header + "\n" + inherited.strip())
    update(SOURCE / "private-build-plans.toml", (base + "\n" + plan).encode())
    # Verda can reuse per-face plan metadata from before a partial build.
    # Start a new build journal when the plan or local generator inputs change.
    inputs = [SOURCE / "private-build-plans.toml", *sorted((ROOT / "src").glob("*.mjs")),
              ROOT / "src/accents.json", patch]
    signature = hashlib.sha256("".join(sha(path) for path in inputs).encode()).hexdigest()
    stamp = SOURCE / ".dew-journal-inputs"
    if not stamp.exists() or stamp.read_text() != signature:
        (SOURCE / ".build/.verda-build-journal").unlink(missing_ok=True)
        stamp.write_text(signature)
    if not (SOURCE / "node_modules/.bin/verda").is_file():
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=SOURCE, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=("regular", "proof", "bold-proof", "cursive-trial", "all"))
    parser.add_argument("--width", choices=WIDTHS, help="Build just this width of both families with 'all'")
    parser.add_argument("--jobs", type=int, default=3)
    args = parser.parse_args()
    if args.width and args.stage != "all":
        parser.error("--width requires the 'all' stage")
    drawings = {
        "regular": ("Regular",),
        "proof": PROOF,
        "bold-proof": ("UltraCondensedBoldItalic",),
        "cursive-trial": ("Cursive", "UltraCondensedCursive", "UltraCondensedBoldCursive"),
        "all": drawings_for_width(args.width),
    }[args.stage]
    CACHE.mkdir(exist_ok=True)
    with (CACHE / "build.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        prepare()
        subprocess.run(["npm", "run", "build", "--", f"--jCmd={args.jobs}",
                        *[f"dew-face::{face}" for face in drawings]], cwd=SOURCE, check=True)
        for face in FACES:
            if face.drawing in drawings:
                write_face(face)


if __name__ == "__main__":
    main()
