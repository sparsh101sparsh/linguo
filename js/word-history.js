import { latestSnapshots, snapshotLabel } from "./dialect-engine.js";
import { pronunciation, spelling } from "./phonology.js";
import { relatedConcepts, semanticIndex } from "./semantic-drift.js";
import { choose, el, empty, field, link, table } from "./utilities.js";
import { pagedWords } from "./vocabulary.js";

export const wordRef = (snapshotId,wordId) => snapshotId + "~" + wordId;

export function ancestry(project, start) {
  const nodes = new Map(project.snapshots.map(snapshot => [snapshot.id,snapshot]));
  const path = [];
  for (let current = start; current; current = nodes.get(current.parentId)) path.push(current);
  return path.reverse();
}

export function traceWord(project, snapshot, wordId) {
  const index = project.snapshots[0].words.findIndex(word => word.id === wordId);
  if (index < 0) return [];
  return ancestry(project,snapshot).map(current => ({
    snapshot:current, word:current.words[index],
    events:current.events.filter(event => event.wordId === wordId),
  }));
}

function detail(project, snapshot, wordId) {
  const path = traceWord(project,snapshot,wordId);
  const first = path[0].word, current = path.at(-1).word;
  const related = relatedConcepts(semanticIndex(project.semanticRules),current.meaning);
  const descendants = [...latestSnapshots(project.snapshots).values()].filter(candidate =>
    candidate.regionId !== snapshot.regionId && ancestry(project,candidate).some(node=>node.id === snapshot.id));
  const index = snapshot.words.indexOf(current);
  const versions = table(["Generation", "Pronunciation", "Meaning", "Changes"], path.map(({snapshot:node,word,events}) =>
    [snapshotLabel(project,node), pronunciation(word.syllables), word.meaning,
      events.length ? el("ul",{},events.map(event=>el("li",{},event.detail))) : "—"]));
  return el("div",{},el("h2",{},spelling(current.syllables)),
    table(["Property","Original","Selected"],[
      ["Pronunciation",pronunciation(first.syllables),pronunciation(current.syllables)],
      ["Meaning",first.original,current.meaning],["Root ID",first.root,current.root],
    ]),
    related.length ? el("p",{class:"muted"},"Related concepts from configured rules · " +
      related.map(rule=>rule.to+" ("+rule.kind+")").join(", ")) : null,
    versions, descendants.length ? el("div",{},el("h2",{},"Daughter word forms"),
      table(["Snapshot","Form","Relationship"],descendants.map(node=>{
        const word = node.words[index];
        return [
          link(snapshotLabel(project,node),"words",wordRef(node.id,word.id)),
          pronunciation(word.syllables),
          word.root === current.root ? "Shared tracked root" : "Same tracked slot, different root",
        ];
      }))) : null);
}

export function wordsView(ctx, item) {
  const project = ctx.project;
  const heading = el("h1",{},"Word Explorer");
  if (!project) return el("section",{},heading,empty("Create a language to explore its words."));
  const [snapshotId,wordId] = item.split("~");
  const snapshot = project.snapshots.find(node=>node.id===snapshotId) || project.snapshots.at(-1);
  const select = choose("words-snapshot",project.snapshots.map(node=>[node.id,snapshotLabel(project,node)]),snapshot.id);
  select.addEventListener("change",()=>{ location.hash = "words/" + encodeURIComponent(wordId ?
    wordRef(select.value,wordId) : select.value); });
  const word = snapshot.words.find(candidate=>candidate.id===wordId);
  return el("section",{},heading,field("Word snapshot",select),
    word ? el("div",{},el("p",{},link("Back to words", "words",snapshot.id)),detail(project,snapshot,word.id)) :
      pagedWords(snapshot.words,row=>link("Trace "+row.id,"words",wordRef(snapshot.id,row.id))));
}
