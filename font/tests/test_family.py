import sys
import tomllib
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import FACES, ROOT, VERSION, WIDTHS, drawings_for_width
from validate import ACCENTS, inventory, repertoire


class FamilyTest(unittest.TestCase):
    def setUp(self):
        self.faces = [f.key for f in FACES]
        self.records = [(face, face) for face in self.faces]

    def test_config(self):
        project = tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]
        self.assertEqual(project["version"], VERSION)
        plan = tomllib.loads((ROOT / "src/build-plan.toml").read_text())["buildPlans"]["DewMono"]
        self.assertEqual({k: v["shape"] for k, v in plan["widths"].items()}, WIDTHS)
        self.assertEqual({name: (v["shape"], v["angle"], v["menu"]) for name, v in plan["slopes"].items()}, {
            "Upright": ("upright", 0, "upright"),
            "Italic": ("oblique", 15, "italic"),
            "Cursive": ("italic", 11.8, "italic"),
        })

    def test_collection(self):
        self.assertEqual(len(set(self.faces)), 40)
        self.assertEqual(len({f.drawing for f in FACES}), 30)
        self.assertEqual(len({f.file for f in FACES}), 40)
        for f in FACES:
            self.assertEqual("Cursive" in f.drawing, f.companion and "Italic" in f.style)
        inventory(self.records, self.faces)

    def test_width_builds(self):
        merged = []
        for width in WIDTHS:
            drawings = drawings_for_width(width)
            self.assertEqual(len(drawings), 6)
            faces = [f for f in FACES if f.drawing in drawings]
            self.assertEqual(faces, [f for f in FACES if f.width == width])
            self.assertEqual(len(faces), 8)
            merged.extend(drawings)
        self.assertCountEqual(merged, drawings_for_width())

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
