"""Package the validated fonts and verify a clean extraction before publishing the local ZIP."""
import json
from pathlib import Path
import shutil
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from build import EVIDENCE, FACES, FONTS, ROOT, VERSION, sha
from validate import need

RELEASE = f"DewMono-{VERSION}"


def package():
    report = EVIDENCE / "faces.json"
    faces = json.loads(report.read_text())["faces"]
    expected = {face.key for face in FACES}
    need(set(faces) == expected, "The validation report must cover all 40 faces")
    contents = {"INSTALL.md": ROOT.parent / "INSTALL.md", "faces.json": report,
                "specimen.html": ROOT / "src/specimen.html"}
    for path in (ROOT.parent / "licenses").iterdir():
        if path.is_file():
            contents["licenses/" + path.name] = path
    for face in FACES:
        result = faces[face.key]
        need(result["version"] == VERSION, f"Incorrect release version: {face}")
        filename = face.file.as_posix()
        need(result["file"] == filename, f"Incorrect file for {face.key}")
        path = FONTS / filename
        need(sha(path) == result["sha256"], f"Font has changed since validation: {filename}")
        contents["ttf/" + filename] = path
    hashes = {name: sha(path) for name, path in sorted(contents.items())}
    manifest = "".join(f"{digest}  {name}\n" for name, digest in hashes.items()).encode()
    output = ROOT / "dist" / (RELEASE + ".zip")
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        work = Path(temp)
        archive = work / output.name
        with ZipFile(archive, "w") as z:
            for name in sorted([*contents, "SHA256SUMS"]):
                entry = ZipInfo(f"{RELEASE}/{name}")
                entry.compress_type = ZIP_DEFLATED
                entry.external_attr = 0o100644 << 16
                z.writestr(entry, manifest if name == "SHA256SUMS" else contents[name].read_bytes())
        with ZipFile(archive) as z:
            expected_entries = {f"{RELEASE}/{name}" for name in [*contents, "SHA256SUMS"]}
            need(len(z.namelist()) == len(expected_entries) and set(z.namelist()) == expected_entries, "Invalid archive entries")
            z.extractall(work / "unpacked")
        base = work / "unpacked" / RELEASE
        manifest_rows = (base / "SHA256SUMS").read_text().splitlines()
        extracted = {name: digest for digest, name in (row.split("  ", 1) for row in manifest_rows)}
        need(extracted == hashes, "Extracted manifest mismatch")
        for name, digest in extracted.items():
            need(sha(base / name) == digest, f"Extraction hash mismatch: {name}")
        for face, record in json.loads((base / "faces.json").read_text())["faces"].items():
            need(extracted["ttf/" + record["file"]] == record["sha256"], f"Untested release face: {face}")
        archive.replace(output)
        shutil.copyfile(contents["specimen.html"], output.parent / "specimen.html")
    print(f"{sha(output)}  {output.name} ({output.stat().st_size} bytes)")


if __name__ == "__main__":
    package()
