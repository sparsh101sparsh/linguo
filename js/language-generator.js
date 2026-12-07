import { regionProfile } from "./dialect-engine.js";
import { defaultSemantics } from "./semantic-drift.js";
import { phonology } from "./phonology.js";
import { editWord, generateVocabulary, pagedWords } from "./vocabulary.js";
import { choose, el, empty, field, input, link, listen, number, submit, value } from "./utilities.js";

export const defaults = {
  name: "Proto-Linguo", seed: "linguo-1", size: 24, years: 25,
  vowels: "a e i o u", consonants: "p t k b d f s h v m n l r ʃ ŋ", diphthongs: "ai au",
  clusters: "p r, s t, k l", patterns: "CV CVC", order: "SOV", plural: "suffix",
};

export function configFrom(data) {
  const name = value(data, "name"), seed = value(data, "seed");
  if (!name || name.length > 60 || !seed || seed.length > 60) throw new Error("Enter a name and seed up to 60 characters.");
  const materials = Object.fromEntries(["vowels","consonants","diphthongs","clusters","patterns"]
    .map(key => [key, value(data, key)]));
  const order = value(data, "order"), plural = value(data, "plural");
  if (!["SOV","SVO","VSO"].includes(order) || !["suffix","prefix","particle"].includes(plural)) {
    throw new Error("Choose a supported word order and plural marker.");
  }
  return {name, seed, size: number(value(data,"size"), 1, 2000, "Vocabulary size", true),
    years: number(value(data,"years"), 1, 100, "Years per generation", true),
    order, plural, ...phonology(materials)};
}

export function makeProject(config, id = crypto.randomUUID(), createdAt = Date.now()) {
  const region = regionProfile("r1",config.name);
  return {id, createdAt, config, rates:{sound:1, semantic:0.15, replacement:0, intensity:1}, experiments:[], rules:[], semanticRules:defaultSemantics, regions: [region],
    snapshots: [{id: "r1:0", regionId: "r1", generation: 0, parentId: null,
      daughter:false, words: generateVocabulary(config), events: []}]};
}

function generatorForm(ctx) {
  const controls = [
    ["Language name", "name"], ["Seed", "seed"], ["Vocabulary size", "size", {type:"number",min:1,max:2000}],
    ["Years per generation", "years", {type:"number",min:1,max:100}],
    ["Vowels", "vowels"], ["Consonants", "consonants"], ["Diphthongs", "diphthongs"],
    ["Consonant clusters", "clusters"], ["Syllable patterns", "patterns"],
  ];
  return listen(ctx, el("form", {}, el("div", {class: "fields"},
    controls.map(([title,key,attrs]) => field(title,
      input(key, defaults[key], {maxlength:key === "name" || key === "seed" ? 60 : 200,
        required: !["diphthongs","clusters"].includes(key), ...attrs}))),
    field("Word order", choose("order", ["SOV","SVO","VSO"].map(item => [item,item]), defaults.order)),
    field("Plural marker", choose("plural", ["suffix","prefix","particle"].map(item => [item,item]), defaults.plural))),
    el("p", {class:"muted"}, "Space-separate vowel, consonant and diphthong tokens. Separate cluster pairs with commas. Patterns CV, CVC, V, VC, CCV and CVCC are supported."),
    el("div", {class:"row"}, submit("Generate language"))),
  async data => {
    if (ctx.project && !confirm("Create a new parent language and keep this project in Settings?")) return;
    await ctx.create(configFrom(data));
    ctx.notify("Parent language generated.");
  });
}

export function generatorView(ctx, item) {
  const project = ctx.project;
  const root = project?.snapshots[0];
  const word = root?.words.find(entry => entry.id === item);
  const editable = (project?.snapshots.length || 0) <= 1;
  if (word && editable) return el("section", {}, el("h1", {}, "Edit parent word"), editWord(ctx, project, word));
  return el("section", {}, el("h1", {}, "Language Generator"),
    generatorForm(ctx), project ? el("div", {}, el("h2", {}, project.config.name + " · Generation 0"),
      !editable && el("p", {class:"muted"}, "Reset the simulation to edit the parent vocabulary."),
      pagedWords(root.words, editable ? entry => link("Edit " + entry.id, "generator", entry.id) : null)) :
      empty("Generate a parent language to see its vocabulary."));
}
