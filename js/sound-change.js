import { formKey, nucleiOf, pronunciation } from "./phonology.js";
import { action, choose, el, field, input, listen, number, submit, table, value } from "./utilities.js";

export const ruleKinds = [
  ["replace", "Replace a sound"], ["final-vowel", "Drop the final vowel"],
  ["cluster", "Simplify a consonant cluster"], ["unstressed", "Drop the last unstressed syllable"],
];

export const environments = [
  ["any", "Anywhere"], ["intervocalic", "Between vowels"], ["initial", "Word initial"],
  ["final", "Word final"], ["coda", "Syllable final after the vowel"],
];

export function ruleFrom(data, config, id) {
  const kind = value(data, "kind"), environment = value(data, "environment");
  const from = value(data, "from"), to = value(data, "to");
  const inventory = [...nucleiOf(config), ...config.consonants];
  if (!ruleKinds.some(([key]) => key === kind) || !environments.some(([key]) => key === environment)) {
    throw new Error("Choose a sound-change rule and environment.");
  }
  if (kind === "replace" && (!inventory.includes(from) || !inventory.includes(to) || from === to)) {
    throw new Error("Choose two different sounds from the parent inventory.");
  }
  return {id, kind, from: kind === "replace" ? from : "", to: kind === "replace" ? to : "",
    environment: kind === "replace" ? environment : "any",
    probability: number(value(data, "probability"), 0, 100, "Rule probability") / 100,
    start: number(value(data, "start"), 1, 300, "First active generation", true)};
}

function contextMatches(context, flat, index, vowels, syllables) {
  const item = flat[index];
  switch (context) {
    case "intervocalic": return vowels.has(flat[index - 1]?.token) && vowels.has(flat[index + 1]?.token);
    case "initial": return index === 0;
    case "final": return index === flat.length - 1;
    case "coda": return item.offset === syllables[item.syllable].length - 1 &&
      syllables[item.syllable].slice(0, item.offset).some(token => vowels.has(token)) && !vowels.has(item.token);
    default: return true;
  }
}

export function transform(syllables, rule, vowels, draw, probability) {
  if (probability <= 0) return syllables;
  const next = syllables.map(row => [...row]);
  const last = next.at(-1);
  if (rule.kind === "unstressed") {
    if (next.length > 1 && draw() < probability) next.pop();
  } else if (rule.kind === "final-vowel") {
    if (vowels.has(last.at(-1)) && (next.length > 1 || last.length > 1) && draw() < probability) {
      last.pop();
      if (!last.length) next.pop();
    }
  } else if (rule.kind === "cluster") {
    for (let s = 0; s < syllables.length; s++) {
      const tokens = syllables[s];
      next[s] = tokens.filter((token, i) => !i || vowels.has(token) || vowels.has(tokens[i - 1]) ||
        draw() >= probability);
    }
  } else {
    const flat = syllables.flatMap((row, syllable) => row.map((token, offset) => ({token, syllable, offset})));
    for (const [index, item] of flat.entries()) {
      if (item.token === rule.from && contextMatches(rule.environment, flat, index, vowels, syllables) &&
          draw() < probability) next[item.syllable][item.offset] = rule.to;
    }
  }
  return formKey(next) === formKey(syllables) ? syllables : next;
}

export function ruleLabel(rule) {
  return rule.kind === "replace" ? rule.from + " → " + rule.to + " · " +
    environments.find(([key]) => key === rule.environment)[1] : ruleKinds.find(([key]) => key === rule.kind)[1];
}

export function evolveSounds(word, rules, vowels, draw, scale, events) {
  let syllables = word.syllables;
  for (const rule of rules) {
    const next = transform(syllables, rule, vowels, draw, Math.min(1, rule.probability * scale));
    if (next === syllables) continue;
    events.push({kind: "Sound", wordId: word.id, ruleId: rule.id,
      detail: ruleLabel(rule) + " changed " + pronunciation(syllables) + " to " + pronunciation(next) + "."});
    syllables = next;
  }
  return syllables === word.syllables ? word : {...word, syllables};
}

export function ruleEditor(ctx, project) {
  const inventory = [...nucleiOf(project.config), ...project.config.consonants].map(token => [token,token]);
  const kind = choose("kind", ruleKinds, "replace");
  const details = el("div", {class:"fields"},
    field("Source sound", choose("from", inventory, project.config.consonants[0])),
    field("Target sound", choose("to", inventory, project.config.vowels[0])),
    field("Phonetic environment", choose("environment", environments, "any")));
  kind.addEventListener("change", () => { details.hidden = kind.value !== "replace"; });
  const form = listen(ctx, el("form", {}, field("Sound change", kind), details,
    el("div", {class:"fields"},
      field("Rule probability (%)", input("probability", 100, {type:"number", min:0,max:100,required:true})),
      field("First active generation", input("start", 1, {type:"number",min:1,max:300,required:true}))),
    el("div", {class:"row"}, submit("Add sound rule"))),
  data => {
    if (project.rules.length >= 30) throw new Error("Keep at most 30 sound rules per project.");
    const rule = ruleFrom(data, project.config, crypto.randomUUID());
    ctx.update({...project, rules:[...project.rules, rule]});
    ctx.notify("Sound rule added.");
  });
  return el("section", {}, el("h2", {}, "Sound rules"), form,
    project.rules.length ? table(["Rule", "From generation", "Chance", ""], project.rules.map(rule =>
      [ruleLabel(rule), rule.start, Math.round(rule.probability * 100) + "%",
        action(ctx, "Remove", () => ctx.update({...project, rules:project.rules.filter(item => item !== rule)}),
          {"aria-label":"Remove " + ruleLabel(rule)})])) : null);
}
