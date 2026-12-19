"""Run both packaged launchers offline with a fresh HOME and local release files."""

import json
import os
from pathlib import Path
import subprocess
import tempfile

DIST = Path(__file__).resolve().parents[1] / "dist"
release = json.loads((DIST / "npm/release.json").read_text())
tag = release["tag"]
with tempfile.TemporaryDirectory() as work:
    root = Path(work)
    env = {"HOME": work, "PATH": work + os.pathsep + os.environ["PATH"], "DIST": str(DIST)}
    fetch = root / "curl"
    fetch.write_text("""#!/bin/sh
set -eu
while [ "$1" != "-o" ]; do shift; done
cp "$DIST/${3##*/}" "$2"
if [ -n "${CORRUPT:-}" ]; then echo bad >> "$2"; fi
""")
    fetch.chmod(0o755)
    shim = root / "mock.cjs"
    shim.write_text("""
global.fetch = async url => {
  const name = new URL(url).pathname.split('/').pop();
  const file = require('node:fs').readFileSync(process.env.DIST + '/' + name);
  return new Response(process.env.CORRUPT ? 'bad' : file);
};
""")
    env["NODE_OPTIONS"] = '--require="' + str(shim) + '"'
    for command in (
        ["sh", DIST / "install"],
        ["npx", "--offline", "--yes", f"--package={DIST}/dewmono-{tag[1:]}.tgz", "dewmono"],
    ):

        def run(*args, corrupt=""):
            return subprocess.run(
                [*command, *args],
                env=dict(env, CORRUPT=corrupt),
                cwd=root,
                capture_output=True,
                text=True,
                timeout=30,
            )

        version = run("--version")
        assert version.returncode == 0 and tag in version.stdout, version
        check = run("theme", "install", "ghostty", "--use", "carbon", "--dry-run")
        assert (
            check.returncode == 0 and "dewmono-carbon" in check.stdout and not (root / ".config").exists()
        ), check
        bad = run("--version", corrupt="1")
        assert bad.returncode != 0 and "checksum mismatch" in bad.stderr, bad
    print("Both launchers verified against the native binary, including checksum failure")
