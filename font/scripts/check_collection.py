"""Resolve all twenty styles in one isolated Fontconfig collection."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import xml.etree.ElementTree as ET

import uharfbuzz as hb

from build import EVIDENCE, FONTS, STYLES, WIDTHS, suffix
from validate import Renderer, need

FC_WIDTHS = dict(zip(WIDTHS, (100, 87, 75, 63, 50), strict=True))
SAMPLE = "Cage 0O1l"


def check(directory):
    config = ET.Element("fontconfig")
    ET.SubElement(config, "dir").text = str(FONTS)
    ET.SubElement(config, "cachedir").text = str(directory / "cache")
    path = directory / "fonts.conf"
    ET.ElementTree(config).write(path, encoding="utf-8", xml_declaration=True)
    env = {**os.environ, "FONTCONFIG_FILE": str(path), "FONTCONFIG_PATH": str(directory)}

    def fc(*args):
        return subprocess.check_output(args, env=env, stderr=subprocess.STDOUT, text=True).strip()

    expected = {FONTS / f"DewMono-{suffix(w, s)}.ttf" for w in WIDTHS for s in STYLES}
    listed = set(map(Path, fc("fc-list", "--format", "%{file}\\n").splitlines()))
    need(listed == expected, "Fontconfig did not load exactly the 20 release faces")
    report = {"fontconfig": fc("fc-match", "--version"), "harfbuzz": hb.version_string(), "sample": SAMPLE, "widths": {}}
    for width, cell in WIDTHS.items():
        renderers = []
        record = {"styles": {}}
        for style in STYLES:
            query = (f"Dew Mono:width={FC_WIDTHS[width]}:weight={200 if 'Bold' in style else 80}"
                     f":slant={100 if 'Italic' in style else 0}")
            answer, ps = fc("fc-match", "--format", "%{file}|%{postscriptname}", query).split("|")
            file = Path(answer)
            need(file == FONTS / f"DewMono-{suffix(width, style)}.ttf", f"Wrong font for {query}: {file}")
            record["styles"][style] = {"request": query, "file": file.name, "postscript": ps}
            renderers.append(Renderer(file))

        # Rotate four styles through the same four runs, covering every boundary.
        for start in range(4):
            offsets = []
            x = 0
            for index, part in enumerate(("Ca", "ge ", "0O", "1l")):
                for _, _, advance, _, _ in renderers[(start + index) % 4].shape(part, True):
                    offsets.append(x)
                    x += advance
            need(offsets == list(range(0, len(SAMPLE) * cell, cell)) and x == len(SAMPLE) * cell,
                 f"Mixed-style line moved in {width}")
        record.update(cell_origins=offsets, end=x)
        report["widths"][width] = record
    return report


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temporary:
        result = check(Path(temporary))
    EVIDENCE.mkdir(exist_ok=True, parents=True)
    (EVIDENCE / "collection.json").write_text(json.dumps(result, indent=2) + "\n")
    print("All 20 requests resolved to their expected files. Each mixed-style line occupied nine cells.")
