import { exportProject, maxFileSize, readProject } from "./project-format.js";
import { action, choose, el, empty, field, input, link, listen, submit, table } from "./utilities.js";

const themeKey="linguo.theme";

export function setTheme(theme=localStorage.getItem(themeKey) || "dark") {
  document.documentElement.dataset.theme=theme==="light" ? "light" : "dark";
}

export function settingsView(ctx) {
  const theme=choose("theme",[["dark","Dark"],["light","Light"]],document.documentElement.dataset.theme);
  theme.addEventListener("change",()=>ctx.run(()=>{
    localStorage.setItem(themeKey,theme.value);
    setTheme(theme.value);
    ctx.notify("Theme saved.");
  }));

  const preview=el("div",{"aria-live":"polite"});
  const file=input("project-file",undefined,{type:"file",accept:".json,application/json",required:true});
  file.addEventListener("change",()=>preview.replaceChildren());
  const form=listen(ctx,el("form",{},field("Linguo JSON file",file),
    el("div",{class:"row"},submit("Preview import"))),async()=>{
      preview.replaceChildren();
      const picked=file.files[0];
      if (picked.size>maxFileSize) throw new Error("Choose a Linguo file up to 128 MiB.");
      const next=readProject(await picked.text());
      if (picked!==file.files[0]) return;
      preview.replaceChildren(el("h3",{},next.config.name),
        el("p",{},next.snapshots.length+" snapshots · "+next.regions.length+" regions · "+next.experiments.length+" experiments"),
        action(ctx,"Save imported copy",async()=>{
          await ctx.importProject(next);
          ctx.notify("Project imported.");
        },{class:"primary"}));
    });

  const records=ctx.library;
  return el("section",{},el("h1",{},"Settings"),field("Theme",theme),
    el("h2",{},"Saved projects"),
    el("div",{class:"row"},link("Open Language Generator","generator",null,"button"),
      ctx.project && action(ctx,"Save now",async()=>{await ctx.flush();ctx.notify("Project saved.");}),
      ctx.project && action(ctx,"Export active JSON",()=>exportProject(ctx.project))),
    records.length ? table(["Project","Generation",""],records.map(record=>[
      record.name+(record.id===ctx.project?.id ? " (active)" : ""),record.generation,
      el("div",{class:"row"},action(ctx,"Open",async()=>{await ctx.openProject(record.id);ctx.notify("Project opened.");},
        {"aria-label":"Open "+record.name}),
      action(ctx,"Delete",async()=>{
        if (!confirm("Delete the saved project “"+record.name+"”?")) return;
        await ctx.deleteProject(record.id);
        ctx.notify("Project deleted.");
      },{"aria-label":"Delete "+record.name})),
    ])) : empty("Saved projects will appear here."),
    el("h2",{},"Import a project"),form,preview);
}
