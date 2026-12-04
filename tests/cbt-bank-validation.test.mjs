import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, validateNewSubjectBank } from "../scripts/cbt-bank-validation.mjs";

const headers="subject,topic,question_text,option_A,option_B,option_C,option_D,correct_option,explanation,difficulty,source_type,source_name,source_year,provenance_notes,licensing_notes";
test("CSV parser preserves quoted commas and escaped quotes",()=>{
  const rows=parseCsv(headers+String.fromCharCode(10)+'Commerce,Trade,"What is trade, in simple terms?",A,B,C,D,A,"Trade is the exchange of goods and services.",easy,original,"EDUKEN original practice bank",,"Original question written for EDUKEN.","Original EDUKEN-authored practice content; no copied past-question text."');
  assert.equal(rows[0].question_text,"What is trade, in simple terms?");
});
test("a complete balanced 600-question bank passes structural and duplication gates",()=>{
  const rows=[];
  for(const subject of ["Christian Religious Studies","Commerce","Principles of Accounts"]){
    for(let i=0;i<200;i++)rows.push({subject,topic:"Topic "+(i%30),question_text:"Identify the accounting treatment for transaction code"+i+" when business case"+(i*7)+" occurs.",option_A:"Option A "+i,option_B:"Option B "+i,option_C:"Option C "+i,option_D:"Option D "+i,correct_option:["A","B","C","D"][i%4],explanation:"This explanation gives the reason for the correct response "+i+".",difficulty:i<10?"easy":i<50?"medium":i<160?"hard":"very_hard",source_type:"original",source_name:"EDUKEN original practice bank",source_year:"",provenance_notes:"Original question written for EDUKEN.",licensing_notes:"Original EDUKEN-authored practice content; no copied past-question text."});
  }
  const report=validateNewSubjectBank(rows);
  assert.equal(report.valid,true,JSON.stringify(report.errors.slice(0,10)));
  assert.deepEqual(report.counts,{"Christian Religious Studies":200,"Commerce":200,"Principles of Accounts":200});
});
test("new-subject QA rejects missing explanations, repeated options and non-original sources",()=>{
  const rows=[];
  for(const subject of ["Christian Religious Studies","Commerce","Principles of Accounts"]){
    for(let i=0;i<200;i++)rows.push({subject,topic:"Topic "+(i%30),question_text:"Identify the accounting treatment for transaction code"+i+" when business case"+(i*7)+" occurs.",option_A:"Option A "+i,option_B:"Option B "+i,option_C:"Option C "+i,option_D:"Option D "+i,correct_option:["A","B","C","D"][i%4],explanation:"This explanation gives the reason for the correct response "+i+".",difficulty:i<10?"easy":i<50?"medium":i<160?"hard":"very_hard",source_type:"original",source_name:"EDUKEN original practice bank",source_year:"",provenance_notes:"Original question written for EDUKEN.",licensing_notes:"Original EDUKEN-authored practice content; no copied past-question text."});
  }
  rows[0].explanation="";
  rows[1].option_D=rows[1].option_C;
  rows[2].source_type="past_question";
  const report=validateNewSubjectBank(rows);
  assert.equal(report.valid,false);
  assert.ok(report.errors.some(x=>x.code==="missing_field"));
  assert.ok(report.errors.some(x=>x.code==="options_not_four_distinct"));
  assert.ok(report.errors.some(x=>x.code==="non_original_source"));
});

test("the bank QA rejects a subject batch that misses the approved 5/20/55/20 split",()=>{
  const rows=[];
  for(const subject of ["Christian Religious Studies","Commerce","Principles of Accounts"]){
    for(let i=0;i<200;i++)rows.push({subject,topic:"Topic "+(i%30),question_text:"Evaluate the accounting treatment for transaction reference "+subject+i+" in business case "+(i*11)+".",option_A:"Option A "+i,option_B:"Option B "+i,option_C:"Option C "+i,option_D:"Option D "+i,correct_option:["A","B","C","D"][i%4],explanation:"This explanation gives the reason for the correct response "+i+".",difficulty:i<10?"easy":i<50?"medium":i<160?"hard":"very_hard",source_type:"original",source_name:"EDUKEN original practice bank",source_year:"",provenance_notes:"Original question written for EDUKEN.",licensing_notes:"Original EDUKEN-authored practice content; no copied past-question text."});
  }
  rows[0].difficulty="medium";
  const report=validateNewSubjectBank(rows);
  assert.equal(report.valid,false);
  assert.ok(report.errors.some(x=>x.code==="wrong_difficulty_distribution"));
});
