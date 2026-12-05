import { advance, currentGeneration } from "./generation-engine.js";
import { ruleEditor } from "./sound-change.js";
import { action, choose, el, empty, field, link, table } from "./utilities.js";
import { pagedWords } from "./vocabulary.js";

export function simulationView(ctx, item) {
  const project = ctx.project;
  if (!project) return el("section", {}, el("h1", {}, "Simulation"),
    empty("Create a parent language first."), link("Open Language Generator", "generator"));
  const snapshot = project.snapshots.find(snapshot => snapshot.id === item) || project.snapshots.at(-1);
  const choice = choose("snapshot", project.snapshots.map(snapshot =>
    [snapshot.id, "Generation " + snapshot.generation]), snapshot.id);
  choice.addEventListener("change", () => { location.hash = "simulation/" + encodeURIComponent(choice.value); });
  return el("section", {}, el("h1", {}, "Simulation"),
    el("p", {}, "Current generation " + currentGeneration(project) + " · " +
      currentGeneration(project) * project.config.years + " simulated years"),
    el("div", {class:"row"},
      action(ctx, "Advance 1 generation", () => ctx.update(advance(project, 1)), {class:"primary"}),
      action(ctx, "Advance 10 generations", () => ctx.update(advance(project, 10))),
      action(ctx, "Reset to parent", () => {
        if (confirm("Reset to generation 0 and clear the evolved snapshots?")) {
          ctx.update({...project, snapshots:project.snapshots.slice(0,1)});
          location.hash = "simulation";
        }
      })),
    ruleEditor(ctx, project),
    el("h2", {}, "Generation " + snapshot.generation),
    field("View generation", choice), pagedWords(snapshot.words),
    snapshot.events.length ? table(["Word", "Change"], snapshot.events.slice(0,25).map(event =>
      [event.wordId, event.detail])) : empty("This snapshot has no recorded changes."));
}
