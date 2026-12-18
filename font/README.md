# Building Dew Mono

Run `make fonts` from the repository root to build and package both editions with 40 faces each. The [build plan](src/build-plan.toml) defines the family. For each width, the same cell advance applies to both weights and all three styles.

| Width | Units per cell at 1,000 units per em |
| --- | ---: |
| Normal | 600 |
| SemiCondensed | 562 |
| Condensed | 525 |
| ExtraCondensed | 488 |
| UltraCondensed | 450 |

The [builder](scripts/build.py) verifies the archive for [Iosevka 34.4.0](https://github.com/be5invis/Iosevka/tree/8eb49cd124eb96e3817dd660f720c8d2885d2864) and the vendored [Ioskeley Mono 2.2.0 plan](vendor/ioskeley/private-build-plans.toml) from revision `d674587a32439ec04f8a70076466a24b8be6d4d7`. It patches the generator in `.build/` and compiles unhinted static TTFs into `dist/ttf/DewMono/` and `dist/ttf/DewMonoCursive/`.

The generator produces 30 drawings. The main family uses the oblique shape for Italic. The companion uses the handwritten shape, called Cursive during generation. Both expose Italic in editor menus. The builder gives the companion its own names and uses the same Upright data in both families.

The release workflow builds the five widths in parallel. Each job runs `scripts/build.py all --width <width>` and produces eight TTFs from six drawings. The release job merges the five outputs and runs `make check PREBUILT_FONTS=1` from the repository root. This skips the standard generator and still validates the standard fonts, builds the Nerd edition and checks both packages. Use `make check` for a normal local build.

The [generator patch](src/iosevka.patch) connects the [cursive drawings](src/cursive.mjs), [mathematical italics in upright faces](src/math-cursive.mjs), [compact accents](src/compact-accents.mjs) and [cell fitting](src/cell-edges.mjs). No previous release is needed.

## Nerd Fonts

Install the FontForge CLI with Python support using `brew install fontforge` on macOS or `sudo apt-get install fontforge python3-fontforge` on Ubuntu. Standard drawing proofs work without FontForge.

[Terminal spacing](scripts/terminal.py) selects Dew Mono's native narrow forms and draws 23 long arrows and tacks to fit the grid. Zero-width marks and programming ligatures retain their original advances. [The converter](scripts/nerd.py) checks the SHA-256 of the cached `FontPatcher-3.5.1.zip` and runs it once per width on a temporary upright face with `--mono --complete --careful`.

Following [OpenMono Nerd](https://github.com/anomalyco/openmono/blob/dev/fonts/OpenMonoNerd/NERD-FONTS.md), the converter copies only newly mapped icons into each face. All eight faces at one width share the same icons. Existing characters win on collisions. The validation report records the added code points and the source font hash for every face. When updating the patcher, review the icon set, repertoire hash and [notices](../licenses/nerd/README.md) together.

Nerd TTFs are under `dist/nerd/ttf/` and their reports are under `evidence/<version>/nerd/`. After a full build, run `.venv/bin/python scripts/proof.py nerd` from `font/` to compare icons and terminal symbols at multiple sizes.

## Iterate on a drawing

After the first build, run these commands from `font/`. The landing page can preview an updated face while the release ZIP stays unchanged.

```sh
.venv/bin/python scripts/build.py proof
.venv/bin/python scripts/validate.py --available
.venv/bin/python scripts/proof.py proof
```

The proof stage compares all three styles in Normal Regular and UltraCondensed Bold. Use `regular`, `proof`, `bold-proof`, `cursive-trial` or `all` as the build stage. A full validation checks coverage, naming, cell advances, accent composition, cursive strokes and shaping with all four combinations of healing and ligatures. The packager compares the TTF hashes with the report and verifies a fresh extraction. Only a full validation produces the default `evidence/<version>/faces.json` used for packaging.

After a full build, run `.venv/bin/python scripts/proof.py all` and `.venv/bin/python scripts/proof.py cursive` to render specimens in `evidence/<version>/`.
