import { formKey, makeForm, pronunciation } from "./phonology.js";
import { action, choose, el, field, input, listen, pick, submit, table, value } from "./utilities.js";

export const shiftKinds = ["Broadening", "Narrowing", "Metaphor", "Association", "Replacement"];
const links = [
  ["stone","rock","Broadening"], ["rock","mountain","Association"], ["mountain","sacred mountain","Narrowing"],
  ["water","river water","Narrowing"], ["river water","river","Association"], ["river","waterway","Broadening"],
  ["hand","help","Metaphor"], ["eye","witness","Association"], ["witness","observer","Broadening"],
  ["tree","family tree","Metaphor"], ["root","origin","Metaphor"], ["seed","beginning","Metaphor"],
  ["fire","hearth","Association"], ["hearth","home","Association"], ["house","household","Association"],
  ["boat","canoe","Narrowing"], ["path","route","Broadening"], ["road","trade route","Narrowing"],
  ["bridge","connection","Metaphor"], ["gift","offering","Narrowing"], ["oath","promise","Broadening"],
  ["song","lullaby","Narrowing"], ["story","legend","Narrowing"], ["legend","traditional story","Replacement"],
  ["drum","rhythm","Association"], ["head","leader","Metaphor"], ["heart","courage","Metaphor"],
];

export const defaultSemantics = links.map(([from,to,kind]) => ({from,to,kind}));
const key = string => string.trim().toLowerCase();

export function semanticIndex(rules) {
  const index = new Map();
  for (const rule of rules) {
    const source = key(rule.from);
    if (!index.has(source)) index.set(source, []);
    index.get(source).push(rule);
  }
  return index;
}

export function relatedConcepts(index, meaning) {
  return index.get(key(meaning)) || [];
}

export function drift(word, index, probability, draw, events) {
  const choices = relatedConcepts(index, word.meaning);
  if (!choices.length || draw() >= probability) return word;
  const {to, kind} = pick(choices, draw);
  events.push({kind:"Meaning", wordId:word.id,
    detail: kind + " shifted “" + word.meaning + "” to “" + to + "”."});
  return {...word, meaning:to};
}

export function replaceVocabulary(word, config, probability, draw, snapshotId, events) {
  if (draw() >= probability || word.category === "Unassigned") return word;
  const syllables = makeForm(config, draw);
  if (formKey(syllables) === formKey(word.syllables)) return word;
  events.push({kind:"Coinage", wordId:word.id,
    detail: "A new coinage for “" + word.meaning + "” replaced " + pronunciation(word.syllables) +
      " with " + pronunciation(syllables) + "."});
  return {...word, root:snapshotId + "/" + word.id + "/" + config.seed + "/" + formKey(syllables), syllables};
}

export function semanticRule(from, to, kind) {
  if (!from || !to || from.length > 100 || to.length > 100 || key(from) === key(to) ||
      !shiftKinds.includes(kind)) throw new Error("Enter two different related meanings and a shift type.");
  return {from,to,kind};
}

export function semanticEditor(ctx, project) {
  const form = listen(ctx, el("form", {},
    el("div", {class:"fields"},
      field("Current meaning", input("from", "", {required:true,maxlength:100})),
      field("Related meaning", input("to", "", {required:true,maxlength:100})),
      field("Shift type", choose("shift", shiftKinds.map(label=>[label,label]), "Association"))),
    el("div", {class:"row"}, submit("Add meaning rule"))),
  data => {
    if (project.semanticRules.length >= 100) throw new Error("Keep at most 100 meaning rules.");
    const rule = semanticRule(value(data,"from"), value(data,"to"), value(data,"shift"));
    if (project.semanticRules.some(item => key(item.from) === key(rule.from) && key(item.to) === key(rule.to))) {
      throw new Error("That transition is already listed.");
    }
    ctx.update({...project, semanticRules:[...project.semanticRules,rule]});
    ctx.notify("Meaning rule added.");
  });
  return el("details", {}, el("summary", {}, "Meaning rules (" + project.semanticRules.length + ")"), form,
    table(["Current", "Related", "Type", ""], project.semanticRules.map(rule =>
      [rule.from, rule.to, rule.kind, action(ctx, "Remove", () =>
        ctx.update({...project, semanticRules:project.semanticRules.filter(item => item !== rule)}),
        {"aria-label":"Remove " + rule.from + " to " + rule.to})])));
}
