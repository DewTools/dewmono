"""Exercise the release state transitions without contacting GitHub."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from release import publish


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.files = [Path(temp.name) / name for name in ("standard.zip", "nerd.zip")]
        for f in self.files:
            f.write_bytes(f.name.encode())
        self.draft = None
        self.commit = "commit"
        self.assets = {}
        self.events = []
        self.failure = None
        mock = patch("release.gh", side_effect=self.run_gh)
        mock.start()
        self.addCleanup(mock.stop)

    def run_gh(self, command, tag, *args):
        self.assertEqual(tag, "v1.2.0")
        self.events.append(command)
        if command == "view":
            if self.draft is None:
                raise subprocess.CalledProcessError(1, "gh", stderr="release not found\n")
            assets = [{"name": name, "size": len(data), "state": "uploaded" if data else "starter"}
                      for name, data in self.assets.items()]
            return json.dumps(dict(isDraft=self.draft, targetCommitish=self.commit, tagName=tag, assets=assets))
        if command == "create":
            self.assertIsNone(self.draft)
            self.assertIn("--draft", args)
            self.draft = True
        elif command == "upload":
            self.assertTrue(self.draft)
            path = Path(args[0])
            self.assertEqual("--clobber" in args, self.assets.get(path.name) == b"")
            if self.failure == path.name:
                self.assets[path.name] = b""
                raise subprocess.CalledProcessError(1, "upload")
            self.assets[path.name] = path.read_bytes()
        elif command == "download":
            name = args[args.index("--pattern") + 1]
            (Path(args[args.index("--dir") + 1]) / name).write_bytes(self.assets[name])
        elif command == "edit":
            self.assertIn("--draft=false", args)
            self.assertEqual(self.events[-3:-1], ["download", "download"])
            self.draft = False
        else:
            self.fail(f"Unexpected operation {command}")

    def publish(self):
        publish("v1.2.0", "commit", self.files)

    def test_verify_cli_and_fonts_before_and_after_publication(self):
        names = ["install", "SHA256SUMS", "dewmono-1.2.0.tgz"]
        names.extend(f"dewmono-{os_name}-{arch}" for os_name in ("darwin", "linux")
                     for arch in ("amd64", "arm64"))
        for name in names:
            path = self.files[0].parent / name
            path.write_bytes(name.encode())
            self.files.append(path)
        self.publish()
        self.assertEqual(set(self.assets), {p.name for p in self.files})
        self.assertEqual(self.events.count("download"), 2 * len(self.files))
        self.assets["install"] = b"wrong"
        with self.assertRaisesRegex(ValueError, "Different bytes"):
            self.publish()

    def test_interrupted_upload_resumes_and_published_retry_only_reads(self):
        self.failure = "nerd.zip"
        with self.assertRaises(subprocess.CalledProcessError):
            self.publish()
        self.assertTrue(self.draft)
        self.assertNotIn("edit", self.events)
        self.failure = None
        self.events.clear()
        self.publish()
        self.assertEqual(self.events.count("upload"), 1)
        self.assertFalse(self.draft)
        self.assertEqual(self.events.count("download"), 4)
        self.events.clear()
        self.publish()
        self.assertEqual(self.events, ["view", "download", "download"])

    def test_incomplete_published_release(self):
        self.draft = False
        with self.assertRaisesRegex(ValueError, "Incomplete published"):
            self.publish()
        self.assertEqual(self.events, ["view"])

    def test_different_bytes_are_not_published_or_overwritten(self):
        self.draft = True
        self.assets = {"standard.zip": b"wrong", "nerd.zip": b"nerd.zip"}
        with self.assertRaisesRegex(ValueError, "Different bytes"):
            self.publish()
        self.assertEqual(self.events, ["view", "download"])

    def test_wrong_commit(self):
        self.draft = True
        self.commit = "different"
        with self.assertRaisesRegex(ValueError, "another commit"):
            self.publish()
        self.assertEqual(self.events, ["view"])

    def test_failed_lookup_does_not_create(self):
        with patch("release.gh", side_effect=subprocess.CalledProcessError(1, "gh", stderr="timeout")) as gh:
            with self.assertRaises(subprocess.CalledProcessError):
                self.publish()
            self.assertEqual(gh.call_count, 1)
