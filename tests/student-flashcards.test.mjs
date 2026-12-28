import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const flashcards = readFileSync("src/StudentFlashcards.tsx", "utf8");
const progress = readFileSync("src/StudentProgress.tsx", "utf8");

assert.match(progress, /import StudentFlashcards from '\.\/StudentFlashcards'/);
assert.match(progress, /<StudentFlashcards mistakes=\{mistakes\} \/>/);
assert.match(flashcards, /mistakes\.filter\(item =>/);
assert.match(flashcards, /!item\.resolved_at/);
assert.match(flashcards, /question_snapshot\?\.prompt/);
assert.match(flashcards, /question_snapshot\?\.correctOption/);
assert.match(flashcards, /Reveal answer/);
assert.match(flashcards, /Show question again/);
assert.match(flashcards, /current\.question_snapshot\.explanation/);
assert.match(flashcards, /Correct answers are shown only after you reveal them/);
assert.match(flashcards, /Previous/);
assert.match(flashcards, /Next card/);

console.log("EDUKEN student revision flashcard regression checks passed.");
