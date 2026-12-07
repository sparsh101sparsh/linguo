import { latestSnapshots, regionName, snapshotLabel } from "./dialect-engine.js";
import { action, choose, el, empty, field, link, table } from "./utilities.js";

const ns = "http://www.w3.org/2000/svg";
function svg(tag, attributes, text) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text != null) node.textContent = text;
  return node;
}

export function treeModel(project, selected) {
  const snapshots = project.snapshots;
  const byId = new Map(snapshots.map(snapshot => [snapshot.id,snapshot]));
  const kept = new Set([snapshots[0].id, selected, ...[...latestSnapshots(snapshots).values()].map(item => item.id)]);
  const firstDaughter = new Set();
  for (const snapshot of snapshots) {
    if (snapshot.parentId && byId.get(snapshot.parentId).regionId !== snapshot.regionId) {
      kept.add(snapshot.parentId);
      kept.add(snapshot.id);
    }
    if (snapshot.daughter && !firstDaughter.has(snapshot.regionId)) {
      firstDaughter.add(snapshot.regionId);
      kept.add(snapshot.id);
    }
  }
  const visible = snapshots.filter(snapshot => kept.has(snapshot.id));
  const columns = new Map(project.regions.map((region,index)=>[region.id,index]));
  const rows = new Map([...new Set(visible.map(item => item.generation))].map((generation,index)=>[generation,index]));
  const nodes = visible.map(snapshot => {
    let parent = snapshot.parentId;
    while (parent && !kept.has(parent)) parent = byId.get(parent).parentId;
    return {snapshot, parent, x: 112 + columns.get(snapshot.regionId) * 176, y: 55 + rows.get(snapshot.generation) * 86};
  });
  return {nodes, width:project.regions.length * 176 + 48, height:rows.size * 86 + 30};
}

export function familyView(ctx, item) {
  const project = ctx.project;
  const heading = el("h1", {}, "Family Tree");
  if (!project) return el("section", {}, heading, empty("Create a parent language to see its tree."));
  const byId = new Map(project.snapshots.map(snapshot => [snapshot.id,snapshot]));
  const children = new Map();
  for (const snapshot of project.snapshots) {
    if (!children.has(snapshot.parentId)) children.set(snapshot.parentId, []);
    children.get(snapshot.parentId).push(snapshot);
  }
  let selected = byId.get(item) || project.snapshots.at(-1);
  const select = choose("tree-snapshot", project.snapshots.map(s=>[s.id,snapshotLabel(project,s)]),selected.id);
  const details = el("div", {class:"tree-inspector"});
  const plane = svg("g", {});
  const chart = svg("svg", {viewBox:"0 0 760 410","aria-label":"Language ancestry",class:"family-canvas"});
  chart.append(plane);
  const camera = {x:0,y:0,zoom:1};
  let graph;
  let drag;
  const marks = new Map();

  function paintCamera() {
    plane.setAttribute("transform","translate(" + camera.x + " " + camera.y + ") scale(" + camera.zoom + ")");
  }

  function center() {
    const node = graph.nodes.find(item=>item.snapshot === selected);
    const fit = Math.min(1,715/graph.width,375/graph.height);
    camera.zoom = Math.max(.35,fit);
    const centerX = fit < .35 ? node.x : graph.width / 2;
    const centerY = fit < .35 ? node.y : graph.height / 2;
    camera.x = 380 - centerX * camera.zoom;
    camera.y = 205 - centerY * camera.zoom;
    paintCamera();
  }

  function inspect(snapshot) {
    selected = snapshot;
    select.value = snapshot.id;
    for (const [id, mark] of marks) mark.setAttribute("aria-pressed", String(id === snapshot.id));
    const region = project.regions.find(item=>item.id===snapshot.regionId);
    const parent = byId.get(snapshot.parentId);
    const fork = byId.get(region.forkId);
    const descendantLinks = (children.get(snapshot.id) || []).map(child =>
      link(snapshotLabel(project,child),"family",child.id));
    details.replaceChildren(el("h2",{},snapshotLabel(project,snapshot)),
      table(["Property","Value"], [
        ["Year", snapshot.generation * project.config.years], ["Words", snapshot.words.length],
        ["Grammar",project.config.order + " · plural " + project.config.plural],
        ["Parent snapshot", parent ? link(snapshotLabel(project,parent),"family",parent.id) : "Original language"],
        ["Regional split",fork ? "Generation " + fork.generation + " from " + regionName(project,fork.regionId) : "Original region"],
      ]),
      el("div",{class:"row"},el("strong",{},"Direct descendants"), descendantLinks.length ? descendantLinks : el("span",{},"None yet")),
      el("div",{class:"row"},link("Open vocabulary for this snapshot","simulation",snapshot.id),
        link("Compare snapshot","comparison",snapshot.id)));
  }

  function renderModel(snapshot) {
    graph = treeModel(project, snapshot.id);
    const points = new Map(graph.nodes.map(node=>[node.snapshot.id,node]));
    marks.clear();
    plane.replaceChildren(...graph.nodes.filter(node=>node.parent).map(node=>{
      const parent = points.get(node.parent);
      return svg("path",{d:"M"+parent.x+" "+parent.y+" L"+node.x+" "+node.y,class:"ancestry"});
    }));
    for (const {snapshot:node,x,y} of graph.nodes) {
      const label = regionName(project,node.regionId);
      const mark = svg("g",{transform:"translate("+x+" "+y+")",tabindex:0,role:"button",
        "aria-label":snapshotLabel(project,node),class:"tree-node"});
      mark.append(svg("rect",{x:-75,y:-25,width:150,height:50,rx:3}),
        svg("text",{x:0,y:-3,"text-anchor":"middle"},label.length > 18 ? label.slice(0,17) + "…" : label),
        svg("text",{x:0,y:16,"text-anchor":"middle",class:"muted-text"},"G" + node.generation + (node.daughter ? " · daughter" : "")));
      mark.addEventListener("click",()=>inspect(node));
      mark.addEventListener("keydown",event=>{
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); inspect(node); }
      });
      marks.set(node.id,mark);
      plane.append(mark);
    }
    inspect(snapshot);
    center();
  }

  function point(event) {
    return new DOMPoint(event.clientX,event.clientY).matrixTransform(chart.getScreenCTM().inverse());
  }
  chart.addEventListener("pointerdown",event=>{
    if (event.button !== 0 || event.target.closest(".tree-node")) return;
    drag = {id:event.pointerId,start:point(event),x:camera.x,y:camera.y};
    chart.setPointerCapture(event.pointerId);
  });
  chart.addEventListener("pointermove",event=>{
    if (!drag || drag.id !== event.pointerId) return;
    const next = point(event);
    camera.x = drag.x + next.x - drag.start.x;
    camera.y = drag.y + next.y - drag.start.y;
    paintCamera();
  });
  chart.addEventListener("lostpointercapture",()=>{ drag = null; });

  function zoom(factor) {
    const next = Math.min(3,Math.max(.25,camera.zoom * factor));
    const change = next / camera.zoom;
    camera.x = 380 - (380 - camera.x) * change;
    camera.y = 205 - (205 - camera.y) * change;
    camera.zoom = next;
    paintCamera();
  }
  select.addEventListener("change",()=>renderModel(byId.get(select.value)));
  renderModel(selected);
  return el("section",{},heading,field("Tree snapshot",select),
    el("div",{class:"row tree-controls"},action(ctx,"Zoom in",()=>zoom(1.25)),
      action(ctx,"Zoom out",()=>zoom(.8)),action(ctx,"Reset view",center)),
    el("p",{class:"muted"},"Drag empty space to pan. Lines follow recorded parents. Between milestones a line may span several generations."),
    chart,details);
}
