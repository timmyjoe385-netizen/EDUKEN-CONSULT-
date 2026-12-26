import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const here=dirname(fileURLToPath(import.meta.url));
const source=readFileSync(resolve(here,"../content/cbt/staging/2026-12-20/crs-commerce-poa-draft-revisions-30.csv"),"utf8");
function parseCsv(s){const rows=[];let row=[],v="",q=false;for(let i=0;i<s.length;i++){const c=s[i];if(q){if(c==='"'&&s[i+1]==='"'){v+='"';i++;}else if(c==='"')q=false;else v+=c;}else if(c==='"')q=true;else if(c===","){row.push(v);v="";}else if(c==="\n"){row.push(v);rows.push(row);row=[];v="";}else if(c!=="\r")v+=c;}if(v||row.length){row.push(v);rows.push(row);}return rows;}
const parsed=parseCsv(source),header=parsed[0],rows=parsed.slice(1).map(r=>Object.fromEntries(header.map((k,i)=>[k,r[i]])));
test("exactly 30 candidates, ten per subject, with unique stems",()=>{assert.equal(rows.length,30);for(const s of ["Christian Religious Studies","Commerce","Principles of Accounts"])assert.equal(rows.filter(r=>r.subject===s).length,10);assert.equal(new Set(rows.map(r=>r.question_text.trim().toLowerCase())).size,30);});
test("each subject has the provisional 3 Medium / 5 Hard / 2 Very Hard split",()=>{for(const s of ["Christian Religious Studies","Commerce","Principles of Accounts"]){const a=rows.filter(r=>r.subject===s);for(const [d,n] of [["medium",3],["hard",5],["very_hard",2]])assert.equal(a.filter(r=>r.difficulty===d).length,n);}assert.ok(rows.every(r=>r.difficulty!=="easy"));});
test("every row retains four distinct options and a valid answer key",()=>{for(const r of rows){const opts=[r.option_A,r.option_B,r.option_C,r.option_D];assert.equal(new Set(opts).size,4);assert.ok(opts.every(Boolean));assert.ok(["A","B","C","D"].includes(r.correct_option));assert.ok(opts["ABCD".indexOf(r.correct_option)]);assert.ok(r.explanation.length>0);}});
test("the two CRS topic labels are corrected",()=>{const j=rows.find(r=>r.question_text.startsWith("Joseph's brothers"));const m=rows.find(r=>r.question_text.startsWith("Moses objects"));assert.equal(j.topic,"Joseph");assert.equal(j.subtopic,"Genesis 42–45");assert.equal(m.topic,"Moses' Call");assert.equal(m.subtopic,"Exodus 3–4");});
