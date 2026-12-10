import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/StudentCertificates.tsx", import.meta.url), "utf8");
const loadStart = source.indexOf("  async function load() {");
const loadEnd = source.indexOf("\n\n  useEffect", loadStart);
const load = source.slice(loadStart, loadEnd);

test("certificate records load independently from optional recognition panels", () => {
  assert.ok(loadStart >= 0 && loadEnd > loadStart, "certificate load function exists");
  assert.match(load, /Promise\.allSettled\(/);
  assert.doesNotMatch(load, /Promise\.all\(/);
  assert.match(load, /profileResult\.status === "fulfilled"/);
  assert.match(load, /certificateResult\.status === "fulfilled"/);
  assert.match(load, /noticeResult\.status === "fulfilled"/);
  assert.match(load, /championResult\.status === "fulfilled"/);
  assert.match(load, /optionalFailures\.length/);
  assert.match(load, /coreFailures\.length/);
});
