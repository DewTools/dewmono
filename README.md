# Dew Mono

Dew Mono pairs a monospaced typeface for developers with six color themes for 23 tools. Explore [Font](https://mono.dew.tools/#font) or [Themes](https://mono.dew.tools/#themes).

## Font

Choose from five widths, two weights and three styles. Switching styles at the same width keeps code columns aligned.

| Standard edition | Nerd edition | Regular and bold | Italic and bold italic |
| --- | --- | --- | --- |
| Dew Mono | Dew Mono Nerd | Upright | Italic, a 15° slant of Upright |
| Dew Mono Cursive | Dew Mono Cursive Nerd | Upright | Cursive, the handwritten 11.8° design from version 1.0 |

All four families support code ligatures (`calt`) and texture healing (`TXTR`) independently.

[Download the latest release](https://github.com/DewTools/dewmono/releases/latest) · [Installation and editor settings](INSTALL.md)

- **DewMono-1.2.0.zip** keeps the original character widths.
- **DewMonoNerd-1.2.0.zip** adds 10,578 [Nerd Fonts](https://www.nerdfonts.com/) characters to each face. Icons and spacing characters occupy one terminal cell each. The 23 long symbols without narrow alternates have custom single-cell drawings.

Install either edition or both. Extract a ZIP and open `specimen.html` to try it offline. Each archive includes 20 TTFs per family, license notices, a validation report and a SHA-256 manifest.

## Themes

Choose Carbon, Paper, Current Dark, Current Light, Rime Dark or Rime Light. The [installer guide](themes/README.md) covers the 23 supported tools, automatic light and dark pairs, font settings and removal.

On macOS or Linux, use the curl or npx command shown on the [Themes page](https://mono.dew.tools/#install) once the release is public. For local development, build with `make cli` after packaging the fonts and use `./dist/dewmono` in place of `dewmono`.

```sh
dewmono theme install
dewmono theme install ghostty tmux zed --use carbon --dry-run
dewmono theme use rime --auto
dewmono doctor
```

## Build from a clean checkout

Use macOS or Linux with Node.js 24.12 or newer, npm, uv, Make, patch and [FontForge with Python support](font/README.md#nerd-fonts). The first build downloads pinned archives of Iosevka and the Nerd Fonts patcher and installs locked dependencies. Run these commands from the repository root.

```sh
make build
npm --prefix landingpage run dev
```

| Command | Result |
| --- | --- |
| `make fonts` | Generate and validate all 80 faces, then assemble both ZIPs in `font/dist/`. |
| `make build` | Build the fonts and the static Worker assets in `landingpage/dist/`. |
| `make cli` | Embed the themes and eight Cursive faces in `dist/dewmono`. Requires the two font ZIPs, the font Python environment and Go 1.25 or newer. |
| `make cli-check` | Generate themes, verify colors and formats, and exercise the CLI in temporary home directories. |
| `make cli-release` | Cross-compile the CLI for macOS and Linux on arm64 and amd64, build both launchers and test them offline. |
| `make check` | Run the build, check themes and CLI, verify the Fontconfig collection and web fonts, and dry-run Wrangler. Requires Go and Fontconfig. |
| `make browser` | After the build, exercise both offline specimens, live preview, editor and terminals in Chrome. Set `CHROME_BIN` if needed. |

Use `make build JOBS=1` to reduce memory use. Generated fonts, archives, build caches and validation reports stay out of Git.

## Source

- [Font configuration](font/src/build-plan.toml) sets the widths, weights, variants, metrics and release version. [Font build notes](font/README.md) cover the generator and proofs.
- [Landing page](landingpage/README.md) contains the SolidJS playground, web font converter and Cloudflare Worker configuration.
- [Theme generation](themes/generate.py) and the site share a [palette catalog](internal/bundle/data/catalog.json). The [Go entry point](cmd/dewmono/main.go) loads the CLI from [internal](internal).
- [Release workflow](.github/workflows/release.yml) builds and checks every push to `master`. It verifies both ZIPs, four binaries, checksums, the shell installer and npm tarball on the draft and the published release before deploying the site.

## Releases and deployment

The first push for a version gets its own tag, such as `v1.2.0`. Further pushes with the same font version use a build suffix such as `v1.2.0-build.2`. Both download links use that tag. Older releases remain available.

To change the font version, update `namingOverride.version` in the build plan, run `uv version --project font <version>` and commit the updated plan, Python metadata and lockfile together. The test suite checks that the versions agree.

Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in [GitHub Actions secrets](https://github.com/DewTools/dewmono/settings/secrets/actions). Use a token scoped to the target account with Workers Scripts edit permission. The [Worker](landingpage/wrangler.jsonc) is named `dew-mono`. With neither secret configured, the workflow publishes the fonts and reports a skipped deployment. Add the secrets and rerun the latest workflow to deploy.

A private GitHub repository requires visitors to sign in with repository access to download release assets. The deployment checks anonymous downloads before offering CLI commands. Until the matching npm package is available, the site serves the verified release tarball directly for npx. Publishing to the npm registry is a separate release step. From an authorized npm account, publish the exact GitHub release asset with `npm publish ./dewmono-<version>.tgz --access public` and redeploy to enable the short command.

## Font license

Dew Mono is based on Ioskeley Mono and Iosevka. The fonts are distributed under the SIL Open Font License 1.1. See the [Ioskeley](licenses/Ioskeley.txt) and [Iosevka](licenses/Iosevka.md) notices.

The Nerd edition includes additional [icon sources and license notices](licenses/nerd/README.md).
