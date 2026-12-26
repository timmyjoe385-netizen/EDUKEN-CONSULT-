import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const csvPath = new URL("../content/cbt/staging/2026-12-26/english-hard-very-hard-batch-27.csv", import.meta.url);
const REQUIRED = ["exam_type","subject","topic","subtopic","question_text","option_A","option_B","option_C","option_D","correct_option","explanation","difficulty","source_type","source_name","source_year","provenance_notes","licensing_notes"];
const LETTERS = ["A","B","C","D"];

function parseCsv(input) {
  const rows=[]; let row=[], cell="", quoted=false;
  for(let i=0;i<input.length;i++) {
    const c=input[i];
    if(c === '"' && quoted && input[i+1] === '"') { cell+='"'; i++; }
    else if(c === '"') quoted=!quoted;
    else if(c === ',' && !quoted) { row.push(cell); cell=""; }
    else if((c === "\n" || c === "\r") && !quoted) {
      if(c === "\r" && input[i+1] === "\n") i++;
      row.push(cell); if(row.some(v=>v.trim())) rows.push(row); row=[]; cell="";
    } else cell+=c;
  }
  row.push(cell); if(row.some(v=>v.trim())) rows.push(row);
  const headers=rows[0].map(v=>v.trim());
  return rows.slice(1).map(values=>Object.fromEntries(headers.map((h,i)=>[h,(values[i]||"").trim()])));
}
const normalize = value => String(value||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");

const rows=parseCsv(await readFile(csvPath,"utf8"));

test("English original batch has 27 rows with the intended Hard/Very Hard split",()=>{
  assert.equal(rows.length,27);
  assert.equal(rows.filter(q=>q.difficulty==="hard").length,15);
  assert.equal(rows.filter(q=>q.difficulty==="very_hard").length,12);
});

test("all rows have complete metadata, distinct options and valid answer keys",()=>{
  for(const [i,q] of rows.entries()) {
    for(const field of REQUIRED) assert.ok(q[field],`row ${i+2}: missing ${field}`);
    assert.equal(q.exam_type,"JAMB");
    assert.equal(q.subject,"Use of English");
    assert.ok(LETTERS.includes(q.correct_option),`row ${i+2}: invalid key`);
    const options=LETTERS.map(letter=>normalize(q["option_"+letter]));
    assert.equal(new Set(options).size,4,`row ${i+2}: options must be distinct`);
    assert.ok(q.explanation.length>=20,`row ${i+2}: explanation too short`);
    assert.ok(["hard","very_hard"].includes(q.difficulty));
    assert.equal(q.source_type,"original");
    assert.match(q.provenance_notes,/newly authored|original/i);
    assert.match(q.licensing_notes,/original/i);
  }
});

test("answer positions and topic coverage are not excessively concentrated",()=>{
  const counts=Object.fromEntries(LETTERS.map(letter=>[letter,rows.filter(q=>q.correct_option===letter).length]));
  for(const letter of LETTERS) assert.ok(counts[letter]>=4 && counts[letter]<=9,`${letter} answer count: ${counts[letter]}`);
  assert.ok(new Set(rows.map(q=>q.topic)).size>=5);
});

test("the batch has no exact repeated question stems",()=>{
  const stems=rows.map(q=>normalize(q.question_text));
  assert.equal(new Set(stems).size,stems.length);
});
