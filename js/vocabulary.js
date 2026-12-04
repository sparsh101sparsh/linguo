import { editableForm, makeForm, pronunciation, readForm, spelling } from "./phonology.js";
import { action, el, empty, field, input, link, listen, random, submit, table, value } from "./utilities.js";

export const starterConcepts = [
  ["stone", "Landscape"], ["water", "Landscape"], ["fire", "Nature"], ["tree", "Nature"],
  ["hand", "Body"], ["eye", "Body"], ["path", "Travel"], ["boat", "Travel"],
  ["house", "Society"], ["gift", "Society"], ["song", "Culture"], ["story", "Culture"],
  ["hill", "Landscape"], ["rain", "Landscape"], ["root", "Nature"], ["seed", "Nature"],
  ["mouth", "Body"], ["heart", "Body"], ["road", "Travel"], ["bridge", "Travel"],
  ["market", "Society"], ["oath", "Society"], ["dance", "Culture"], ["drum", "Culture"],
  ["sand", "Landscape"], ["river", "Landscape"], ["leaf", "Nature"], ["branch", "Nature"],
  ["skin", "Body"], ["head", "Body"], ["harbor", "Travel"], ["map", "Travel"],
];

export function generateVocabulary(config) {
  return Array.from({length: config.size}, (_, index) => {
    const id = "w" + (index + 1);
    const [meaning, category] = starterConcepts[index] || ["Unassigned " + (index + 1), "Unassigned"];
    return {id, root: id, syllables: makeForm(config, random(config.seed, id, "initial")),
      meaning, original: meaning, category, revision: 0};
  });
}

export function wordTable(words, actionCell) {
  return table(["Word", "Pronunciation", "Meaning", "Category", ...(actionCell ? [""] : [])],
    words.map(word => [spelling(word.syllables), el("span", {class: "ipa"}, pronunciation(word.syllables)),
      word.meaning, word.category, ...(actionCell ? [actionCell(word)] : [])]));
}

export function pagedWords(words, actionCell) {
  const search = input("word-filter", "", {type: "search", placeholder: "Word, meaning or ID"});
  const results = el("div");
  let page = 0;
  const draw = () => {
    const query = search.value.trim().toLowerCase();
    const filtered = words.filter(word =>
      (spelling(word.syllables) + " " + word.meaning + " " + word.id).toLowerCase().includes(query));
    const start = page * 25;
    const previous = el("button", {type: "button", disabled: page === 0}, "Previous");
    const next = el("button", {type: "button", disabled: start + 25 >= filtered.length}, "Next");
    previous.addEventListener("click", () => { page--; draw(); });
    next.addEventListener("click", () => { page++; draw(); });
    results.replaceChildren(filtered.length ? wordTable(filtered.slice(start, start + 25), actionCell) :
      empty("No words match this search."),
      el("div", {class: "row"}, previous, el("small", {}, filtered.length ?
        (start + 1) + "–" + Math.min(start + 25, filtered.length) + " of " + filtered.length : "0 words"), next));
  };
  search.addEventListener("input", () => { page = 0; draw(); });
  draw();
  return el("div", {}, field("Filter vocabulary", search), results);
}

export function editWord(ctx, project, word) {
  const form = el("form", {},
    field("Sound tokens", input("form", editableForm(word.syllables), {maxlength: 160, required: true})),
    el("p", {class: "muted"}, "Separate sounds with spaces and syllables with a period. Example k a . t o."),
    field("Meaning", input("meaning", word.meaning, {maxlength: 100, required: true})),
    field("Category", input("category", word.category, {maxlength: 40, required: true})),
    el("div", {class: "row"}, submit("Save word"),
      action(ctx, "Regenerate word", () => {
        const revision = word.revision + 1;
        ctx.edit({...word, revision, syllables: makeForm(project.config,
          random(project.config.seed, word.id, "regenerate", revision))});
        ctx.notify("Word regenerated.");
      }),
      link("Back to vocabulary", "generator")));
  return listen(ctx, form, data => {
    const meaning = value(data, "meaning"), category = value(data, "category");
    if (!meaning || !category) throw new Error("Enter a meaning and category.");
    ctx.edit({...word, syllables: readForm(value(data, "form"), project.config), meaning, original: meaning, category});
    ctx.notify("Word saved.");
  });
}
