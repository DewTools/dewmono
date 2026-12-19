import assert from "node:assert/strict";
import { test } from "node:test";
import { hash } from "../scripts/family.ts";
import { verifyDownloads } from "../scripts/installers.ts";

const base = "https://example.test/";
const version = "1.2.3";
const names = [
  "dewmono-linux-amd64",
  "dewmono-linux-arm64",
  "dewmono-darwin-amd64",
  "dewmono-darwin-arm64",
  "install",
  "dewmono-1.2.3.tgz",
];
const sums = names.map((name) => hash(Buffer.from(name)) + "  " + name).join("\n");
function downloads(options: { bad?: string; npm?: boolean; private?: boolean } = {}): typeof fetch {
  return async (url) => {
    const name = String(url).split("/").pop()!;
    if (options.private || (!options.npm && !String(url).startsWith(base)))
      return new Response("", { status: 404 });
    if (name === "SHA256SUMS") return new Response(sums);
    if (name === "latest") return Response.json({ version });
    return new Response(name === options.bad ? "wrong" : name);
  };
}

test("advertise only verified releases and the matching npm package", async () => {
  assert.equal(await verifyDownloads(base, version, downloads({ private: true })), null);
  await assert.rejects(verifyDownloads(base, version, downloads({ bad: names[0] })), /Checksum mismatch/);
  const github = await verifyDownloads(base, version, downloads());
  assert.equal(github?.spec, "https://mono.dew.tools/dewmono-1.2.3.tgz");
  assert.equal(github?.install.toString(), "install");
  assert.equal((await verifyDownloads(base, version, downloads({ npm: true })))?.spec, "dewmono");
});
