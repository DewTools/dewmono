# Dew Mono

Dew Mono is a monospaced typeface for developers. Choose from five widths, two weights and three styles. Switching styles at the same width keeps code columns aligned.

| Editor font family | Regular and bold | Italic and bold italic |
| --- | --- | --- |
| Dew Mono | Upright | Italic, a 15° slant of Upright |
| Dew Mono Cursive | Upright | Cursive, the handwritten 11.8° design from version 1.0 |

Both families support code ligatures (`calt`) and texture healing (`TXTR`) independently.

[Download the latest release](https://github.com/DewTools/dewmono/releases/latest) · [Installation and editor settings](INSTALL.md)

Extract the ZIP and open `specimen.html` to try the fonts offline. The archive includes 20 TTFs per family, license notices, a validation report and a SHA-256 manifest. Install either family or both.

## Build from a clean checkout

Use macOS or Linux with Node.js 24.12 or newer, npm, uv, Make and patch. The first build downloads a pinned Iosevka source archive and installs locked dependencies. Run these commands from the repository root.

```sh
make build
npm --prefix landingpage run dev
```

| Command | Result |
| --- | --- |
| `make fonts` | Generate and validate all faces, then assemble `font/dist/DewMono-1.1.0.zip`. |
| `make build` | Build the fonts and the static Worker assets in `landingpage/dist/`. |
| `make check` | Run the build, verify the Fontconfig collection and web fonts, and dry-run Wrangler. Requires Fontconfig. |
| `make browser` | After the build, exercise the offline specimen, live preview, editor and terminals in Chrome. Set `CHROME_BIN` if needed. |

Use `make build JOBS=1` to reduce memory use. Generated fonts, archives, build caches and validation reports stay out of Git.

## Source

- [Font configuration](font/src/build-plan.toml) sets the widths, weights, variants, metrics and release version. [Font build notes](font/README.md) cover the generator and proofs.
- [Landing page](landingpage/README.md) contains the SolidJS playground, web font converter and Cloudflare Worker configuration.
- [Release workflow](.github/workflows/release.yml) builds and checks every push to `master`. It publishes the verified ZIP as a GitHub Release, checks the uploaded bytes and deploys the site with the matching download link.

## Releases and deployment

The first push for a version gets its own tag, starting with `v1.0.0`. Further pushes with the same font version use a build suffix such as `v1.0.0-build.2`. Each deployment links directly to the asset for that tag. Older releases remain available.

To change the font version, update `namingOverride.version` in the build plan, run `uv version --project font <version>` and commit the updated plan, Python metadata and lockfile together. The test suite checks that the versions agree.

Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in [GitHub Actions secrets](https://github.com/DewTools/dewmono/settings/secrets/actions). Use a token scoped to the target account with Workers Scripts edit permission. The [Worker](landingpage/wrangler.jsonc) is named `dew-mono`. With neither secret configured, the workflow publishes the fonts and reports a skipped deployment. Add the secrets and rerun the latest workflow to deploy.

A private GitHub repository requires visitors to sign in with repository access to download release assets.

## Font license

Dew Mono is based on Ioskeley Mono and Iosevka. The fonts are distributed under the SIL Open Font License 1.1. See the [Ioskeley](licenses/Ioskeley.txt) and [Iosevka](licenses/Iosevka.md) notices.
