import { snapshotLabel } from "./dialect-engine.js";
import { wordRef } from "./word-history.js";
import { choose, el, empty, field, link, table } from "./utilities.js";

const kinds = ["Sound","Meaning","Coinage","Split","Borrowing","Divergence"];

function historyPage(project, kind, region, offset) {
  const rows = [];
  let seen = 0;
  for (let i = project.snapshots.length - 1; i >= 0; i--) {
    const snapshot = project.snapshots[i];
    if (region && region !== snapshot.regionId) continue;
    for (const event of snapshot.events) {
      if (kind && kind !== event.kind) continue;
      if (seen++ < offset) continue;
      rows.push([snapshot,event]);
      if (rows.length === 51) return rows;
    }
  }
  return rows;
}

export function historyView(ctx) {
  const project = ctx.project;
  const heading = el("h1",{},"History");
  if (!project) return el("section",{},heading,empty("Create and evolve a language to see recorded events."));
  const type = choose("kind",[["","All changes"],...kinds.map(kind=>[kind,kind])],"");
  const region = choose("region",[["","All regions"],...project.regions.map(item=>[item.id,item.name])],"");
  const results = el("div",{"aria-live":"polite"});
  let page = 0;
  const draw = () => {
    const rows = historyPage(project,type.value,region.value,page*50);
    const prev = el("button",{type:"button",disabled:page===0},"Previous");
    const next = el("button",{type:"button",disabled:rows.length<=50},"Next");
    prev.addEventListener("click",()=>{ page--; draw(); });
    next.addEventListener("click",()=>{ page++; draw(); });
    results.replaceChildren(rows.length ? table(["Snapshot","Event","Details"],rows.slice(0,50).map(([snapshot,event])=>[
      link(snapshotLabel(project,snapshot),"simulation",snapshot.id),event.kind,
      el("div",{},event.detail,event.wordId && el("p",{},link("Trace "+event.wordId,"words",wordRef(snapshot.id,event.wordId)))),
    ])) : empty("There are no matching historical events."),el("div",{class:"row"},prev,next));
  };
  for (const control of [type,region]) control.addEventListener("change",()=>{ page=0; draw(); });
  draw();
  return el("section",{},heading,el("div",{class:"fields"},field("Event type",type),field("History region",region)),results);
}
