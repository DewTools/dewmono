# Install Dew Mono

Extract the entire ZIP. Open `specimen.html` in a browser to try your own text before installing. It loads the fonts from the adjacent `ttf` folder and works offline. Install all 20 TTF files to make every width and style available.

- On macOS, drag the TTF files into Font Book.
- On Windows, select the TTF files in Explorer and choose **Install**.
- On Linux with Fontconfig, copy the files to `~/.local/share/fonts/DewMono/` and run `fc-cache -f`.

Restart your editor or terminal after installation.

Select **Dew Mono** for Normal width. For a narrower grid, select **SemiCondensed**, **Condensed**, **ExtraCondensed**, or **UltraCondensed** in the width control. Applications with a four-style font menu can use the width-specific family name, such as **Dew Mono Condensed**. Select Regular, Italic, Bold, or Bold Italic within that width.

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

The archive includes `faces.json` with the full name and SHA-256 of each tested font. From the extracted release folder, run `shasum -a 256 -c SHA256SUMS` on macOS, or `sha256sum -c SHA256SUMS` on Linux. Each entry must pass. To remove the family, uninstall the Dew Mono files listed in the manifest and restart the application.
