import { maxRegions } from "./dialect-engine.js";
import { maxExperiments } from "./experiment-engine.js";
import { maxGenerations, maxRecordedEvents, maxWordSnapshots } from "./generation-engine.js";
import { configFrom } from "./language-generator.js";
import { editableForm, nucleiOf, readForm } from "./phonology.js";
import { ruleFrom } from "./sound-change.js";
import { semanticRule } from "./semantic-drift.js";

export const fileVersion=1;
export const maxFileSize=128*1024*1024;
const eventKinds=["Sound","Meaning","Coinage","Split","Borrowing","Divergence"];

function requireThat(condition,label) {
  if (!condition) throw new Error("Invalid " + label + " in this Linguo file.");
}

function object(data,name) {
  requireThat(data && typeof data==="object" && !Array.isArray(data),name);
  return data;
}

function text(value,max,name) {
  requireThat(typeof value==="string" && value.trim().length>0 && value.length<=max,name);
  return value;
}

function list(data,limit,name) {
  requireThat(Array.isArray(data) && data.length<=limit,name);
  return data;
}

function bounded(value,min,max,name,integer=false) {
  requireThat(typeof value==="number" && Number.isFinite(value) && value>=min && value<=max &&
    (!integer || Number.isInteger(value)),name);
  return value;
}

function config(raw) {
  object(raw,"language configuration");
  const tokens=(key,max)=>list(raw[key],max,key).map(part=>text(part,8,key)).join(" ");
  const clusters=list(raw.clusters,30,"clusters").map(pair=>{
    const parts=list(pair,2,"cluster pair");
    requireThat(parts.length===2,"cluster pair");
    return parts.map(part=>text(part,8,"cluster sound")).join(" ");
  }).join(",");
  return configFrom(new Map(Object.entries({
    name:text(raw.name,60,"name"),seed:text(raw.seed,60,"seed"),
    size:bounded(raw.size,1,2000,"size",true),years:bounded(raw.years,1,100,"years",true),
    order:text(raw.order,10,"word order"),plural:text(raw.plural,12,"plural marker"),
    vowels:tokens("vowels",40),consonants:tokens("consonants",40),diphthongs:tokens("diphthongs",40),
    patterns:tokens("patterns",6),clusters,
  })));
}

function rates(raw) {
  object(raw,"rates");
  return Object.fromEntries(["sound","semantic","replacement","intensity"].map(key=>
    [key,bounded(raw[key],0,key==="intensity" ? 2 : 1,key+" rate")]));
}

function ruleLists(raw, phonemes) {
  const ids=new Set();
  const rules=list(raw.rules,30,"sound rule list").map(row=>{
    object(row,"sound rule");
    const id=text(row.id,80,"rule ID");
    requireThat(!ids.has(id),"duplicate sound rule ID");
    ids.add(id);
    return ruleFrom(new Map(Object.entries({...row,
      probability:bounded(row.probability,0,1,"rule probability")*100})),phonemes,id);
  });
  const semanticRules=list(raw.semanticRules,100,"meaning rule list").map(row=>{
    object(row,"meaning rule");
    return semanticRule(text(row.from,100,"rule source meaning"),text(row.to,100,"rule target meaning"),row.kind);
  });
  return {rules,semanticRules};
}

function words(raw,language) {
  const phonemes=new Set([...nucleiOf(language),...language.consonants]);
  requireThat(Array.isArray(raw) && raw.length===language.size,"snapshot vocabulary");
  return raw.map((word,index)=>{
    object(word,"word");
    requireThat(word.id==="w"+(index+1),"word ID or order");
    const syllables=list(word.syllables,12,"syllables").map(syllable=>{
      const tokens=list(syllable,4,"sound tokens");
      requireThat(tokens.length && tokens.every(token=>phonemes.has(token)),"word sounds");
      return [...tokens];
    });
    requireThat(syllables.length,"empty pronunciation");
    return {id:word.id,root:text(word.root,300,"word root"),syllables,
      meaning:text(word.meaning,100,"meaning"),original:text(word.original,100,"original meaning"),
      category:text(word.category,40,"word category"),revision:bounded(word.revision,0,1e9,"word revision",true)};
  });
}

function events(raw,size) {
  return list(raw,size*33+2,"snapshot events").map(event=>{
    object(event,"event");
    requireThat(eventKinds.includes(event.kind),"event type");
    const detail=text(event.detail,1000,"event description");
    const wordId=event.wordId;
    const wordEvent=["Sound","Meaning","Coinage","Borrowing"].includes(event.kind);
    if (wordEvent) requireThat(typeof wordId==="string" && /^w[1-9]\d{0,3}$/.test(wordId) &&
      Number(wordId.slice(1))<=size,"event word ID");
    return {kind:event.kind,detail,...(wordEvent ? {wordId} : {}),
      ...(event.kind==="Sound" ? {ruleId:text(event.ruleId,80,"event rule ID")} : {})};
  });
}

function snapshot(row,language) {
  object(row,"snapshot");
  const generation=bounded(row.generation,0,maxGenerations,"snapshot generation",true);
  const regionId=text(row.regionId,12,"snapshot region");
  requireThat(row.id===regionId+":"+generation && typeof row.daughter==="boolean","snapshot ID or status");
  return {id:row.id,regionId,generation,parentId:row.parentId===null ? null : text(row.parentId,20,"parent snapshot"),
    daughter:row.daughter,words:words(row.words,language),events:events(row.events,language.size)};
}

function regionList(raw) {
  const rows=list(raw,maxRegions,"regions");
  requireThat(rows.length,"regions");
  const names=new Set();
  return rows.map((row,i)=>{
    object(row,"region");
    const id="r"+(i+1), name=text(row.name,60,"region name");
    const contactWith=row.contactWith;
    requireThat(row.id===id && !names.has(name.toLowerCase()) &&
      (contactWith==="" || (contactWith!==id && rows.some(other=>other?.id===contactWith))),"region identity or contact");
    requireThat(i===0 ? row.forkId===null : typeof row.forkId==="string","region fork");
    names.add(name.toLowerCase());
    return {id,name,forkId:row.forkId,contactWith,
      isolation:bounded(row.isolation,0,1,"isolation"),contact:bounded(row.contact,0,1,"contact"),
      sound:bounded(row.sound,0,2,"regional sound rate"),semantic:bounded(row.semantic,0,2,"regional meaning rate")};
  });
}

function validateRoot(root,language) {
  requireThat(root.id==="r1:0" && root.parentId===null && !root.daughter && !root.events.length,
    "parent language");
  for (const word of root.words) {
    requireThat(word.root===word.id && word.meaning===word.original,"original vocabulary");
    readForm(editableForm(word.syllables),language);
  }
}

function history(raw,language,regions) {
  const rows=list(raw,Math.min(maxRegions*(maxGenerations+1),Math.floor(maxWordSnapshots/language.size)),"history");
  requireThat(rows.length,"history");
  const byId=new Map(), recent=new Map(), profiles=new Map(regions.map(region=>[region.id,region]));
  let generation=0, count=0;
  for (const row of rows) {
    const node=snapshot(row,language);
    const region=profiles.get(node.regionId), previous=recent.get(node.regionId), parent=byId.get(node.parentId);
    requireThat(region && !byId.has(node.id) && node.generation>=generation && node.generation<=generation+1,
      "chronological snapshot order");
    if (previous) {
      requireThat(node.parentId===previous.id && node.generation===previous.generation+1,"snapshot continuation");
    } else if (node.regionId==="r1") {
      requireThat(byId.size===0,"parent language order");
      validateRoot(node,language);
    } else {
      requireThat(parent && node.parentId===region.forkId && parent.regionId!==node.regionId &&
        parent.generation===node.generation,"region ancestry");
    }
    generation=node.generation;
    count+=node.events.length;
    requireThat(count<=maxRecordedEvents,"recorded event count");
    byId.set(node.id,node);
    recent.set(node.regionId,node);
  }
  requireThat(recent.size===regions.length && [...recent.values()].every(node=>node.generation===generation),
    "latest regional snapshots");
  return [...byId.values()];
}

function experiments(raw) {
  const ids=new Set();
  return list(raw,maxExperiments,"experiments").map(run=>{
    object(run,"experiment");
    const id=text(run.id,80,"experiment ID");
    requireThat(!ids.has(id),"duplicate experiment ID");
    ids.add(id);
    const source=object(run.source,"experiment source");
    const language=config(source.config), data=object(source.spec,"experiment options");
    const spec={name:text(data.name,60,"experiment name"),seed:text(data.seed,60,"experiment seed"),
      generations:bounded(data.generations,1,150,"experiment generations",true),
      populations:bounded(data.populations,1,8,"experiment populations",true),
      isolation:bounded(data.isolation,0,1,"experiment isolation"),contact:bounded(data.contact,0,1,"experiment contact"),
      rates:rates(data.rates)};
    const root=snapshot(source.root,language);
    validateRoot(root,language);
    requireThat(language.seed===spec.seed &&
      language.size*spec.populations*(spec.generations+1)<=maxWordSnapshots,"experiment origin or size");
    const finals=list(run.finals,spec.populations,"experiment results").map(row=>snapshot(row,language));
    requireThat(finals.length===spec.populations && finals.every((row,i)=>
      row.regionId==="r"+(i+1) && row.generation===spec.generations),"experiment results");
    return {id,source:{spec,config:language,root,...ruleLists(source,language)},finals};
  });
}

export function readProject(json) {
  let raw;
  try { raw=JSON.parse(json); }
  catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new Error("Choose a valid JSON file.");
  }
  object(raw,"file");
  requireThat(raw.format==="linguo" && raw.version===fileVersion,"format version");
  const project=object(raw.project,"project");
  const language=config(project.config), regions=regionList(project.regions);
  requireThat(regions[0].name===language.name,"parent region name");
  return {id:crypto.randomUUID(),createdAt:Date.now(),config:language,regions,
    rates:rates(project.rates), ...ruleLists(project,language),
    snapshots:history(project.snapshots,language,regions),experiments:experiments(project.experiments)};
}

export function exportProject(project) {
  const blob=new Blob([JSON.stringify({format:"linguo",version:fileVersion,project})],{type:"application/json"});
  if (blob.size>maxFileSize) throw new Error("This history is too large for a single JSON file.");
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=url;
  anchor.download=(project.config.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") ||
    "linguo")+".linguo.json";
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
