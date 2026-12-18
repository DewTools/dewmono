import sys
import tomllib
import unittest
from pathlib import Path
from fontTools.pens.areaPen import AreaPen

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import FACES, NERD_FACES, ROOT, VERSION, WIDTHS, drawings_for_width
from terminal import LONG, long_symbol
from nerd import check_icons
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

    def test_nerd_families(self):
        self.assertEqual(len(NERD_FACES), 40)
        self.assertEqual(len({f.file for f in FACES + NERD_FACES}), 80)
        self.assertEqual(len({(f.legacy_family, f.style) for f in FACES + NERD_FACES}), 80)
        self.assertEqual({f.family for f in NERD_FACES}, {"Dew Mono Nerd", "Dew Mono Cursive Nerd"})
        for normal, nerd in zip(FACES, NERD_FACES, strict=True):
            self.assertEqual(normal.drawing, nerd.drawing)
            self.assertEqual(normal.companion, nerd.companion)
            self.assertLessEqual(len(nerd.legacy_family), 31)
        for width in WIDTHS:
            self.assertEqual(sum(f.width == width for f in NERD_FACES), 8)

    def test_custom_symbols(self):
        self.assertEqual(len(set(LONG)), 23)
        for cell in WIDTHS.values():
            for bold in (False, True):
                for slope in (0, 0.21, 0.268):
                    forms = [long_symbol(cp, cell, bold, slope) for cp in LONG]
                    self.assertTrue(all(0 <= g.xMin < g.xMax <= cell for g in forms))
                    self.assertEqual(len({tuple(g.coordinates) for g in forms}), 23)

    def test_incomplete_patcher_output(self):
        with self.assertRaisesRegex(ValueError, "Unexpected Nerd Fonts repertoire"):
            check_icons([0xF07B])

    def test_overlapping_strokes_have_matching_winding(self):
        class Contours(AreaPen):
            def __init__(self):
                super().__init__()
                self.areas = []

            def _closePath(self):
                super()._closePath()
                self.areas.append(self.value)
                self.value = 0

        for cp in LONG:
            pen = Contours()
            long_symbol(cp, 450, True, 0.268).draw(pen, {})
            self.assertTrue(pen.areas and all(area < 0 for area in pen.areas), hex(cp))
