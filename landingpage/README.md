# Dew Mono landing page

The SolidJS and Vite site has two sections. **Font** (`#font`) includes an editable code sample, two simulated terminals, width comparisons and a glyph viewer. **Themes** (`#themes`) uses the [shared catalog](../internal/bundle/data/catalog.json) to preview Python and a Git diff in VS Code, OpenCode and a terminal. The tool picker at `#install` copies an installation command. All edits and simulated commands stay in the browser.

## Local development

Run `make build` at the repository root first. For site-only work, you can instead put both matching ZIPs from [GitHub Releases](https://github.com/DewTools/dewmono/releases) in `font/dist/` and run `npm ci` in this directory.

From `landingpage/`, run `npm run dev` and open the URL Vite prints. The [font plan](../font/src/build-plan.toml) selects the version. Vite watches the plan, both archives and `../font/dist/ttf/`. Valid local faces override packaged ones during development. Only available, validated packages get download links. With all 30 distinct local drawings and no ZIP, the page runs in preview mode without download links.

Production builds verify both ZIP manifests, face records and TTF metadata for all 80 files, then generate 30 WOFF2 files from the standard edition. The families share ten Upright drawings. Each width uses a separate CSS family for Cursive so both slanted styles can use `font-style: italic`. The cache in `.cache/woff2/` is keyed by the TTF contents. The Worker serves the site, web fonts, installation guide and license notices. Both download buttons use the GitHub Releases URL for `DEW_RELEASE_TAG`, which defaults to the version tag from the plan.

## Checks and Workers

```sh
npm run build
npm test
npm run test:preview
npm run test:browser
npm run deploy:check
npm run dev:worker -- --ip 127.0.0.1 --port 8793
```

The browser checks use headless Chrome. Set `CHROME_BIN` to the executable if needed. To test the local Worker in a second terminal, run `DEW_TEST_URL=http://127.0.0.1:8793 npm run test:browser`. Set `DEW_EVIDENCE` to a directory to save screenshots and shaping measurements.

The [release workflow](../.github/workflows/release.yml) deploys the checked `dist/` directory to the existing `dew-mono` Worker and compares the live HTML on both custom domains with the build. The [Wrangler release environment](wrangler.jsonc) sets `routes: []` so site updates leave the domain bindings in place without requiring zone access. For a manual deployment, set `DEW_RELEASE_TAG` to the published tag matching your archive and run `npm run deploy` in an authenticated Cloudflare session.

`deploy:built` runs [installer verification](scripts/installers.ts) before Wrangler. It downloads the public binaries, shell launcher and npm tarball for the same tag and checks them against the release checksums. Missing or private releases hide the install commands. A checksum mismatch stops deployment. The short `npx dewmono` command appears when the latest npm package matches the release byte for byte. Otherwise npx uses the verified, versioned tarball served by the site. Local Vite previews show both command formats without fetching a release.

To provision or change the custom domains, use a Cloudflare session with access to the `dew.tools` zone. Run `npm run deploy:domains -- --dry-run` to review the trigger changes, then `npm run deploy:domains` to apply them without uploading site assets.
