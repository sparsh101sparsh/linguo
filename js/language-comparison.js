import { snapshotLabel } from "./dialect-engine.js";
import { formKey, pronunciation } from "./phonology.js";
import { choose, el, empty, field, link, table } from "./utilities.js";
import { ancestry, wordRef } from "./word-history.js";

export function compareLexicons(left, right) {
  const a = new Map(left.words.map(word=>[word.id,word]));
  const b = new Map(right.words.map(word=>[word.id,word]));
  const rows = [...new Set([...a.keys(),...b.keys()])].map(id=>{
    const first = a.get(id), second = b.get(id);
    const shared = Boolean(first && second);
    return {id, first, second, shared, sameForm:shared && formKey(first.syllables) === formKey(second.syllables),
      sameRoot:shared && first.root === second.root, sameMeaning:shared && first.meaning === second.meaning};
  });
  const matched = rows.filter(row=>row.shared).length;
  const exact = rows.filter(row=>row.sameForm).length;
  return {rows, matched, exact, roots:rows.filter(row=>row.sameRoot).length,
    percent:matched ? Math.round(exact / matched * 100) : 0};
}

function changesOnPath(path, ancestor) {
  const start = ancestor ? path.findIndex(item=>item.id===ancestor.id) + 1 : 0;
  const results = [];
  for (let i=path.length-1; i>=start; i--) {
    for (const event of path[i].events) {
      if (event.kind === "Sound") results.push([path[i],event]);
      if (results.length === 12) return results;
    }
  }
  return results;
}

export function comparisonView(ctx, item) {
  const project = ctx.project;
  const heading = el("h1",{},"Language Comparison");
  if (!project) return el("section",{},heading,empty("Create a language to compare snapshots."));
  const choices = project.snapshots.map(node=>[node.id,snapshotLabel(project,node)]);
  const left = choose("left",choices,choices.some(([id])=>id===item) ? item : choices[0][0]);
  const right = choose("right",choices,choices.at(-1)[0]);
  const filter = choose("show",[["all","All slots"],["shared","Same pronunciation"],["different","Different forms or meanings"],
    ["roots","Shared tracked roots"]],"all");
  const results = el("div",{"aria-live":"polite"});
  const byId = new Map(project.snapshots.map(node=>[node.id,node]));
  let page = 0;
  const draw = () => {
    const a=byId.get(left.value), b=byId.get(right.value);
    const comparison = compareLexicons(a,b);
    const pathA = ancestry(project,a), pathB = ancestry(project,b);
    const rightIds = new Set(pathB.map(node=>node.id));
    const common = pathA.findLast(node=>rightIds.has(node.id));
    const rows = comparison.rows.filter(row => filter.value === "all" ||
      (filter.value === "shared" && row.sameForm) || (filter.value === "roots" && row.sameRoot) ||
      (filter.value === "different" && (!row.sameForm || !row.sameMeaning || !row.sameRoot)));
    const cell = (node,word) => word ? el("div",{},link(pronunciation(word.syllables),"words",wordRef(node.id,word.id)),
      el("div",{class:"muted"},word.meaning)) : "—";
    const prev=el("button",{type:"button",disabled:page===0},"Previous");
    const next=el("button",{type:"button",disabled:(page+1)*25>=rows.length},"Next");
    prev.addEventListener("click",()=>{page--;draw();});
    next.addEventListener("click",()=>{page++;draw();});
    const details = (node,path) => {
      const changes = changesOnPath(path,common);
      return el("div",{},el("h3",{},snapshotLabel(project,node)),
        changes.length ? el("ul",{},changes.map(([step,event])=>el("li",{},
          link("G"+step.generation,"words",wordRef(step.id,event.wordId)), " " + event.detail))) :
          el("p",{class:"muted"},"No sound events on this path since the common ancestor."));
    };
    results.replaceChildren(
      el("p",{},el("strong",{},comparison.percent+"% pronunciation match"),
        " · " + comparison.exact + " of " + comparison.matched + " shared vocabulary slots · " + comparison.roots + " shared roots"),
      el("p",{class:"muted"},"This measure compares matching sound-token sequences and syllable boundaries. Mutual intelligibility is outside this model."),
      el("p",{},"Common ancestor ",common ? link(snapshotLabel(project,common),"family",common.id) : "Unavailable"),
      el("p",{},"Shared grammar " + project.config.order + " word order · plural " + project.config.plural),
      rows.length ? table(["Slot",snapshotLabel(project,a),snapshotLabel(project,b),"Root"],
        rows.slice(page*25,(page+1)*25).map(row=>[row.id,cell(a,row.first),cell(b,row.second),row.sameRoot ? "Shared" : "Different"])) :
        empty("No slots match this filter."),
      el("div",{class:"row"},prev,el("small",{},rows.length+" matching slots"),next),
      el("details",{},el("summary",{},"Recent sound changes since the common ancestor"),details(a,pathA),details(b,pathB)));
  };
  for (const control of [left,right,filter]) control.addEventListener("change",()=>{page=0;draw();});
  draw();
  return el("section",{},heading,el("div",{class:"fields"},field("Left language",left),field("Right language",right),
    field("Vocabulary filter",filter)),results);
}
