import { settingsView, setTheme } from "./settings.js";
import { activeId, catalog, loadProject, putProject, removeProject } from "./storage.js";
import { experimentsView } from "./experiment-engine.js";
import { advance } from "./generation-engine.js";
import { comparisonView } from "./language-comparison.js";
import { historyView } from "./history-manager.js";
import { wordsView } from "./word-history.js";
import { familyView } from "./family-tree.js";
import { simulationView } from "./simulation.js";
import { generatorView, makeProject } from "./language-generator.js";
import { el, empty, link } from "./utilities.js";

const nav = document.querySelector("#nav");
const main = document.querySelector("#view");
const notice = document.querySelector("#notice");
const projectLabel = document.querySelector("#project");
const pages = [["overview","Overview"], ["generator","Language Generator"], ["simulation","Simulation"], ["family","Family Tree"], ["words","Word Explorer"], ["comparison","Language Comparison"], ["experiments","Experiments"], ["history","History"], ["settings","Settings"]];
let project = null;
let library = [];
let queued = null;
let writing = null;

function flush() {
  if (!writing) {
    writing=(async()=>{
      while (queued) {
        const next=queued;
        queued=null;
        try { await putProject(next); }
        catch (error) { if (!queued) queued=next; throw error; }
      }
    })().finally(()=>{writing=null;});
  }
  return writing;
}

let busy = false;
let timer = null;
let speed = 500;
function startRun() {
  timer = setInterval(() => ctx.run(() => {
    try { ctx.update(advance(project,1)); }
    catch (error) { ctx.stopRun(); draw(); throw error; }
  }), speed);
}

const ctx = {
  get project() { return project; },
  get library() { return library; },
  flush,
  get running() { return timer !== null; },
  get speed() { return speed; },
  stopRun() { clearInterval(timer); timer=null; },
  toggleRun() { if (ctx.running) ctx.stopRun(); else startRun(); draw(); },
  changeSpeed(value) {
    speed=value;
    if (ctx.running) { ctx.stopRun(); startRun(); }
  },
  notify(text = "") {
    notice.textContent = text;
    notice.hidden = !text;
  },
  async run(task, control) {
    if (busy) return;
    busy = true;
    if (control) control.disabled = true;
    ctx.notify();
    try { await task(); }
    catch (error) { ctx.notify(error.message); }
    finally {
      if (control) control.disabled = false;
      busy = false;
    }
  },
  update(next) {
    project=next;
    const row={id:next.id,name:next.config.name,generation:next.snapshots.at(-1).generation,updatedAt:Date.now()};
    library=[row,...library.filter(item=>item.id!==next.id)];
    queued=next;
    flush().catch(error=>ctx.notify("Local save failed. " + error.message));
    draw();
  },
  async create(config) { await flush(); ctx.update(makeProject(config)); },
  async importProject(next) { await flush(); ctx.update(next); await flush(); },
  async openProject(id) {
    await flush();
    const next=await loadProject(id);
    if (!next) throw new Error("That saved project is missing.");
    ctx.update(next);
    await flush();
  },
  async deleteProject(id) {
    await flush();
    const isActive=project?.id===id;
    await removeProject(id,isActive);
    if (isActive) project=null;
    library=library.filter(item=>item.id!==id);
    draw();
  },
  edit(word) {
    if (project.snapshots.length !== 1) throw new Error("Reset to the parent before editing its vocabulary.");
    const [root] = project.snapshots;
    ctx.update({...project, snapshots: [{...root, words: root.words.map(entry =>
      entry.id === word.id ? word : entry)}]});
  },
};

function overview() {
  return el("section", {}, el("h1", {}, "Overview"),
    el("p", {class:"muted"}, "Every language has a history. Build one."),
    project ? el("p", {}, project.config.name + " · " + project.snapshots[0].words.length + " words") :
      empty("Create a fictional parent language to start."),
    link("Open Language Generator", "generator", null, "button"));
}

function route() {
  const [page, item] = location.hash.slice(1).split("/");
  try { return [page || "overview", item ? decodeURIComponent(item) : ""]; }
  catch { return ["overview", ""]; }
}

function draw() {
  const [page, item] = route();
  nav.replaceChildren(...pages.map(([id,label]) => {
    const anchor = link(label, id);
    if (page === id) anchor.setAttribute("aria-current", "page");
    return anchor;
  }));
  projectLabel.textContent = project?.config.name || "";
  main.replaceChildren(page === "generator" ? generatorView(ctx, item) :
    page === "simulation" ? simulationView(ctx, item) :
    page === "family" ? familyView(ctx, item) :
    page === "words" ? wordsView(ctx,item) :
    page === "comparison" ? comparisonView(ctx,item) :
    page === "experiments" ? experimentsView(ctx) :
    page === "history" ? historyView(ctx) :
    page === "settings" ? settingsView(ctx) : overview());
}

window.addEventListener("hashchange", () => {
  if (route()[0] !== "simulation") ctx.stopRun();
  ctx.notify();
  draw();
});
ctx.run(async()=>{
  setTheme();
  const [id,records]=await Promise.all([activeId(),catalog()]);
  library=records.sort((a,b)=>b.updatedAt-a.updatedAt);
  if (id) project=await loadProject(id) || null;
  draw();
}).finally(()=>{if (!main.firstChild) draw();});
