"""Package the validated fonts and verify a clean extraction before publishing the local ZIP."""
import json
from pathlib import Path
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from build import EVIDENCE, FACES, FONTS, NERD_FACES, NERD_FONTS, ROOT, VERSION, sha
from nerd import PATCHER, check_icons
from validate import need

def package(nerd=False):
    collection, root = (NERD_FACES, NERD_FONTS) if nerd else (FACES, FONTS)
    release = f"DewMono{'Nerd' if nerd else ''}-{VERSION}"
    report = (EVIDENCE / "nerd" if nerd else EVIDENCE) / "faces.json"
    data = json.loads(report.read_text())
    faces = data["faces"]
    expected = {face.key for face in collection}
    need(set(faces) == expected, "The validation report must cover all 40 faces")
    specimen = (ROOT / "src/specimen.html").read_text()
    licenses = ROOT.parent / "licenses"
    contents = {"INSTALL.md": ROOT.parent / "INSTALL.md", "faces.json": report}
    for path in licenses.iterdir():
        if path.is_file():
            contents["licenses/" + path.name] = path
    if nerd:
        need(data["nerd_fonts"] == PATCHER, "Stale icon version")
        check_icons(int(cp[2:], 16) for cp in data["added_codepoints"])
        specimen = specimen.replace('data-edition="standard"', 'data-edition="nerd"')
        notices = licenses / "nerd"
        for path in notices.iterdir():
            if path.is_file():
                contents["licenses/nerd/" + path.name] = path
        need("licenses/nerd/README.md" in contents, "Missing icon notices")
    contents["specimen.html"] = root.parent / "specimen.html"
    contents["specimen.html"].write_text(specimen)
    for source, face in zip(FACES, collection, strict=True):
        result = faces[face.key]
        if nerd:
            need(result["source_sha256"] == sha(FONTS / source.file), f"Stale Nerd face: {face.key}")
        need(result["family"] == face.family, f"Incorrect family for {face.key}")
        need(result["version"] == VERSION, f"Incorrect release version: {face}")
        filename = face.file.as_posix()
        need(result["file"] == filename, f"Incorrect file for {face.key}")
        path = root / filename
        need(sha(path) == result["sha256"], f"Font has changed since validation: {filename}")
        contents["ttf/" + filename] = path
    hashes = {name: sha(path) for name, path in sorted(contents.items())}
    manifest = "".join(f"{digest}  {name}\n" for name, digest in hashes.items()).encode()
    output = ROOT / "dist" / (release + ".zip")
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        work = Path(temp)
        archive = work / output.name
        with ZipFile(archive, "w") as z:
            for name in sorted([*contents, "SHA256SUMS"]):
                entry = ZipInfo(f"{release}/{name}")
                entry.compress_type = ZIP_DEFLATED
                entry.external_attr = 0o100644 << 16
                z.writestr(entry, manifest if name == "SHA256SUMS" else contents[name].read_bytes())
        with ZipFile(archive) as z:
            expected_entries = {f"{release}/{name}" for name in [*contents, "SHA256SUMS"]}
            need(len(z.namelist()) == len(expected_entries) and set(z.namelist()) == expected_entries, "Invalid archive entries")
            z.extractall(work / "unpacked")
        base = work / "unpacked" / release
        manifest_rows = (base / "SHA256SUMS").read_text().splitlines()
        extracted = {name: digest for digest, name in (row.split("  ", 1) for row in manifest_rows)}
        need(extracted == hashes, "Extracted manifest mismatch")
        for name, digest in extracted.items():
            need(sha(base / name) == digest, f"Extraction hash mismatch: {name}")
        for face, record in json.loads((base / "faces.json").read_text())["faces"].items():
            need(extracted["ttf/" + record["file"]] == record["sha256"], f"Untested release face: {face}")
        archive.replace(output)
    print(f"{sha(output)}  {output.name} ({output.stat().st_size} bytes)")


if __name__ == "__main__":
    package()
    package(nerd=True)
