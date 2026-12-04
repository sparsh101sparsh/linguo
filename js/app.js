import { generatorView, makeProject } from "./language-generator.js";
import { el, empty, link } from "./utilities.js";

const nav = document.querySelector("#nav");
const main = document.querySelector("#view");
const notice = document.querySelector("#notice");
const projectLabel = document.querySelector("#project");
const pages = [["overview","Overview"], ["generator","Language Generator"]];
let project = null;
let busy = false;

const ctx = {
  get project() { return project; },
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
    project = next;
    draw();
  },
  create(config) { ctx.update(makeProject(config)); },
  edit(word) {
    const [root, ...later] = project.snapshots;
    ctx.update({...project, snapshots: [{...root, words: root.words.map(entry =>
      entry.id === word.id ? word : entry)}, ...later]});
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
  main.replaceChildren(page === "generator" ? generatorView(ctx, item) : overview());
}

window.addEventListener("hashchange", () => { ctx.notify(); draw(); });
draw();
