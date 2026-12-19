"""Publish the verified fonts and CLI atomically, resuming only drafts for this exact commit."""
import json
import os
from pathlib import Path
import subprocess
import tempfile

from build import ROOT, VERSION, sha


def gh(*args):
    return subprocess.check_output(["gh", "release", *args], text=True, stderr=subprocess.PIPE)


def view(tag):
    return json.loads(gh("view", tag, "--json", "tagName,targetCommitish,isDraft,assets"))


def verify(tag, files):
    with tempfile.TemporaryDirectory() as work:
        for path in files:
            gh("download", tag, "--pattern", path.name, "--dir", work)
            if sha(Path(work) / path.name) != sha(path):
                raise ValueError(f"Different bytes for {tag}/{path.name}")


def publish(tag, commit, files):
    # A missing tag can still have an unpublished draft. Never turn a network
    # or authentication error into permission to create another release.
    try:
        release = view(tag)
    except subprocess.CalledProcessError as error:
        if error.stderr.strip() != "release not found":
            raise
        notes = (f"Download {files[0].name} for the original symbol widths or {files[1].name} "
                 "for Nerd Fonts icons and single-cell terminal symbols. Each ZIP includes 40 fonts, "
                 "an offline specimen, installation instructions and checksums. Install either edition "
                 "or both. Choose the Cursive family for handwritten italics. "
                 "The dewmono executables include all six themes. Verify the download against SHA256SUMS.")
        gh("create", tag, "--draft", "--target", commit, "--title", f"Dew Mono {tag}", "--notes", notes)
        release = view(tag)
    if release["tagName"] != tag or release["targetCommitish"] != commit:
        raise ValueError(f"Release {tag} targets another commit")
    assets = {asset["name"]: asset for asset in release["assets"]}
    if assets.keys() - {p.name for p in files}:
        raise ValueError(f"Unexpected assets on {tag}")
    for path in files:
        asset = assets.get(path.name)
        if asset and asset["state"] == "uploaded":
            continue
        if not release["isDraft"]:
            raise ValueError(f"Incomplete published release {tag}")
        if asset and (asset["state"] != "starter" or asset["size"] != 0):
            raise ValueError(f"Unexpected asset state for {path.name}")
        # A failed GitHub upload can leave an empty starter in a draft.
        gh("upload", tag, str(path), *(["--clobber"] if asset else []))
    verify(tag, files)
    if release["isDraft"]:
        gh("edit", tag, "--draft=false", "--latest")
        if view(tag)["isDraft"]:
            raise ValueError(f"Release {tag} is still a draft")
        verify(tag, files)


if __name__ == "__main__":
    tag, commit = os.environ["DEW_RELEASE_TAG"], os.environ["GITHUB_SHA"]
    files = [ROOT / "dist" / f"{prefix}-{VERSION}.zip" for prefix in ("DewMono", "DewMonoNerd")]
    cli = ROOT.parent / "dist"
    files.extend(cli / f"dewmono-{os_name}-{arch}" for os_name in ("darwin", "linux")
                 for arch in ("amd64", "arm64"))
    files.extend([cli / "SHA256SUMS", cli / "install", cli / f"dewmono-{tag.removeprefix('v')}.tgz"])
    if not all(path.is_file() for path in files):
        raise SystemExit("Build all release assets with make cli-release before publishing")
    try:
        publish(tag, commit, files)
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.stderr) from error
    with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a") as summary:
        print(f"## {tag} at {commit}\n\nAll release assets passed validation and download verification.\n", file=summary)
        for path in files:
            print(f"- {path.name} SHA-256 {sha(path)}", file=summary)
