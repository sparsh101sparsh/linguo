import { pick } from "./utilities.js";

export const syllablePatterns = ["CV", "CVC", "V", "VC", "CCV", "CVCC"];
const sound = /^[\p{L}\p{M}ːˑʰʲʷʼ]{1,8}$/u;
const unique = values => [...new Set(values)];
const tokens = text => text.normalize("NFC").trim().split(/\s+/u).filter(Boolean);

function inventoryList(raw, label, required = true) {
  const list = unique(tokens(raw));
  if ((required && !list.length) || list.length > 40 || list.some(token => !sound.test(token))) {
    throw new Error("Enter " + (required ? "one to" : "up to") + " 40 space-separated " + label + ".");
  }
  return list;
}

export function phonology(input) {
  const vowels = inventoryList(input.vowels, "vowel tokens");
  const consonants = inventoryList(input.consonants, "consonant tokens");
  const diphthongs = inventoryList(input.diphthongs, "diphthong tokens", false);
  const nuclei = [...vowels, ...diphthongs];
  if (new Set([...nuclei, ...consonants]).size !== nuclei.length + consonants.length) {
    throw new Error("Give each vowel, consonant and diphthong a distinct token.");
  }
  const clusters = unique(input.clusters.split(",").map(entry => tokens(entry).join(" ")).filter(Boolean))
    .map(pair => pair.split(" "));
  if (clusters.length > 30 || clusters.some(pair => pair.length !== 2 || pair.some(part => !consonants.includes(part)))) {
    throw new Error("Enter up to 30 comma-separated pairs of selected consonants, such as p r, s t.");
  }
  const patterns = unique(tokens(input.patterns.toUpperCase()));
  if (!patterns.length || patterns.some(pattern => !syllablePatterns.includes(pattern))) {
    throw new Error("Choose syllable patterns from " + syllablePatterns.join(", ") + ".");
  }
  if (patterns.some(pattern => pattern.includes("CC")) && !clusters.length) {
    throw new Error("CCV and CVCC need at least one consonant cluster.");
  }
  return {vowels, consonants, diphthongs, clusters, patterns};
}

export const nucleiOf = config => [...config.vowels, ...config.diphthongs];

export function makeForm(config, draw) {
  const nuclei = nucleiOf(config);
  const count = 1 + Math.floor(draw() * 3);
  return Array.from({length: count}, () =>
    pick(config.patterns, draw).match(/CC|C|V/g).flatMap(part =>
      part === "CC" ? [...pick(config.clusters, draw)] :
        [pick(part === "V" ? nuclei : config.consonants, draw)]));
}

export function readForm(text, config) {
  const vowels = new Set(nucleiOf(config));
  const consonants = new Set(config.consonants);
  const pieces = text.split(".").map(tokens);
  if (pieces.length > 12 || pieces.some(syllable => {
    const template = syllable.map(token => vowels.has(token) ? "V" : consonants.has(token) ? "C" : "?").join("");
    if (!config.patterns.includes(template)) return true;
    const index = template.indexOf("CC");
    return index >= 0 && !config.clusters.some(pair => pair.every((token, offset) => syllable[index + offset] === token));
  })) {
    throw new Error("Use sounds from the inventory and an allowed syllable pattern for each syllable.");
  }
  return pieces;
}

export const spelling = syllables => syllables.flat().join("");
export const pronunciation = syllables => "/" + syllables.map(syllable => syllable.join("")).join(".") + "/";
export const editableForm = syllables => syllables.map(syllable => syllable.join(" ")).join(" . ");
export const formKey = syllables => syllables.map(syllable => syllable.join(" ")).join(".");
