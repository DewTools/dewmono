import { createSignal, createEffect, onSettled, For, Show } from "solid-js";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { syntaxHighlighting, HighlightStyle } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { javascript } from "@codemirror/lang-javascript";
import { go } from "@codemirror/lang-go";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import {
  NativeSelect,
  SizeControl,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "./components/ui/controls";
import { files, names, type FileName } from "./samples";
import { run, type Session, type Row } from "./terminal";
import { family, sampleStyle, widths } from "./specimen";
import { Icon } from "./icons";

const languages = {
  "main.ts": javascript({ typescript: true }),
  "main.py": python(),
  "main.rs": rust(),
  "main.go": go(),
};
const highlighting = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.comment, class: "comment" },
    { tag: [tags.keyword, tags.modifier], class: "keyword" },
    { tag: [tags.typeName, tags.className, tags.number, tags.bool], class: "literal" },
    { tag: [tags.function(tags.variableName), tags.definition(tags.variableName)], class: "definition" },
    { tag: [tags.string, tags.regexp], class: "string" },
    { tag: tags.operator, class: "operator" },
  ]),
);

function Editor(props: {
  name: FileName;
  font: string;
  active: boolean;
  docs: typeof files;
  views: Map<FileName, EditorView>;
}) {
  let host!: HTMLDivElement;
  let view: EditorView;
  onSettled(() => {
    const file = props.name;
    view = new EditorView({
      parent: host,
      doc: props.docs[file],
      extensions: [
        lineNumbers(),
        history(),
        highlightActiveLine(),
        highlighting,
        languages[file],
        EditorState.tabSize.of(2),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.contentAttributes.of({ "aria-label": "Edit " + file, spellcheck: "false" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) props.docs[file] = update.state.doc.toString();
        }),
      ],
    });
    props.views.set(file, view);
    return () => {
      view.destroy();
      props.views.delete(file);
    };
  });
  createEffect(
    () => props.active && props.font,
    (font) => {
      if (!font) return;
      let current = true;
      void document.fonts.load(font).then(
        () => {
          if (current) view?.requestMeasure();
        },
        () => {},
      );
      return () => {
        current = false;
      };
    },
  );
  return <div class="editor-host" ref={host} />;
}

function Console(props: { name: Session; docs: typeof files; clear: (clear: () => void) => void }) {
  const commands: string[] = [];
  let pos = 0,
    draft = "";
  let output!: HTMLDivElement;
  let input!: HTMLInputElement;
  const [lines, setLines] = createSignal<Row[]>([]);
  const [value, setValue] = createSignal("");
  const clear = () => setLines([]);
  function print(command: string) {
    if (command === "clear") return clear();
    setLines((old) => [
      ...old,
      { text: command, tone: "command" as const },
      ...run(command, props.name, props.docs),
    ]);
    requestAnimationFrame(() => {
      if (output) output.scrollTop = output.scrollHeight;
    });
  }
  onSettled(() => {
    props.clear(clear);
    print(props.name === "Project" ? "tree" : "logs");
  });
  function previous(direction: number) {
    if (pos === commands.length) draft = value();
    pos = Math.max(0, Math.min(commands.length, pos + direction));
    setValue(commands[pos] ?? draft);
    requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
  }
  return (
    <div
      class="console-body"
      ref={output}
      onClick={() => {
        if (!window.getSelection()?.toString()) input.focus();
      }}
    >
      <div role="log" aria-label={props.name + " output"}>
        <For each={lines()}>
          {(line) => (
            <div class={"row " + (line.tone ?? "")}>
              <Show when={line.tone === "command"}>
                <span class="prompt">
                  ~/dew-mono <b>❯</b>{" "}
                </span>
              </Show>
              <span>{line.text}</span>
            </div>
          )}
        </For>
      </div>
      <form
        class="command-line"
        onSubmit={(event) => {
          event.preventDefault();
          const command = value().trim();
          if (!command) return;
          commands.push(command);
          pos = commands.length;
          draft = "";
          setValue("");
          print(command);
        }}
      >
        <span class="prompt">
          ~/dew-mono <b>❯</b>{" "}
        </span>
        <span class="entry">
          <input
            aria-label={props.name + " command"}
            ref={input}
            autocomplete="off"
            spellcheck={false}
            autocapitalize="off"
            value={value()}
            onInput={(e) => setValue(e.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                previous(event.key === "ArrowUp" ? -1 : 1);
              }
            }}
          />
          <Show when={!value()}>
            <span class="block-caret" />
          </Show>
        </span>
      </form>
    </div>
  );
}

export default function Playground() {
  const [width, setWidth] = createSignal("Normal");
  const [comments, setComments] = createSignal<"Italic" | "Cursive">("Italic");
  const [size, setSize] = createSignal(16);
  const [healing, setHealing] = createSignal(true);
  const [ligatures, setLigatures] = createSignal(true);
  const [file, setFile] = createSignal<FileName>(names[0]);
  const [session, setSession] = createSignal<Session>("Project");
  const docs = { ...files };
  const views = new Map<FileName, EditorView>();
  const clear = new Map<Session, () => void>();
  const sessions = ["Project", "Logs"] as const;
  function reset() {
    const view = views.get(file());
    if (!view) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: files[file()] },
      selection: { anchor: 0 },
      scrollIntoView: true,
    });
    view.focus();
  }
  return (
    <section id="playground" aria-label="Playground">
      <div class="tool-row">
        <h2>
          <i aria-hidden="true">//</i> Playground
        </h2>
        <div class="tools">
          <NativeSelect
            aria-label="Width"
            value={width()}
            onChange={(event) => setWidth(event.currentTarget.value)}
          >
            {widths.map((f) => (
              <option value={f.width}>{f.width}</option>
            ))}
          </NativeSelect>
          <SizeControl value={size()} change={setSize} />
          <div class="comment-style">
            Comments
            <div class="segmented" role="group" aria-label="Comment style">
              {(["Italic", "Cursive"] as const).map((name) => (
                <button
                  aria-pressed={comments() === name ? "true" : "false"}
                  style={sampleStyle(name)}
                  onClick={() => setComments(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <Switch
            hint="Show code ligatures such as -> (calt)"
            value={ligatures()}
            change={setLigatures}
            label="Ligatures"
          />
          <Switch
            hint="Adjust adjacent letters in words such as minimum (TXTR)"
            value={healing()}
            change={setHealing}
            label="Healing"
          />
        </div>
      </div>
      <div
        class="workbench"
        style={{
          "--family": family(width()),
          "--comments": family(width(), comments()),
          "--size": size() + "px",
          "--features": `"TXTR" ${Number(healing())}, "calt" ${Number(ligatures())}`,
        }}
      >
        <Tabs
          class="pane editor"
          value={file()}
          onValueChange={(name) => {
            if (name) setFile(name as FileName);
          }}
        >
          <div class="pane-head">
            <TabsList aria-label="Files">
              {names.map((name) => (
                <TabsTrigger value={name}>{name}</TabsTrigger>
              ))}
            </TabsList>
            <button class="icon" aria-label="Reset active file" title="Reset active file" onClick={reset}>
              <Icon name="reset" size={16} />
            </button>
          </div>
          {names.map((name) => (
            <TabsContent value={name} keepMounted>
              <Editor
                name={name}
                active={file() === name}
                docs={docs}
                views={views}
                font={size() + "px Dew" + width()}
              />
            </TabsContent>
          ))}
        </Tabs>
        <Tabs
          class="pane terminal"
          value={session()}
          onValueChange={(name) => {
            if (name) setSession(name as Session);
          }}
        >
          <div class="pane-head">
            <Icon name="terminal" size={19} />
            <TabsList aria-label="Terminals">
              {sessions.map((name) => (
                <TabsTrigger value={name}>{name}</TabsTrigger>
              ))}
            </TabsList>
            <button
              class="icon"
              aria-label="Clear terminal"
              title="Clear terminal"
              onClick={() => clear.get(session())?.()}
            >
              <Icon name="clear" size={17} />
            </button>
          </div>
          {sessions.map((name) => (
            <TabsContent value={name} keepMounted>
              <Console name={name} docs={docs} clear={(fn) => clear.set(name, fn)} />
            </TabsContent>
          ))}
          <p class="hint">
            Try <kbd>{session() === "Project" ? "git diff" : "logs"}</kbd> or <kbd>help</kbd>
          </p>
        </Tabs>
      </div>
    </section>
  );
}
