"""Build Dew Mono from the pinned Iosevka generator."""
import argparse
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
PROOF = ("Regular", "Italic", "UltraCondensed", "UltraCondensedItalic")
FONTS = ROOT / "dist" / "ttf"
with (ROOT / "src/build-plan.toml").open("rb") as plan_file:
    VERSION = tomllib.load(plan_file)["buildPlans"]["DewMono"]["namingOverride"]["version"]
EVIDENCE = ROOT / "evidence" / VERSION


def suffix(width, style):
    return (("" if width == "Normal" else width) + ("" if style == "Regular" else style)) or "Regular"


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
    parser.add_argument("--jobs", type=int, default=3)
    args = parser.parse_args()
    faces = {"regular": ("Regular",), "proof": PROOF, "bold-proof": ("UltraCondensedBoldItalic",),
             "cursive-trial": ("Italic", "UltraCondensedItalic", "UltraCondensedBoldItalic"),
             "all": [suffix(w, s) for w in WIDTHS for s in STYLES]}[args.stage]
    CACHE.mkdir(exist_ok=True)
    with (CACHE / "build.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        prepare()
        subprocess.run(["npm", "run", "build", "--", f"--jCmd={args.jobs}",
                        *[f"dew-face::{face}" for face in faces]], cwd=SOURCE, check=True)
        FONTS.mkdir(exist_ok=True, parents=True)
        for face in faces:
            name = f"DewMono-{face}.ttf"
            with tempfile.NamedTemporaryFile(dir=FONTS, delete=False) as tmp:
                with (SOURCE / "dist/DewMono/TTF-Unhinted" / name).open("rb") as font:
                    shutil.copyfileobj(font, tmp)
            os.chmod(tmp.name, 0o644)
            os.replace(tmp.name, FONTS / name)


if __name__ == "__main__":
    main()
