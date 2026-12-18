import assert from "node:assert/strict";
import test from "node:test";
import { files } from "../src/samples.ts";
import { run } from "../src/terminal.ts";

test("diff reads current documents and resets independently", () => {
  const docs = { ...files, "main.ts": "first\nsecond", "main.py": files["main.py"] + "\n# edit" };
  const diff = () =>
    run("git diff", "Project", docs)
      .map((row) => row.text)
      .join("\n");
  assert.match(diff(), /main.ts\n- \/\/ First light/);
  assert.match(diff(), /\+ first\n\+ second/);
  assert.match(diff(), /main.py\n\+ # edit/);
  docs["main.ts"] = files["main.ts"];
  assert.doesNotMatch(diff(), /main.ts/);
  assert.match(diff(), /main.py/);
  assert.match(run("git diff", "Project", files)[0].text, /No changes/);
});

test("commands have exact names and a session", () => {
  for (const command of ["tree && logs", "logs", "<script>", "git diff --stat"]) {
    assert.match(run(command, "Project", files)[0].text, /Unknown command/);
  }
  assert.match(run("tree", "Logs", files)[0].text, /Unknown command/);
  assert.match(run("logs", "Logs", files)[0].text, /INFO/);
  assert.deepEqual(run("clear", "Logs", files), []);
  assert.match(run("help", "Project", files)[0].text, /git diff/);
});
