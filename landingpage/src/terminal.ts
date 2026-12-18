import { diffLines } from "diff";
import { files, names } from "./samples.ts";

export type Session = "Project" | "Logs";
export type Row = { text: string; tone?: "command" | "add" | "remove" | "folder" | "muted" | "accent" };
export function run(command: string, session: Session, docs: typeof files): Row[] {
  const project = session === "Project";
  if (command === "help") return [{ text: (project ? "tree   git diff" : "logs") + "   help   clear" }];
  if (command === "clear") return [];
  if (project && command === "tree")
    return [
      { text: "dew-mono", tone: "folder" },
      { text: "├── src", tone: "folder" },
      ...names.map((file, i) => ({ text: "│   " + (i === names.length - 1 ? "└── " : "├── ") + file })),
      { text: "├── LICENSE" },
      { text: "└── README.md" },
      { text: "" },
      { text: "1 directory, 6 files", tone: "muted" },
    ];
  if (!project && command === "logs")
    return [
      { text: "06:01:14  INFO   Sunrise detected" },
      { text: "06:03:02  INFO   Reading sensor 01" },
      { text: "06:03:03  WARN   minimum -> 8°C", tone: "accent" },
      { text: "06:03:08  INFO   Sampling complete" },
      { text: "06:04:00  OK     3 records saved", tone: "add" },
    ];
  if (project && command === "git diff") {
    const rows: Row[] = [];
    for (const file of names) {
      if (files[file] === docs[file]) continue;
      rows.push({ text: "diff -- src/" + file, tone: "folder" });
      const changes = diffLines(files[file], docs[file], { timeout: 100, ignoreNewlineAtEof: true });
      if (!changes) return [{ text: "Too many changes to compare.", tone: "remove" }];
      for (const change of changes) {
        if (!change.added && !change.removed) continue;
        for (const line of change.value.replace(/\n$/, "").split("\n")) {
          rows.push({ text: (change.added ? "+ " : "- ") + line, tone: change.added ? "add" : "remove" });
        }
      }
    }
    return rows.length ? rows : [{ text: "No changes. Edit a file first.", tone: "muted" }];
  }
  return [{ text: "Unknown command. Type help.", tone: "remove" }];
}
