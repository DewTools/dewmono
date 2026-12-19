"""Cross-format checks keep the website, archive and editor extension in sync."""

import hashlib
import io
import json
import plistlib
import re
import tomllib
import unittest
from zipfile import ZipFile

from generate import CATALOG, DATA, PALETTES, generate


class ThemeTest(unittest.TestCase):
    def test_reference_colors(self):
        keys = "canvas panel active selection ink note keyword fn type str num cursor add del warn".split()
        colors = [
            value
            for palette in CATALOG["palettes"]
            for value in [*(palette[key] for key in keys), *palette["ansi"]]
        ]
        self.assertEqual(len(colors), 186)
        # Digest of the six approved preview palettes in display order.
        self.assertEqual(
            hashlib.sha256("".join(colors).encode()).hexdigest(),
            "257f9c7972bcc0e33d7ae479c93196c44a4e88ea33523fe8c2bf441dc69dbfb6",
        )

    def test_bundle(self):
        expected = generate()
        with ZipFile(DATA / "themes.zip") as archive:
            for path, data in expected.items():
                self.assertEqual(archive.read(path), data.encode() if isinstance(data, str) else data)
            self.assertEqual(sum(name.endswith(".ttf") for name in archive.namelist()), 8)
            self.assertIn("licenses/nerd/README.md", archive.namelist())

    def test_formats(self):
        files = generate()
        with ZipFile(io.BytesIO(files["vscode/dewmono.vsix"])) as extension:
            manifest = json.loads(extension.read("extension/package.json"))
            themes = manifest["contributes"]["themes"]
            self.assertEqual(len(themes), 6)
            for entry, p in zip(themes, PALETTES, strict=True):

                def file(fmt):
                    return files[f"{fmt}/{p.key}"]

                vs = json.loads(extension.read("extension/" + entry["path"].removeprefix("./")))
                self.assertEqual(vs["colors"]["editor.background"], p.canvas)
                self.assertEqual(vs["tokenColors"][0]["settings"]["fontStyle"], "italic")
                self.assertEqual(plistlib.loads(file("textmate"))["name"], p.label)
                self.assertEqual(len(plistlib.loads(file("iterm2"))), 24)
                self.assertEqual(json.loads(file("profile"))["Name"], p.label)
                zed = json.loads(file("zed"))["themes"][0]
                self.assertEqual(zed["style"]["editor.background"], p.canvas)
                self.assertEqual(zed["appearance"], p.mode)
                self.assertEqual(json.loads(file("xcode"))["recipe"]["colorScheme"], p.mode)
                self.assertEqual(json.loads(file("pi"))["colors"]["syntaxComment"], p.note)
                self.assertEqual(json.loads(file("opencode"))["theme"]["syntaxKeyword"], p.keyword)
                self.assertEqual(
                    tomllib.loads(file("alacritty"))["colors"]["primary"]["background"], p.canvas
                )
                self.assertEqual(tomllib.loads(file("wezterm"))["colors"]["brights"], p.ansi[8:])
                self.assertEqual(tomllib.loads(file("starship"))["palette"], p.key)
                self.assertIn("cursor-color = " + p.cursor, file("ghostty"))
                for i, value in enumerate(p.ansi):
                    self.assertIn(f"palette = {i}={value}\n", file("ghostty"))
                    self.assertIn(f"color{i} {value}\n", file("kitty"))
                for fmt in ("zellij", "tmux", "neovim", "zsh"):
                    self.assertIn(p.fn, file(fmt))
                self.assertEqual(len(re.findall(r"38;2;", file("bash"))), 3)
