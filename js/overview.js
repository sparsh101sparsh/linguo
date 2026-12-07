import { forkRegion, latestSnapshots, snapshotLabel } from "./dialect-engine.js";
import { advance, currentGeneration } from "./generation-engine.js";
import { configFrom, defaults, makeProject } from "./language-generator.js";
import { action, el, empty, link, table } from "./utilities.js";

export function exampleProject() {
  const config=configFrom(new Map(Object.entries({...defaults, name:"Proto-Mavira", seed:"mavira-demo"})));
  let project=makeProject(config);
  project=forkRegion(forkRegion(project,"r1","North Valley"),"r1","Coast");
  project.regions=project.regions.map(region=>region.id==="r2" ?
    {...region,isolation:.85,sound:1.4} : region.id==="r3" ?
      {...region,isolation:.15,contact:.45,contactWith:"r1",sound:.65} : region);
  project.rules=[
    {id:"sample-k",kind:"replace",from:"k",to:"h",environment:"intervocalic",start:1,probability:.7},
    {id:"sample-a",kind:"replace",from:"a",to:"e",environment:"any",start:2,probability:.24},
    {id:"sample-final",kind:"final-vowel",from:"",to:"",environment:"any",start:3,probability:.12},
  ];
  project.rates={...project.rates,replacement:.025};
  return advance(project,6);
}

export function overviewView(ctx) {
  const project=ctx.project;
  return el("section",{},el("h1",{},"Overview"),
    el("p",{class:"muted"},"Every language has a history. Build one."),
    el("div",{class:"row"},link(project ? "Open Language Generator" : "Create a language","generator",null,"button"),
      action(ctx,"Load example project",async()=>{
        if (project && !confirm("Open an example as a separate saved project?")) return;
        await ctx.importProject(exampleProject());
        ctx.notify("Example project loaded.");
      })),
    project ? el("div",{},el("h2",{},project.config.name),
      table(["Generation","Simulated years","Regional populations","Words per region"],[
        [currentGeneration(project),currentGeneration(project)*project.config.years,
          project.regions.length,project.config.size],
      ]),
      el("h2",{},"Latest regional snapshots"),
      table(["Language","Recorded changes",""],[...latestSnapshots(project.snapshots).values()].map(snapshot=>[
        snapshotLabel(project,snapshot),snapshot.events.length,
        el("div",{class:"row"},link("Vocabulary","simulation",snapshot.id),link("Ancestry","family",snapshot.id)),
      ]))) : empty("Generate a parent language, or open the example to explore six recorded generations."));
}
