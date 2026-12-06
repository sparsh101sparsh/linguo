import { wordRef } from "./word-history.js";
import { regionEditor, snapshotLabel } from "./dialect-engine.js";
import { semanticEditor } from "./semantic-drift.js";
import { advance, currentGeneration, maxWordSnapshots, wordSnapshotCount } from "./generation-engine.js";
import { ruleEditor } from "./sound-change.js";
import { action, choose, el, empty, field, input, link, listen, number, submit, table, value } from "./utilities.js";
import { pagedWords } from "./vocabulary.js";

export const rateFields = [["sound","Sound change (%)"], ["semantic","Semantic drift (%)"],
  ["replacement","Vocabulary replacement (%)"]];

function ratesForm(ctx, project) {
  return listen(ctx, el("form", {}, el("div", {class:"fields"}, rateFields.map(([key,label]) =>
    field(label, input(key, Math.round(project.rates[key] * 100), {type:"number",min:0,max:100,required:true})))),
    el("div", {class:"row"}, submit("Save rates"))), data => {
      const rates = Object.fromEntries(rateFields.map(([key,label]) =>
        [key, number(value(data,key), 0, 100, label) / 100]));
      ctx.update({...project,rates});
      ctx.notify("Simulation rates saved.");
    });
}

export function simulationView(ctx, item) {
  const project = ctx.project;
  if (!project) return el("section", {}, el("h1", {}, "Simulation"),
    empty("Create a parent language first."), link("Open Language Generator", "generator"));
  const snapshot = project.snapshots.find(snapshot => snapshot.id === item) || project.snapshots.at(-1);
  const choice = choose("snapshot", project.snapshots.map(snapshot =>
    [snapshot.id, snapshotLabel(project,snapshot)]), snapshot.id);
  choice.addEventListener("change", () => { location.hash = "simulation/" + encodeURIComponent(choice.value); });
  return el("section", {}, el("h1", {}, "Simulation"),
    el("p", {}, "Current generation " + currentGeneration(project) + " · " +
      currentGeneration(project) * project.config.years + " simulated years"),
    el("div", {class:"row"},
      action(ctx, "Advance 1 generation", () => ctx.update(advance(project, 1)), {class:"primary"}),
      action(ctx, "Advance 10 generations", () => ctx.update(advance(project, 10))),
      action(ctx, "Reset to parent", () => {
        if (confirm("Reset to generation 0 and clear the evolved snapshots?")) {
          ctx.update({...project, regions:[{...project.regions[0],contactWith:""}], snapshots:project.snapshots.slice(0,1)});
          location.hash = "simulation";
        }
      })),
    el("h2", {}, "Change rates"), ratesForm(ctx, project),
    ruleEditor(ctx, project), semanticEditor(ctx, project),
    regionEditor(ctx, project, wordSnapshotCount(project) + project.config.size <= maxWordSnapshots),
    el("h2", {}, "Generation " + snapshot.generation),
    field("View generation", choice), pagedWords(snapshot.words,word=>link("Trace "+word.id,"words",wordRef(snapshot.id,word.id))),
    snapshot.events.length ? table(["Word", "Change"], snapshot.events.slice(0,25).map(event =>
      [event.wordId || "—", event.detail])) : empty("This snapshot has no recorded changes."));
}
