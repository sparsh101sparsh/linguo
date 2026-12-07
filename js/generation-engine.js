import { borrowWord, daughterThreshold, divergence, latestSnapshots } from "./dialect-engine.js";
import { nucleiOf } from "./phonology.js";
import { drift, replaceVocabulary, semanticIndex } from "./semantic-drift.js";
import { evolveSounds } from "./sound-change.js";
import { random } from "./utilities.js";

export const maxGenerations = 300;
export const maxWordSnapshots = 360000;
export const maxRecordedEvents = 240000;
export const currentGeneration = project => project.snapshots.at(-1).generation;

export function wordSnapshotCount(project) {
  return project.snapshots.reduce((total, snapshot) => total + snapshot.words.length, 0);
}

export function recordedEventCount(project) {
  return project.snapshots.reduce((total,snapshot)=>total+snapshot.events.length,0);
}

export function advance(project, count) {
  if (!Number.isInteger(count) || count < 1 || currentGeneration(project) + count > maxGenerations ||
      wordSnapshotCount(project) + count * project.config.size * project.regions.length > maxWordSnapshots) {
    throw new Error("This batch exceeds the generation or vocabulary history limit.");
  }
  const snapshots = [...project.snapshots];
  let eventCount = recordedEventCount(project);
  const origins = new Map(snapshots.map(snapshot => [snapshot.id,snapshot]));
  let last = latestSnapshots(snapshots);
  const vowels = new Set(nucleiOf(project.config));
  const meanings = semanticIndex(project.semanticRules);
  const settings = new Map(project.regions.map(region => [region.id,region]));
  const {seed} = project.config;
  const clamp = value => Math.min(1,value);
  const intensity = project.rates.intensity;
  for (let index = 0; index < count; index++) {
    const generation = snapshots.at(-1).generation + 1;
    const rules = project.rules.filter(rule => rule.start <= generation);
    const batch = project.regions.map(region => {
      const previous = last.get(region.id);
      const donor = last.get(region.contactWith);
      const isolation = 0.75 + region.isolation * 0.5;
      const sound = project.rates.sound * region.sound * isolation * intensity;
      const semantic = clamp(project.rates.semantic * region.semantic * isolation * intensity);
      const id = region.id + ":" + generation;
      const events = [];
      const words = previous.words.map((word,i) => {
        const draw = phase => random(seed, phase, generation, region.id, word.id);
        const spoken = evolveSounds(word, rules, vowels, draw("sound"), sound, events);
        const shifted = drift(spoken, meanings, semantic, draw("meaning"), events);
        const coined = replaceVocabulary(shifted, project.config, clamp(project.rates.replacement * intensity), draw("coinage"), id, events);
        return borrowWord(coined, donor?.words[i], region, settings.get(region.contactWith), draw("borrow"), events);
      });
      return {id, regionId:region.id, generation, parentId:previous.id, daughter:previous.daughter, words, events};
    });
    last = latestSnapshots(batch);
    for (const snapshot of batch) {
      const region = settings.get(snapshot.regionId);
      if (!region.forkId || snapshot.daughter) continue;
      const ancestor = origins.get(region.forkId);
      const difference = divergence(snapshot,last.get(ancestor.regionId));
      if (difference >= daughterThreshold) {
        snapshot.daughter = true;
        snapshot.events.push({kind:"Divergence", detail:region.name + " crossed the daughter-language threshold (" +
          Math.round(difference * 100) + "% form or root difference from " + settings.get(ancestor.regionId).name + ")."});
      }
    }
    eventCount += batch.reduce((total,snapshot)=>total+snapshot.events.length,0);
    if (eventCount > maxRecordedEvents) throw new Error("This batch exceeds the recorded event limit. Try fewer generations or lower rates.");
    snapshots.push(...batch);
  }
  return {...project, snapshots};
}
