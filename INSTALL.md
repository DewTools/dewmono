# Install Dew Mono

Extract the entire ZIP. Open `specimen.html` in a browser to compare all three styles offline. Keep the adjacent `ttf` folder in place.

## Choose an edition

The standard ZIP preserves the original symbol widths. The Nerd ZIP adds
terminal icons and uses one cell for each spacing character. Install both
editions together to use different families in your terminal and editor.

## Choose a family

| Install the files in | Choose in your editor | Italic text |
| --- | --- | --- |
| `ttf/DewMono/` | Dew Mono | Slanted Upright letters (15°) |
| `ttf/DewMonoCursive/` | Dew Mono Cursive | Handwritten letters (11.8°) |

The Nerd ZIP contains these two folders instead.

| Install the files in | Choose in your terminal or editor | Italic text |
| --- | --- | --- |
| `ttf/DewMonoNerd/` | Dew Mono Nerd | Slanted Upright letters (15°) |
| `ttf/DewMonoCursiveNerd/` | Dew Mono Cursive Nerd | Handwritten letters (11.8°) |

Each pair of families uses the same Upright drawings for regular and bold text. Each folder contains 20 fonts. Install either folder or both. To switch the look of italic comments, change the font family in your editor and keep your theme.

**Upgrading from 1.0?** Replace the old Dew Mono files when installing the new version. The default Italic has changed. To keep the handwritten style, install and select **Dew Mono Cursive**.

## Install the fonts

- On macOS, drag the TTF files into Font Book.
- On Windows, select the TTF files in Explorer and choose **Install**.
- On Linux with Fontconfig, copy the files to `~/.local/share/fonts/DewMono/` and run `fc-cache -f`.

Restart your editor or terminal after installation.

Select the family name on its own for Normal width. For a narrower grid, select **SemiCondensed**, **Condensed**, **ExtraCondensed**, or **UltraCondensed** in the width control. Applications with a four-style font menu can use the width-specific family name, such as **Dew Mono Condensed** or **Dew Mono Cursive Condensed**. Select Regular, Italic, Bold, or Bold Italic within that width.

Legacy menus shorten long width labels to **SemiCond**, **ExtraCond** and
**UltraCond** where necessary, for example **Dew Mono Cursive Nerd UltraCond**.
The full width names remain available in apps that use typographic families.

To check the Nerd edition, open the offline specimen and look for the branch,
folder and GitHub icons. In a terminal, a single `→` or `⟶` advances one cell.
Typing `->` still advances two cells even when ligatures join the two characters.

## Texture healing

Enable the OpenType feature `TXTR` to adjust adjacent letter shapes. Type `minimum` to see the effect. All seven letters keep their cells. `calt` controls code ligatures, such as `->`, separately.

In a CodeMirror 5 editor, apply the feature settings to its wrapper. This example assumes that `editor` is the CodeMirror instance.

```js
editor.getWrapperElement().style.fontFeatureSettings = '"TXTR" 1, "calt" 0';
```

In an hterm integration, add this rule to the `user-css-text` preference. The terminal screen is in its own document.

```css
x-screen {
  font-feature-settings: "TXTR" 1, "calt" 0;
}
```

Set `"TXTR" 0` to disable healing. Set `"calt" 1` to enable code ligatures with either healing setting. The terminal or editor must support OpenType shaping and expose these features.

## Verify or remove the files

The archive includes `faces.json` with the full name and SHA-256 of each tested font. From the extracted release folder, run `shasum -a 256 -c SHA256SUMS` on macOS, or `sha256sum -c SHA256SUMS` on Linux. Each entry must pass. To remove the family, uninstall the font files listed in the manifest and restart the application.
