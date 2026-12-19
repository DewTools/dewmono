# Dew Mono themes

The installer supports macOS and Linux on ARM64 and x86-64. Select a tool once to install all six palettes for it. The CLI includes the themes and the eight normal-width Cursive fonts, so it can work offline after download.

## Get the installer

Use the verified command on the [Themes page](https://mono.dew.tools/#install) once the release is public. Both launchers check the platform binary against a pinned SHA-256 digest and forward the same arguments. For example, to open the Ghostty picker with curl, run

```sh
curl -fsSL https://mono.dew.tools/install | sh -s -- theme install ghostty
```

With no arguments, `curl -fsSL https://mono.dew.tools/install | sh` saves the CLI in `~/.local/bin/dewmono`. Add that directory to your PATH. The launcher stops if a file already exists there.

Once the matching npm package is published, use `npx dewmono theme install ghostty`. For unattended runs add `--yes` immediately after `npx` and provide tools and a theme choice. The site provides an equivalent `npx --package=… dewmono` command for the release tarball until the registry package matches.

To work from a checkout, run `make fonts` then `make cli`. With matching font ZIPs already in `font/dist/`, run `uv sync --project font --locked --python 3.12` and `make cli` instead. Use `./dist/dewmono` for the examples below.

## Install and switch

```sh
dewmono theme list
dewmono theme install
dewmono theme install ghostty zed tmux --use carbon --dry-run
dewmono theme install ghostty zed tmux --use carbon
dewmono theme install vscode --no-activate --no-font
dewmono theme use rime-dark zed
dewmono theme use current --auto
dewmono theme sync --mode light
dewmono theme update
dewmono doctor
dewmono theme uninstall ghostty zed tmux vscode
```

- With no tool names, detected tools are selected in the picker. Use the arrows to move, Space to toggle and Enter to confirm. Escape cancels before any files change. `--all` selects detected tools without opening the tool picker.
- Without `--use` or `--no-activate`, pick one palette or **Keep current theme**. Noninteractive runs need both a tool selection and an activation choice. Add `--dry-run` to preview file changes.
- `theme use`, `theme sync` and `theme update` accept optional tool names. Omitting them targets all managed tools. `theme uninstall` requires explicit names. To update from a newer release, run its CLI with `theme update`. Your selections carry over.
- For automatic switching, select a pair with `--auto` during installation or switching. Use a single palette ID without `--auto` to return to a fixed theme.

| Pair | Light | Dark |
| --- | --- | --- |
| `default` | `paper` | `carbon` |
| `current` | `current-light` | `current-dark` |
| `rime` | `rime-light` | `rime-dark` |

Ghostty, cmux, iTerm2, [Kitty](https://sw.kovidgoyal.net/kitty/kittens/themes/), [WezTerm](https://wezterm.org/config/lua/wezterm.gui/get_appearance.html), VS Code, Cursor, Zed, Pi and bat receive native pairs. Other targets get the current variant. Run `dewmono theme sync` after an appearance change to refresh automatic selections. Fixed selections stay put. Detection uses macOS appearance or GNOME’s color scheme on Linux, with dark as the Linux fallback. Override with `--mode light`, `--mode dark` or `DEWMONO_APPEARANCE`. No background process runs.

## Fonts

The installer uses **Dew Mono Cursive** in editors and **Dew Mono Cursive Nerd** in terminals, including integrated terminals. Terminal applications inherit their host's font. Use `--no-font` on first install to leave fonts alone. Existing managed font choices persist between palette changes. To install only themes without changing colors or fonts, use both `--no-activate --no-font`.

```sh
dewmono font install
dewmono font install --nerd
dewmono font list
dewmono font update --nerd
dewmono font uninstall --nerd
```

The CLI installs normal-width regular, italic, bold and bold italic files in `~/Library/Fonts` on macOS or `$XDG_DATA_HOME/fonts/DewMono` on Linux. An independent font installation keeps those files when you remove a tool. Fonts in use by another managed tool also stay installed. See the [full font guide](../INSTALL.md) for all widths and families.

## Application notes

Reload the app or open a new shell after changes. Use `--dry-run` to see the paths selected for your environment. The default XDG config, data and state directories are `~/.config`, `~/.local/share` and `~/.local/state`.

| Tool ID | How to apply the theme |
| --- | --- |
| `ghostty`, `cmux` | Both read the Ghostty configuration. Choose the same palette for both and reload the config. |
| `iterm2` | Select the **Dew Mono** [dynamic profile](https://iterm2.com/documentation-dynamic-profiles.html) for switching and automatic pairs. The six named profiles keep their fixed colors. Restart iTerm2 if a change does not appear. |
| `rex` | Use **Import Theme File** with the printed `.itermcolors` path and select the Nerd font in the profile. Repeat the import when switching. |
| `kitty`, `alacritty` | Reload the Kitty config or Alacritty TOML. Restart Kitty 0.38 or newer for automatic switching. |
| `wezterm` | A Lua config ending in `return config` receives managed settings. For other custom layouts, adapt the printed `apply.lua` snippet. |
| `tmux`, `zellij` | Source your tmux config or start a fresh Zellij session. |
| `vscode`, `cursor` | The CLI installs a local VSIX using `code` or `cursor`. If unavailable, use **Extensions → Install from VSIX** with the printed file. Reload the window. |
| `xcode` | In Xcode 27, choose the named theme in **Settings → Themes** and select Dew Mono Cursive in the font palette. |
| `zed` | JSON themes and the selected theme are placed in your Zed config directory. |
| `neovim` | Restart to load the Lua colorscheme and GUI font. The terminal controls the font in a text session. |
| `opencode`, `pi`, `codex` | Start a new session. OpenCode uses the CLI settings or existing legacy TUI settings, Pi uses agent settings, and Codex uses the TUI setting in `config.toml`. |
| `starship` | The selected palette remaps named colors in your prompt. Explicit module colors take precedence. |
| `bash`, `zsh`, `ohmyzsh` | Start a new interactive shell. Oh My Zsh takes precedence over the standalone Zsh prompt when both are managed. |
| `bat`, `delta` | Both use bat’s TextMate themes. Run `bat cache --build` if automatic refresh is unavailable. Delta gets a global Git syntax-theme setting. |

## Recovery and verification

The installer saves originals, settings, file hashes and ownership in `$XDG_STATE_HOME/dewmono/state.json`. This private file can contain sensitive configuration. Keep it until you have uninstalled the managed tools. The CLI refuses to replace symlinked config files or overwrite conflicting theme files. It restores unchanged configs byte for byte and preserves later edits to managed settings during removal. Review warnings for manually edited entries and undo manual imports in the app.

`make cli-check` verifies the 186 reference colors, generated formats, installation for all 23 tool IDs, switching, shared files, rollback and removal in temporary home directories.

Local macOS testing covered all six palettes in the Cursor and Zed pickers, Codex CLI syntax previews, OpenCode, Pi, Bash and Zsh. Additional checks covered Ghostty and Zellij validation, Neovim loading, tmux options, and VS Code and Cursor extension installation and removal. Core Text resolved all eight font files with process-only registration.

iTerm2 read the dynamic profiles at startup. All fixed colors and automatic pairs matched the expected values when combined with iTerm2 3.7.9’s default profile. Visual selection and live reload still need confirmation. The six Rex presets passed property list and color checks. Import into Rex and other integrations without native checks still need in-app verification.
