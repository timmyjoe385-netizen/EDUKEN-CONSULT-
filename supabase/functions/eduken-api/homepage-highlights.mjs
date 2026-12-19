export const DEFAULT_HOMEPAGE_HIGHLIGHTS = {
  eyebrow: "EDUKEN COMMUNITY",
  title: "A clearer path to your next opportunity.",
  note: "Illustrative community highlights, not live counters. Figures are updated occasionally.",
  items: [
    {
      value: "11",
      label: "UTME subject areas",
      detail: "Practice and revision across the subjects EDUKEN supports.",
    },
    {
      value: "180",
      label: "Questions in a full mock",
      detail: "A full-length UTME-style practice session.",
    },
    {
      value: "12",
      label: "Ways to explore EDUKEN",
      detail: "From CBT and admissions to scholarships, jobs and other services.",
    },
  ],
};

const cleanText = (value, fallback, maxLength) => {
  if (typeof value !== "string") return fallback;
  const cleaned = value
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
  return cleaned || fallback;
};

export function normalizeHomepageHighlights(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const items = Array.isArray(source.items) ? source.items : [];

  return {
    eyebrow: cleanText(source.eyebrow, DEFAULT_HOMEPAGE_HIGHLIGHTS.eyebrow, 36),
    title: cleanText(source.title, DEFAULT_HOMEPAGE_HIGHLIGHTS.title, 84),
    note: cleanText(source.note, DEFAULT_HOMEPAGE_HIGHLIGHTS.note, 140),
    items: DEFAULT_HOMEPAGE_HIGHLIGHTS.items.map((fallback, index) => {
      const item = items[index] && typeof items[index] === "object" && !Array.isArray(items[index])
        ? items[index]
        : {};
      return {
        value: cleanText(item.value, fallback.value, 18),
        label: cleanText(item.label, fallback.label, 48),
        detail: cleanText(item.detail, fallback.detail, 110),
      };
    }),
  };
}
