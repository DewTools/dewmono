"""Cross-compile the installer and pin each download in both launchers."""

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tomllib

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"
SOURCE = ROOT / "packaging"
version = tomllib.loads((ROOT / "font/src/build-plan.toml").read_text())["buildPlans"]["DewMono"][
    "namingOverride"
]["version"]
tag = os.environ.get("DEW_RELEASE_TAG", "v" + version)
if not re.fullmatch("v" + re.escape(version) + r"(-build\.\d+)?", tag):
    raise ValueError(f"Unexpected release tag {tag}")

npm = OUT / "npm"
npm.mkdir(parents=True, exist_ok=True)
hashes = {}
for system in ("darwin", "linux"):
    for arch in ("amd64", "arm64"):
        binary = OUT / f"dewmono-{system}-{arch}"
        subprocess.run(
            [
                "go",
                "build",
                "-trimpath",
                "-buildvcs=false",
                "-ldflags",
                f"-s -w -X main.version={tag}",
                "-o",
                binary,
                "./cmd/dewmono",
            ],
            cwd=ROOT,
            env={**os.environ, "GOOS": system, "GOARCH": arch, "CGO_ENABLED": "0"},
            check=True,
        )
        hashes[binary.name] = hashlib.sha256(binary.read_bytes()).hexdigest()
        print(binary.name, hashes[binary.name], flush=True)

installer = (SOURCE / "install.sh").read_text().replace("@TAG@", tag)
cases = "\n    ".join(f"{name}) expected={digest} ;;" for name, digest in hashes.items())
(OUT / "install").write_text(installer.replace("@HASHES@", cases))
shutil.copyfile(SOURCE / "npm/dewmono.cjs", npm / "dewmono.cjs")
(npm / "release.json").write_text(json.dumps(dict(tag=tag, hashes=hashes)))
(npm / "package.json").write_text(
    json.dumps(
        dict(
            name="dewmono",
            version=tag[1:],
            description="Dew Mono fonts and themes",
            repository="github:DewTools/dewmono",
            bin={"dewmono": "dewmono.cjs"},
            files=["dewmono.cjs", "release.json"],
            engines={"node": ">=18"},
        ),
        indent=2,
    )
)
subprocess.run(["npm", "pack", "--ignore-scripts", "--pack-destination", str(OUT)], cwd=npm, check=True)
for name in ("install", f"dewmono-{tag[1:]}.tgz"):
    hashes[name] = hashlib.sha256((OUT / name).read_bytes()).hexdigest()
(OUT / "SHA256SUMS").write_text("".join(f"{digest}  {name}\n" for name, digest in hashes.items()))
