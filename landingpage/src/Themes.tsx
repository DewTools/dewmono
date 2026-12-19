import { createSignal, For, Show } from "solid-js";
import catalog from "../../internal/bundle/data/catalog.json";
import { Icon } from "./icons";
import "./themes.css";

// The Face class and its change in font/scripts/build.py at 1ce0e39.
const source = `    @property
    def companion(self):
        return self.family in (FAMILIES[1], NERD_FAMILIES[1])

    @property
    def legacy_family(self):
        if self.width == "Normal":
            return self.family
        # Windows GDI has 31 usable characters in the legacy family field.
        width = self.width
        if len(self.family + " " + width) > 31:
            width = width.replace("Condensed", "Cond")
        return f"{self.family} {width}"

    @property
    def nerd(self):
        return Face(self.family + " Nerd", self.width, self.style)`.split("\n");
const patch = [
  "     @property",
  "     def companion(self):",
  '-        return self.family == "Dew Mono Cursive"',
  ...source.slice(2).map((text) => "+" + text),
];
const apps = ["VS Code", "OpenCode", "Terminal"];
const npmPackage = document.documentElement.dataset.installer ?? "dewmono";
const npx = npmPackage === "dewmono" ? "npx dewmono" : "npx --package=" + npmPackage + " dewmono";
const steps: Record<string, string> = {
  xcode: "Select the theme and font in Xcode Settings.",
  rex: "Import the selected file in Rex and choose the font in your profile.",
  iterm2: "Select the Dew Mono profile in iTerm2 to follow theme changes.",
};
type Palette = (typeof catalog.palettes)[number];
const colors = (p: Palette) =>
  Object.fromEntries(
    Object.entries(p)
      .filter(([, v]) => typeof v === "string" && v.startsWith("#"))
      .map(([k, v]) => ["--dm-" + k, String(v)]),
  );

function python(text: string) {
  return text.split(/(#.*|f?"[^"]*"|@\w+|\b\d+\b|\b\w+\b)/g).map((token, i, parts) => {
    let color = "ink";
    if (token.startsWith("#")) color = "note";
    else if (token.includes('"')) color = "str";
    else if (/^(def|if|in|return)$/.test(token)) color = "keyword";
    else if (/^\d+$/.test(token)) color = "num";
    else if (/^[@A-Z]/.test(token)) color = "type";
    else if (parts[i + 1]?.startsWith("(")) color = "fn";
    return token ? (
      <span class={color === "note" ? "hand" : ""} style={{ color: "var(--dm-" + color + ")" }}>
        {token}
      </span>
    ) : null;
  });
}

function Preview(props: { app: string; palette: Palette; diff: boolean }) {
  const editor = () => props.app === "VS Code";
  const agent = () => props.app === "OpenCode";
  const command = () =>
    props.diff
      ? "git diff -U2 ed05669 1ce0e39 -- font/scripts/build.py"
      : "bat -r 42:58 font/scripts/build.py";
  return (
    <div
      class="theme-preview"
      style={colors(props.palette)}
      aria-label={props.app + " preview"}
      role="region"
    >
      <div class="frame-bar">
        <span class="lights" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>dewmono &nbsp; / &nbsp; {props.app}</span>
        <span class="frame-palette">{props.palette.name}</span>
      </div>
      <div class="preview-main">
        <Show when={editor()}>
          <div class="activity" aria-hidden="true">
            <Icon name="files" />
            <Icon name="search" />
            <Icon name="branch" />
          </div>
          <div class="explorer" aria-hidden="true">
            <small>EXPLORER</small>
            <b>⌄ DEWMONO</b>
            <span>&nbsp;&nbsp;⌄ font</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;⌄ scripts</span>
            <strong>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;build.py</strong>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;nerd.py</span>
            <span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;package.py</span>
            <span>&nbsp;&nbsp;› landingpage</span>
            <span>&nbsp;&nbsp;› themes</span>
          </div>
        </Show>
        <div class="preview-file">
          <Show when={editor()}>
            <div class="file-tab">
              <span>build.py {props.diff && " (changes)"}&nbsp;&nbsp; ×</span>
            </div>
          </Show>
          <Show when={agent()}>
            <div class="agent-request">
              {props.diff
                ? "What changed in the font build?"
                : "How does Face keep Windows font names short?"}
            </div>
            <div class="preview-cmd">
              <b>→ {props.diff ? "Bash" : "Read"}</b> {props.diff ? command() : "font/scripts/build.py"}
            </div>
          </Show>
          <Show when={props.app === "Terminal"}>
            <div class="preview-cmd">
              <b>~/dewmono</b> <em>master</em> ❯ {command()}
            </div>
            <div class="ansi" aria-label="16 terminal colors">
              {props.palette.ansi.map((v) => (
                <span title={v} style={{ background: v }} />
              ))}
            </div>
          </Show>
          <div
            class="source-scroll"
            tabindex="0"
            role="region"
            aria-label={props.diff ? "Git diff" : "Python source"}
          >
            <For each={props.diff ? patch : source}>
              {(text, i) => {
                const delta = /^[+-]/.test(text);
                const deleted = text.startsWith("-");
                return (
                  <div class={"source-row " + (delta ? (deleted ? "deleted" : "inserted") : "")}>
                    <span class="line-n">{42 + i() - (props.diff && i() > 2 ? 1 : 0)}</span>
                    {delta ? text : python(text)}
                  </div>
                );
              }}
            </For>
          </div>
          <Show when={!editor()}>
            <div class="session-end">
              <b>{agent() ? "Ask anything…" : "❯"}</b>
              <i />
            </div>
          </Show>
        </div>
      </div>
      <div class="preview-status">
        <span>⑂ master</span>
        <span>{props.diff ? "+15  −1" : "build.py"}</span>
        <span>UTF-8&nbsp;&nbsp; Python</span>
      </div>
    </div>
  );
}

export default function Themes() {
  const [palette, select] = createSignal(catalog.palettes[0]);
  const [app, choose] = createSignal(apps[0]);
  const [diff, toggle] = createSignal(false);
  const [tool, target] = createSignal("vscode");
  const [method, install] = createSignal("npx");
  const [copied, mark] = createSignal("");
  const command = () =>
    (method() === "npx" ? npx : "curl -fsSL https://mono.dew.tools/install | sh -s --") +
    " theme install " +
    tool() +
    " --use " +
    palette().id;
  async function copy() {
    const value = command();
    try {
      await navigator.clipboard.writeText(value);
      mark(value);
    } catch {
      mark("failed");
    }
    setTimeout(() => mark(""), 2000);
  }
  return (
    <section class="wrap themes" id="themes" aria-label="Themes">
      <div class="tool-row">
        <h2>
          <i aria-hidden="true">//</i> Themes
        </h2>
        <div class="view-options">
          <div class="segmented" role="group" aria-label="Preview application">
            {apps.map((name, i) => (
              <button
                aria-pressed={app() === name ? "true" : "false"}
                onClick={() => {
                  choose(name);
                  target(["vscode", "opencode", "ghostty"][i]);
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <button
            class="diff-toggle"
            aria-pressed={diff() ? "true" : "false"}
            onClick={() => toggle(!diff())}
          >
            <span aria-hidden="true">
              <i />
            </span>{" "}
            Git diff
          </button>
        </div>
      </div>
      <div class="swatches" role="group" aria-label="Color palettes">
        {catalog.palettes.map((p) => (
          <button
            aria-label={p.name}
            aria-pressed={palette().id === p.id ? "true" : "false"}
            style={colors(p)}
            onClick={() => select(p)}
          >
            <span>{p.name}</span>
            <span class="chips">
              {[p.keyword, p.fn, p.type, p.str, p.num, p.cursor].map((v) => (
                <i style={{ background: v }} />
              ))}
            </span>
          </button>
        ))}
      </div>
      <Preview app={app()} palette={palette()} diff={diff()} />
      <div id="install">
        <Show
          when={npmPackage}
          fallback={<p>Installation commands will be available with the public release.</p>}
        >
          <div class="tool-row">
            <h2>
              <i aria-hidden="true">//</i> Install {palette().name}
            </h2>
            <div class="view-options">
              <select aria-label="Target tool" value={tool()} onChange={(e) => target(e.currentTarget.value)}>
                {Object.entries(catalog.tools).map(([id, label]) => (
                  <option value={id}>{label}</option>
                ))}
              </select>
              <div class="segmented" role="group" aria-label="Installer">
                {["npx", "curl"].map((name) => (
                  <button aria-pressed={method() === name ? "true" : "false"} onClick={() => install(name)}>
                    {name}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div class="install-line">
            <code>{command()}</code>
            <button class="download" onClick={copy} aria-live="polite">
              <Icon name="copy" size={16} />
              {copied() === command() ? "Copied" : copied() === "failed" ? "Select text" : "Copy"}
            </button>
          </div>
          <p>
            Installs all six themes. {steps[tool()] ?? "Selects " + palette().name + "."} Add{" "}
            <code>--no-font</code> to keep your current font.
          </p>
        </Show>
      </div>
    </section>
  );
}
