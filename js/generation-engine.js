import { drift, replaceVocabulary, semanticIndex } from "./semantic-drift.js";
import { nucleiOf } from "./phonology.js";
import { evolveSounds } from "./sound-change.js";
import { random } from "./utilities.js";

export const maxGenerations = 300;
export const maxWordSnapshots = 360000;
export const currentGeneration = project => project.snapshots.at(-1).generation;

export function wordSnapshotCount(project) {
  return project.snapshots.reduce((total, snapshot) => total + snapshot.words.length, 0);
}

export function advance(project, count) {
  const current = project.snapshots.at(-1);
  if (!Number.isInteger(count) || count < 1 || current.generation + count > maxGenerations ||
      wordSnapshotCount(project) + count * project.config.size > maxWordSnapshots) {
    throw new Error("This batch exceeds the generation or vocabulary history limit.");
  }
  const snapshots = [...project.snapshots];
  const vowels = new Set(nucleiOf(project.config));
  const meanings = semanticIndex(project.semanticRules);
  for (let index = 0; index < count; index++) {
    const previous = snapshots.at(-1);
    const generation = previous.generation + 1;
    const rules = project.rules.filter(rule => rule.start <= generation);
    const events = [];
    const id = "r1:" + generation;
    const words = previous.words.map(word => {
      const draw = phase => random(project.config.seed, phase, generation, word.id);
      const spoken = evolveSounds(word, rules, vowels, draw("sound"), project.rates.sound, events);
      const shifted = drift(spoken, meanings, project.rates.semantic, draw("meaning"), events);
      return replaceVocabulary(shifted, project.config, project.rates.replacement, draw("coinage"), id, events);
    });
    snapshots.push({id, regionId:"r1", generation, parentId:previous.id, words, events});
  }
  return {...project, snapshots};
}
