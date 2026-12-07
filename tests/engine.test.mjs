import { strict as assert } from "node:assert";
import { test } from "node:test";
import { configFrom, defaults, makeProject } from "../js/language-generator.js";
import { editableForm, readForm } from "../js/phonology.js";
import { transform } from "../js/sound-change.js";
import { advance } from "../js/generation-engine.js";
import { forkRegion } from "../js/dialect-engine.js";
import { treeModel } from "../js/family-tree.js";
import { traceWord } from "../js/word-history.js";
import { compareLexicons } from "../js/language-comparison.js";
import { experimentSource, reproduce } from "../js/experiment-engine.js";
import { exampleProject } from "../js/overview.js";
import { readProject } from "../js/project-format.js";

const config = options => configFrom(new Map(Object.entries({...defaults,...options})));
const replace = {id:"k-to-h",kind:"replace",from:"k",to:"h",environment:"intervocalic",probability:1,start:1};
function singleWord() {
  const project = makeProject(config({size:1,patterns:"CV"}),"fixture",0);
  project.snapshots[0].words[0].syllables = [["k","a"],["k","a"]];
  project.rates = {sound:1,semantic:0,replacement:0,intensity:1};
  return project;
}

test("generates valid tokens and syllables at a thousand-word scale", () => {
  const language = config({size:1000,patterns:"V CV CCV CVCC"});
  const a = makeProject(language,"a",0).snapshots[0].words;
  const b = makeProject(language,"b",0).snapshots[0].words;
  assert.deepEqual(a,b);
  assert.equal(new Set(a.map(word=>word.id)).size,1000);
  for (const word of a) assert.deepEqual(readForm(editableForm(word.syllables),language),word.syllables);
  assert.throws(()=>config({patterns:"CVCC",clusters:""}),/cluster/);
});

test("matches context across syllable boundaries and never empties a word", () => {
  const original=[["k","a"],["k","a"]];
  assert.deepEqual(transform(original,replace,new Set(["a"]),()=>0,1),[["k","a"],["h","a"]]);
  assert.deepEqual(original,[["k","a"],["k","a"]]);
  const vowel=[["a"]];
  assert.equal(transform(vowel,{kind:"final-vowel"},new Set(["a"]),()=>0,1),vowel);
  assert.deepEqual(transform([["p","r","a"],["t","a"]],{kind:"cluster"},new Set(["a"]),()=>0,1),
    [["p","a"],["t","a"]]);
});

test("preserves the original and follows related meaning transitions", () => {
  const project=singleWord();
  project.rates.semantic=1;
  project.rules=[{...replace,start:2}];
  const next=advance(project,3);
  const path=traceWord(next,next.snapshots.at(-1),"w1");
  assert.deepEqual(path.map(row=>row.word.meaning),["stone","rock","mountain","sacred mountain"]);
  assert.equal(path[1].events.some(event=>event.kind==="Sound"),false);
  assert.match(path[2].events.find(event=>event.kind==="Sound").detail,/k → h · Between vowels/);
  assert.deepEqual(project.snapshots[0].words[0].syllables,[["k","a"],["k","a"]]);
});

test("uses a recorded split for ancestry and borrows from the previous generation", () => {
  let project=forkRegion(singleWord(),"r1","North");
  project.regions=project.regions.map(region=>region.id==="r1" ? {...region,sound:0} : region);
  project.rules=[replace];
  project=advance(project,1);
  assert.equal(project.snapshots.at(-1).daughter,true);
  assert.equal(treeModel(project,"r2:1").nodes.find(node=>node.snapshot.id==="r2:0").parent,"r1:0");
  project.regions=project.regions.map(region=>region.id==="r1" ?
    {...region,isolation:0,contact:1,contactWith:"r2"} : region);
  const next=advance(project,1);
  const original=next.snapshots.find(node=>node.id==="r1:2");
  assert.match(original.events[0].detail,/from North/);
  assert.equal(compareLexicons(original,next.snapshots.at(-1)).percent,100);
});

test("reproduces a seeded experiment from its preserved parent vocabulary", () => {
  const project=singleWord();
  project.rules=[replace];
  const source=experimentSource(project,{name:"Test",seed:"trial",generations:10,populations:3,
    isolation:.6,contact:.2,rates:{sound:1,semantic:.4,replacement:.2,intensity:1}});
  const first=reproduce(source);
  assert.deepEqual(first,reproduce(source));
  assert.equal(first.snapshots.at(-1).generation,10);
  assert.equal(project.snapshots.length,1);
});

test("round-trips actual history and rejects malformed ancestry and original words", () => {
  const project=exampleProject();
  const encode=()=>JSON.stringify({format:"linguo",version:1,project});
  const restored=readProject(encode());
  assert.deepEqual(restored.snapshots,project.snapshots);
  assert.notEqual(restored.id,project.id);
  const node=project.snapshots.at(-1);
  const parent=node.parentId;
  node.parentId=node.id;
  assert.throws(()=>readProject(encode()),/snapshot continuation/);
  node.parentId=parent;
  project.snapshots[0].words[0].syllables=[["p","p"]];
  assert.throws(()=>readProject(encode()),/allowed syllable pattern/);
});
