import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CBT_SUBJECT_PAGES } from "../src/lib/cbt-subject-pages.ts";

test("all eleven CBT subject guides have unique routes and useful topic content", () => {
  assert.equal(CBT_SUBJECT_PAGES.length, 11);
  const slugs = CBT_SUBJECT_PAGES.map((page) => page.slug);
  const subjects = CBT_SUBJECT_PAGES.map((page) => page.subject);
  assert.equal(new Set(slugs).size, 11);
  assert.equal(new Set(subjects).size, 11);

  for (const page of CBT_SUBJECT_PAGES) {
    assert.match(page.slug, /^[a-z0-9-]+$/);
    assert.ok(page.seoTitle.includes("EDUKEN CONSULT"));
    assert.ok(page.seoDescription.length >= 90 && page.seoDescription.length <= 170);
    assert.ok(page.intro.length >= 120);
    assert.ok(page.topics.length >= 6);
    assert.ok(page.studyTip.length >= 80);
    assert.equal(page.faqs.length, 3);
  }
});

test("every CBT subject guide is included in the public sitemap", () => {
  const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  for (const page of CBT_SUBJECT_PAGES) {
    assert.ok(sitemap.includes(`/cbt/${page.slug}</loc>`), `Missing sitemap entry for ${page.slug}`);
  }
});
