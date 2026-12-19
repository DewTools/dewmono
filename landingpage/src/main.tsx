import { render } from "@solidjs/web";
import { createSignal, createEffect, onCleanup, Show } from "solid-js";
import { Icon } from "./icons";
import Themes from "./Themes";
import Playground from "./Playground";
import { release, previews, sampleStyle, slopes, styles, widths, type Slope } from "./specimen";
import { valley } from "./valley";
import "./app.css";

function Header(props: { toggle: () => void; dark: boolean; themes: boolean }) {
  return (
    <header id="top">
      <div class="wrap flex items-center justify-between">
        <a class="brand" href="#top">
          <img src="/sprout.svg" alt="" width="31" height="31" />
          Dew Mono <small>v{release.version}</small>
        </a>
        <nav class="flex items-center" aria-label="Sections">
          <a href="#font" aria-current={!props.themes ? "page" : undefined}>
            Font
          </a>
          <a href="#themes" aria-current={props.themes ? "page" : undefined}>
            Themes
          </a>
        </nav>
        <div class="actions">
          <button class="icon" aria-label={props.dark ? "Light theme" : "Dark theme"} onClick={props.toggle}>
            <Icon name={props.dark ? "sun" : "moon"} size={20} />
          </button>
          <Show when={props.themes} fallback={<Download />}>
            <a class="download" href="#install">
              <Icon name="terminal" size={17} />
              Install
            </a>
          </Show>
        </div>
      </div>
    </header>
  );
}

function Download() {
  return (
    <Show when={release.download || release.nerdDownload} fallback={<span>Local preview</span>}>
      <div class="downloads">
        <Show when={release.download}>
          <a class="download" href={release.download!} aria-label="Download Dew Mono Standard" download>
            <Icon name="download" size={17} />
            Standard
          </a>
        </Show>
        <Show when={release.nerdDownload}>
          <a class="download nerd" href={release.nerdDownload!} aria-label="Download Dew Mono Nerd" download>
            <Icon name="download" size={17} />
            Nerd
          </a>
        </Show>
      </div>
    </Show>
  );
}

function Hero(props: { dark: boolean }) {
  let canvas!: HTMLCanvasElement;
  createEffect(
    () => props.dark,
    (night) => valley(canvas, night),
  );
  const [slope, setSlope] = createSignal<Slope>("Italic");
  return (
    <div class="hero">
      <canvas aria-hidden="true" ref={canvas} width="288" height="104" />
      <div class="wrap">
        <div class="intro">
          <h1 style={sampleStyle(slope())}>
            Dew <em>Mono</em>
          </h1>
          <p>Five widths, two weights, three styles.</p>
          <div class="title-switch segmented" role="group" aria-label="Title style">
            {slopes.map((name) => (
              <button
                aria-pressed={slope() === name ? "true" : "false"}
                style={sampleStyle(name)}
                onClick={() => setSlope(name)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Widths() {
  const [sample, setSample] = createSignal("first refresh diff");
  const [style, setStyle] = createSignal(styles[0]);
  return (
    <section id="widths">
      <div class="tool-row">
        <h2>
          <i aria-hidden="true">//</i> Widths
        </h2>
        <div class="segmented comparison-styles" role="group" aria-label="Comparison style">
          {styles.map((item) => (
            <button
              aria-pressed={style() === item ? "true" : "false"}
              onClick={() => setStyle(item)}
              style={{ ...sampleStyle(item.slope), "font-weight": item.weight }}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>
      <label class="sample">
        <Icon name="edit" size={16} />
        <input
          aria-label="Comparison text"
          spellcheck={false}
          value={sample()}
          onInput={(e) => setSample(e.currentTarget.value)}
        />
      </label>
      <div class="comparisons" style={{ "--weight": style().weight }}>
        {widths.map(({ width, cell }) => (
          <div class="width-row">
            <div>
              {width} <small>{cell} units</small>
            </div>
            <div class="example" style={sampleStyle(style().slope, width)}>
              <span>{sample()}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const characters = Array.from(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789" +
    ".,:;!?/\\|(){}[]<>+-=*&@#$%_~^→←↑↓≠≤≥┌┐└┘─│├┤┬┴┼░▒▓█πµ∞∑∫±÷ẤấǗǘḯŕśṥ",
);
const words = [
  "first",
  "refresh",
  "diff",
  "return",
  "observer",
  "async",
  "light",
  "jolly",
  "keys",
  "minimum",
  "Cage",
  "0O1l",
  "Ấn",
  "Ǘber",
  "ḯ",
  "ŕśṥ",
  "a -> b",
  "a != b",
  "git diff",
  "0101",
];
function Glyphs() {
  const [glyph, setGlyph] = createSignal("f");
  const word = () => words.find((w) => w.includes(glyph())) ?? "[" + glyph() + "]";
  return (
    <section id="glyphs">
      <div class="tool-row">
        <h2>
          <i>//</i> Glyphs
        </h2>
        <span class="unicode" aria-live="polite">
          U+{glyph().codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}
        </span>
      </div>
      <div class="glyph-layout">
        <div
          class="characters"
          role="group"
          aria-label="Choose a character"
          onKeyDown={(event) => {
            const grid = event.currentTarget;
            const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
            const shift = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: cols, ArrowUp: -cols }[event.key];
            const next = characters.indexOf(glyph()) + (shift ?? 0);
            if (shift && characters[next]) {
              event.preventDefault();
              setGlyph(characters[next]);
              (grid.children[next] as HTMLButtonElement).focus();
            }
          }}
        >
          {characters.map((char) => (
            <button
              aria-pressed={glyph() === char ? "true" : "false"}
              tabindex={glyph() === char ? 0 : -1}
              onClick={() => setGlyph(char)}
            >
              {char}
            </button>
          ))}
        </div>
        <div class="details">
          {slopes.map((name) => (
            <div class="glyph-view">
              <small>{name}</small>
              <div class="letter" style={sampleStyle(name)}>
                {glyph()}
              </div>
              <div class="context" style={sampleStyle(name)}>
                {word()}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function App() {
  const isThemes = () => ["#themes", "#install"].includes(location.hash);
  const [themes, setThemes] = createSignal(isThemes());
  const navigate = () => {
    setThemes(isThemes());
    requestAnimationFrame(() => {
      if (location.hash === "#install") document.getElementById("install")?.scrollIntoView();
      else if (["#font", "#themes", "#top", ""].includes(location.hash)) window.scrollTo(0, 0);
    });
  };
  window.addEventListener("hashchange", navigate);
  onCleanup(() => window.removeEventListener("hashchange", navigate));
  const [dark, setDark] = createSignal(false);
  const [error, setError] = createSignal("");
  const fail = (event: FontFaceSetLoadEvent) => {
    const names = event.fontfaces.map((face) => {
      const match = release.faces.find(
        (f) =>
          face.family === f.cssFamily &&
          face.style === (f.italic ? "italic" : "normal") &&
          String(f.weight) === face.weight,
      );
      return match ? match.width + " " + match.style : face.family;
    });
    setError("Could not load Dew Mono " + names.join(", ") + ". Try another face or reload.");
  };
  document.fonts.addEventListener("loadingerror", fail);
  onCleanup(() => document.fonts.removeEventListener("loadingerror", fail));
  return (
    <>
      <Header
        themes={themes()}
        dark={dark()}
        toggle={() => {
          document.documentElement.classList.toggle("dark", !dark());
          setDark(!dark());
        }}
      />
      <Show when={previews.length}>
        <aside>
          Local preview · {previews.join(", ")}.{" "}
          {(release.download || release.nerdDownload) && "Downloads contain the packaged release."}
        </aside>
      </Show>
      <Show when={error()}>
        <aside role="alert">{error()}</aside>
      </Show>
      <main>
        <div id="font" hidden={themes()}>
          <Hero dark={dark()} />
          <div class="wrap">
            <Playground />
            <Widths />
            <Glyphs />
            <section id="release">
              <div class="tool-row">
                <h2>
                  <i>//</i> Dew Mono v{release.version}
                </h2>
                <Download />
              </div>
              <p>
                Choose <strong>Standard</strong> for the original symbol widths or <strong>Nerd</strong> for
                terminal icons and single-cell symbols. You can install both editions side by side.
              </p>
              <p>
                Each ZIP includes 40 fonts. Choose Dew Mono or Dew Mono Nerd for slanted italics. Choose the
                Cursive family in either edition for handwritten italics.
              </p>
              <div class="notes">
                {release.notes.map((note) => (
                  <a href={note.url} target="_blank" rel="noopener">
                    {note.file === "INSTALL.md" ? "Installation" : note.file.split(".")[0] + " license"}{" "}
                    <Icon name="external" size={14} />
                  </a>
                ))}
              </div>
            </section>
          </div>
        </div>
        <Show when={themes()}>
          <Themes />
        </Show>
      </main>
      <footer>
        <div class="wrap">
          <span>Dew Mono · SIL Open Font License 1.1</span>
          <a href={themes() ? "#themes" : "#top"} onClick={() => window.scrollTo(0, 0)}>
            Back to top <Icon name="up" size={14} />
          </a>
        </div>
      </footer>
    </>
  );
}

const dispose = render(() => <App />, document.getElementById("app")!);
function close(event: PageTransitionEvent) {
  if (!event.persisted) dispose();
}
window.addEventListener("pagehide", close);
import.meta.hot?.dispose(() => {
  window.removeEventListener("pagehide", close);
  dispose();
});
