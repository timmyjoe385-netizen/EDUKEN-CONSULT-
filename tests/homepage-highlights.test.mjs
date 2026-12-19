import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_HOMEPAGE_HIGHLIGHTS, normalizeHomepageHighlights } from "../supabase/functions/eduken-api/homepage-highlights.mjs";

test("homepage highlights fall back to grounded static defaults", () => {
  assert.deepEqual(normalizeHomepageHighlights(null), DEFAULT_HOMEPAGE_HIGHLIGHTS);
  assert.equal(normalizeHomepageHighlights({}).items.length, 3);
});

test("homepage highlights accept only three bounded text cards and strip markup delimiters", () => {
  const result = normalizeHomepageHighlights({
    eyebrow: "  EDUKEN <b>AT A GLANCE</b>  ",
    title: " A safer student journey ",
    note: " Snapshot only ",
    items: [
      { value: " 12+ ", label: " Subject areas ", detail: " A useful detail " },
      { value: "<script>alert(1)</script>", label: "B".repeat(80), detail: "D".repeat(180) },
      { value: "", label: "", detail: "" },
      { value: "ignored", label: "ignored", detail: "ignored" },
    ],
  });

  assert.equal(result.eyebrow, "EDUKEN bAT A GLANCE/b");
  assert.equal(result.title, "A safer student journey");
  assert.equal(result.items.length, 3);
  assert.equal(result.items[0].value, "12+");
  assert.equal(result.items[1].value, "scriptalert(1)/script");
  assert.equal(result.items[1].label.length, 48);
  assert.equal(result.items[1].detail.length, 110);
  assert.equal(result.items[2].value, "10");
  assert.equal(result.items[2].label, "Student support pathways");
});
