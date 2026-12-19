import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/lib/cbt-subject-pages.ts", import.meta.url), "utf8");
const slugs = [...source.matchAll(/slug:\s*"([^"]+)"/g)].map((match) => match[1]);
const subjects = [...source.matchAll(/subject:\s*"([^"]+)"/g)].map((match) => match[1]);
const seoTitles = [...source.matchAll(/seoTitle:\s*"([^"]+)"/g)].map((match) => match[1]);
const seoDescriptions = [...source.matchAll(/seoDescription:\s*"([^"]+)"/g)].map((match) => match[1]);

test("all eleven CBT subject guides have unique routes and useful topic content", () => {
  assert.equal(slugs.length, 11);
  assert.equal(subjects.length, 11);
  assert.equal(new Set(slugs).size, 11);
  assert.equal(new Set(subjects).size, 11);
  assert.equal(new Set(seoTitles).size, 11);
  assert.equal(seoDescriptions.length, 11);
  for (const description of seoDescriptions) assert.ok(description.length >= 90 && description.length <= 170);
  assert.equal((source.match(/seoTitle:/g) || []).length, 11);
  assert.equal((source.match(/seoDescription:/g) || []).length, 11);
  assert.equal((source.match(/topics:\s*\[/g) || []).length, 11);
  assert.equal((source.match(/studyTip:/g) || []).length, 11);
  assert.equal((source.match(/faqs:\s*\[/g) || []).length, 11);
});

test("every CBT subject guide is included in the public sitemap", () => {
  const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  for (const slug of slugs) {
    assert.ok(sitemap.includes(`/cbt/${slug}</loc>`), `Missing sitemap entry for ${slug}`);
  }
});
