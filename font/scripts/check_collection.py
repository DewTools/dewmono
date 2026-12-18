"""Resolve standard and Nerd families separately and together in isolated Fontconfig collections."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import xml.etree.ElementTree as ET

import uharfbuzz as hb

from build import EVIDENCE, FACES, FAMILIES, FONTS, NERD_FACES, NERD_FAMILIES, NERD_FONTS, WIDTHS
from validate import Renderer, need

FC_WIDTHS = dict(zip(WIDTHS, (100, 87, 75, 63, 50), strict=True))
SAMPLE = "Cage 0O1l"


def file_for(face):
    return (NERD_FONTS if face in NERD_FACES else FONTS) / face.file


def check(directory, families):
    directory.mkdir()
    faces = [f for f in FACES + NERD_FACES if f.family in families]
    config = ET.Element("fontconfig")
    for folder in sorted({file_for(f).parent for f in faces}):
        ET.SubElement(config, "dir").text = str(folder)
    ET.SubElement(config, "cachedir").text = str(directory / "cache")
    path = directory / "fonts.conf"
    ET.ElementTree(config).write(path, encoding="utf-8", xml_declaration=True)
    env = {**os.environ, "FONTCONFIG_FILE": str(path), "FONTCONFIG_PATH": str(directory)}

    def fc(*args):
        return subprocess.check_output(args, env=env, stderr=subprocess.STDOUT, text=True).strip()

    expected = {file_for(f) for f in faces}
    listed = set(map(Path, fc("fc-list", "--format", "%{file}\\n").splitlines()))
    need(listed == expected, f"Wrong Fontconfig inventory for {families}")
    report = {"fontconfig": fc("fc-match", "--version"), "harfbuzz": hb.version_string(), "sample": SAMPLE, "widths": {}}
    for width, cell in WIDTHS.items():
        renderers = []
        record = {"styles": {}}
        for face in faces:
            if face.width != width:
                continue
            style = face.style
            query = (f"{face.family}:width={FC_WIDTHS[width]}:weight={200 if 'Bold' in style else 80}"
                     f":slant={100 if 'Italic' in style else 0}")
            answer, ps, spacing = fc("fc-match", "--format", "%{file}|%{postscriptname}|%{spacing}", query).split("|")
            if face in NERD_FACES:
                need(spacing == "100", f"Not monospaced: {face.key} ({spacing})")
            file = Path(answer)
            need(file == file_for(face), f"Wrong font for {query}: {file}")
            record["styles"][face.key] = {"request": query, "file": file.name, "postscript": ps}
            renderers.append(Renderer(file))

        # Rotate through both families, including changes within a line.
        for start in range(len(renderers)):
            offsets = []
            x = 0
            for index, part in enumerate(("Ca", "ge ", "0O", "1l")):
                for _, _, advance, _, _ in renderers[(start + index) % len(renderers)].shape(part, True):
                    offsets.append(x)
                    x += advance
            need(offsets == list(range(0, len(SAMPLE) * cell, cell)) and x == len(SAMPLE) * cell,
                 f"Mixed-style line moved in {width}")
        record.update(cell_origins=offsets, end=x)
        report["widths"][width] = record
    return report


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temporary:
        all_families = FAMILIES + NERD_FAMILIES
        groups = {family: [family] for family in all_families}
        groups.update(standard=FAMILIES, nerd=NERD_FAMILIES, together=all_families)
        result = {key: check(Path(temporary) / key, names) for key, names in groups.items()}
    EVIDENCE.mkdir(exist_ok=True, parents=True)
    (EVIDENCE / "collection.json").write_text(json.dumps(result, indent=2) + "\n")
    print("All 80 faces resolved separately and together. Each mixed-style line occupied nine cells.")
