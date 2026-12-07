import { forkRegion, latestSnapshots } from "./dialect-engine.js";
import { advance } from "./generation-engine.js";
import { compareLexicons } from "./language-comparison.js";
import { action, choose, el, empty, field, input, listen, number, submit, table, value } from "./utilities.js";

export const maxExperiments = 12;

export function experimentSource(project, spec) {
  return {spec, config:{...project.config,seed:spec.seed}, root:project.snapshots[0],
    rules:project.rules, semanticRules:project.semanticRules};
}

export function reproduce(source) {
  const {spec,config,root,rules,semanticRules} = source;
  let sample = {config, snapshots:[root], rules, semanticRules, rates:spec.rates,
    regions:[{id:"r1",name:config.name,forkId:null,isolation:spec.isolation,contact:spec.contact,
      contactWith:"",sound:1,semantic:1}]};
  for (let i=2; i<=spec.populations; i++) {
    const name = "Trial population " + i;
    sample = forkRegion(sample,"r1",config.name.toLowerCase() === name.toLowerCase() ? name + " (region)" : name);
  }
  const ids = sample.regions.map(region=>region.id);
  sample = {...sample,regions:sample.regions.map((region,i)=>({...region,
    isolation:spec.isolation, contact:spec.contact, contactWith:ids.length>1 ? ids[(i+ids.length-1)%ids.length] : ""}))};
  return advance(sample,spec.generations);
}

function experimentSpec(data) {
  const name=value(data,"name"), seed=value(data,"seed");
  if (!name || !seed || name.length > 60 || seed.length > 60) throw new Error("Enter a name and seed up to 60 characters.");
  const percent = (key,title,max=100) => number(value(data,key),0,max,title)/100;
  return {name,seed, generations:number(value(data,"generations"),1,150,"Generations",true),
    populations:number(value(data,"populations"),1,8,"Regional populations",true),
    isolation:percent("isolation","Geographic isolation"),contact:percent("contact","Language contact"),
    rates:{sound:percent("sound","Sound chance"),semantic:percent("semantic","Semantic drift"),
      replacement:percent("replacement","Vocabulary replacement"),intensity:percent("intensity","Change intensity",200)}};
}

export function experimentsView(ctx) {
  const project=ctx.project;
  const heading=el("h1",{},"Experiments");
  if (!project) return el("section",{},heading,empty("Generate a parent language to run experiments."));
  const controls=[
    ["Experiment name","name","High isolation"],["Experiment seed","seed",project.config.seed],
    ["Generations","generations",10,1,150],["Regional populations","populations",3,1,8],
    ["Geographic isolation (%)","isolation",75,0,100],["Language contact (%)","contact",25,0,100],
    ["Sound chance (%)","sound",Math.round(project.rates.sound*100),0,100],
    ["Semantic drift (%)","semantic",Math.round(project.rates.semantic*100),0,100],
    ["Vocabulary replacement (%)","replacement",Math.round(project.rates.replacement*100),0,100],
    ["Change intensity (%)","intensity",Math.round(project.rates.intensity*100),0,200],
  ];
  const form=listen(ctx,el("form",{},el("div",{class:"fields"},controls.map(([label,key,initial,min,max])=>
    field(label,input(key,initial,{required:true,...(min == null ? {maxlength:60} : {type:"number",min,max})})))),
    el("div",{class:"row"},submit("Run experiment"))),data=>{
      if (project.experiments.length >= maxExperiments) throw new Error("Delete a saved run before adding another experiment.");
      const source=experimentSource(project,experimentSpec(data));
      const simulation=reproduce(source);
      const result={id:crypto.randomUUID(), source, finals:[...latestSnapshots(simulation.snapshots).values()]};
      ctx.update({...project,experiments:[...project.experiments,result]});
      ctx.notify("Experiment saved.");
    });

  const runs=project.experiments;
  function comparison() {
    const choices=runs.map(run=>[run.id,run.source.spec.name]);
    const a=choose("experiment-a",choices,choices[0][0]), b=choose("experiment-b",choices,choices.at(-1)[0]);
    const results=el("div",{"aria-live":"polite"});
    const draw=()=>{
      const left=runs.find(run=>run.id===a.value),right=runs.find(run=>run.id===b.value);
      const rows=left.finals.slice(0,right.finals.length).map((node,i)=>{
        const checked=compareLexicons(node,right.finals[i]);
        return [i===0 ? "Original region" : "Population " + (i+1),checked.percent+"%",checked.roots,
          node.daughter ? "Daughter" : "Dialect",right.finals[i].daughter ? "Daughter" : "Dialect"];
      });
      results.replaceChildren(el("p",{},"Final generations " + left.source.spec.generations + " and " +
        right.source.spec.generations + " · seed " + left.source.spec.seed + " / " + right.source.spec.seed),
      table(["Population","Pronunciation match","Shared roots","Run A status","Run B status"],rows));
    };
    for (const control of [a,b]) control.addEventListener("change",draw);
    draw();
    return el("div",{},el("h2",{},"Compare experiments"),el("div",{class:"fields"},field("Experiment A",a),field("Experiment B",b)),results);
  }

  return el("section",{},heading,el("p",{class:"muted"},
    "Runs reuse the original words and current rules. Vocabulary size and inventory come from Language Generator."),
    form,el("h2",{},"Saved experiments"),
    runs.length ? table(["Run","Seed","Generations","Population",""],runs.map(run=>[
      run.source.spec.name,run.source.spec.seed,run.source.spec.generations,run.source.spec.populations,
      el("div",{class:"row"},action(ctx,"Restore run",()=>{
        if (!confirm("Replace the working timeline with this reproducible run?")) return;
        ctx.update({...project,...reproduce(run.source)});
        location.hash="simulation";
      },{"aria-label":"Restore "+run.source.spec.name}),
      action(ctx,"Delete",()=>ctx.update({...project,experiments:runs.filter(value=>value!==run)}),
        {"aria-label":"Delete "+run.source.spec.name})),
    ])) : empty("Run an experiment to save its settings and final languages."),
    runs.length>=2 ? comparison() : null);
}
