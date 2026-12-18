import sys
import tomllib
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import ROOT, STYLES, VERSION, WIDTHS, suffix
from validate import ACCENTS, inventory, repertoire


class FamilyTest(unittest.TestCase):
    def setUp(self):
        self.faces = [suffix(w, s) for w in WIDTHS for s in STYLES]
        self.records = [(face, "DewMono-" + face) for face in self.faces]

    def test_config(self):
        project = tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]
        self.assertEqual(project["version"], VERSION)
        plan = tomllib.loads((ROOT / "src/build-plan.toml").read_text())["buildPlans"]["DewMono"]
        self.assertEqual({k: v["shape"] for k, v in plan["widths"].items()}, WIDTHS)

    def test_collection(self):
        self.assertEqual(len(set(self.faces)), 20)
        inventory(self.records, self.faces)

    def test_missing_face(self):
        with self.assertRaisesRegex(ValueError, "Missing faces"):
            inventory(self.records[:-1], self.faces)

    def test_duplicate_name(self):
        self.records[-1] = (self.faces[-1], self.records[0][1])
        with self.assertRaisesRegex(ValueError, "Duplicate PostScript"):
            inventory(self.records, self.faces)

    def test_double_accents(self):
        self.assertEqual(len(repertoire()), 74)
        self.assertEqual(len(ACCENTS["vietnamese"]), 32)
        self.assertEqual(len(ACCENTS["other"]), 42)
