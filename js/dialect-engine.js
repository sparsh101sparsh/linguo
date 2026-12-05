import { formKey, pronunciation } from "./phonology.js";
import { choose, el, field, input, listen, number, submit, value } from "./utilities.js";

export const maxRegions = 16;
export const daughterThreshold = 0.35;

export function regionProfile(id, name, forkId = null) {
  return {id, name, forkId, isolation:0.5, contact:0, contactWith:"", sound:1, semantic:1};
}

export function latestSnapshots(snapshots) {
  return new Map(snapshots.map(snapshot => [snapshot.regionId,snapshot]));
}

export function forkRegion(project, parentRegion, name) {
  const clean = name.trim();
  if (!clean || clean.length > 50 ||
      project.regions.some(region => region.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error("Choose a unique region name of up to 50 characters.");
  }
  if (project.regions.length >= maxRegions) throw new Error("The project already has 16 regions.");
  const parent = latestSnapshots(project.snapshots).get(parentRegion);
  if (!parent) throw new Error("Choose an existing parent region.");
  const region = regionProfile("r" + (project.regions.length + 1), clean, parent.id);
  const snapshot = {id:region.id + ":" + parent.generation, regionId:region.id, generation:parent.generation,
    parentId:parent.id, daughter:false, words:parent.words,
    events:[{kind:"Split", detail:clean + " split from " + project.regions.find(item => item.id === parentRegion).name +
      " at generation " + parent.generation + "."}]};
  return {...project, regions:[...project.regions,region], snapshots:[...project.snapshots,snapshot]};
}

export function borrowWord(word, donor, region, donorRegion, draw, events) {
  if (!donor || !donorRegion || word.category === "Unassigned" || word.meaning !== donor.meaning ||
      draw() >= region.contact * (1 - region.isolation) ||
      (word.root === donor.root && formKey(word.syllables) === formKey(donor.syllables))) return word;
  events.push({kind:"Borrowing", wordId:word.id,
    detail:"Borrowed " + pronunciation(donor.syllables) + " for “" + word.meaning + "” from " + donorRegion.name + "."});
  return {...word, root:donor.root, syllables:donor.syllables};
}

export function divergence(left, right) {
  let changed = 0;
  for (const [index, word] of left.words.entries()) {
    const other = right.words[index];
    if (word.root !== other.root || formKey(word.syllables) !== formKey(other.syllables)) changed++;
  }
  return changed / left.words.length;
}

export const regionName = (project, id) => project.regions.find(region => region.id === id).name;
export const snapshotLabel = (project, snapshot) => regionName(project,snapshot.regionId) + " · G" +
  snapshot.generation + (snapshot.daughter ? " · daughter language" : "");

export function regionEditor(ctx, project, capacity) {
  const options = project.regions.map(region => [region.id,region.name]);
  const form = listen(ctx, el("form", {}, el("div", {class:"fields"},
    field("Parent region", choose("parent",options,options[0][0])),
    field("New region name", input("name","",{maxlength:50,required:true}))),
    el("div",{class:"row"},submit("Create region"))), data => {
      if (!capacity) throw new Error("This region would exceed the vocabulary history limit.");
      const next = forkRegion(project,value(data,"parent"),value(data,"name"));
      ctx.update(next);
      location.hash = "simulation/" + encodeURIComponent(next.snapshots.at(-1).id);
    });

  const selectRegion = choose("profile",options,options.at(-1)[0]);
  const profile = el("div");
  const draw = () => {
    const region = project.regions.find(item => item.id === selectRegion.value);
    const fields = [["isolation","Geographic isolation",100], ["contact","Language contact",100],
      ["sound","Regional sound multiplier",200], ["semantic","Regional meaning multiplier",200]];
    const update = listen(ctx, el("form", {},
      el("div", {class:"fields"}, fields.map(([key,label,max]) =>
        field(label + " (%)", input(key,Math.round(region[key]*100),{type:"number",min:0,max,required:true})))),
      field("Borrow from",choose("contactWith",[["","No contact partner"],
        ...options.filter(([id])=>id!==region.id)],region.contactWith)),
      el("div",{class:"row"},submit("Save region settings"))), data => {
        const changes = Object.fromEntries(fields.map(([key,label,max]) =>
          [key, number(value(data,key),0,max,label)/100]));
        const contactWith = value(data,"contactWith");
        if (contactWith && !options.some(([id])=>id===contactWith && id!==region.id)) throw new Error("Choose another region.");
        ctx.update({...project, regions:project.regions.map(item => item.id === region.id ?
          {...item,...changes,contactWith} : item)});
        ctx.notify("Region settings saved for " + region.name + ".");
      });
    profile.replaceChildren(update);
  };
  selectRegion.addEventListener("change", draw);
  draw();
  return el("details", {}, el("summary", {}, "Regions (" + project.regions.length + ")"), form,
    field("Region to configure",selectRegion), profile,
    el("p",{class:"muted"},"Higher isolation reduces borrowing. Contact transfers forms from the chosen region’s previous generation. Daughter-language labels use a 35% form or root difference from the parent region."));
}
