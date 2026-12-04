export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value != null && value !== false) node.setAttribute(name, value === true ? "" : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child != null && child !== false) node.append(child);
  }
  return node;
}

export const input = (name, value, attrs = {}) => el("input", {name, value, ...attrs});
export const field = (label, control) => el("label", {}, label, control);
export const link = (label, page, item, className) =>
  el("a", {href: "#" + page + (item ? "/" + encodeURIComponent(item) : ""), class: className}, label);
export const empty = text => el("p", {class: "empty"}, text);
export const submit = label => el("button", {type: "submit", class: "primary"}, label);
export const value = (data, name) => String(data.get(name) ?? "").trim();

export function choose(name, choices, selected, attrs = {}) {
  const control = el("select", {name, ...attrs}, choices.map(([key, label]) => el("option", {value: key}, label)));
  if (selected != null) control.value = selected;
  return control;
}

export function listen(ctx, form, task) {
  form.addEventListener("submit", event => {
    event.preventDefault();
    ctx.run(() => task(new FormData(form)), event.submitter);
  });
  return form;
}

export function action(ctx, label, task, attrs = {}) {
  const button = el("button", {type: "button", ...attrs}, label);
  button.addEventListener("click", () => ctx.run(task, button));
  return button;
}

export function number(raw, min, max, label, integer = false) {
  const parsed = Number(raw);
  if (String(raw).trim() === "" || !Number.isFinite(parsed) || parsed < min ||
      parsed > max || (integer && !Number.isInteger(parsed))) {
    throw new Error(label + " must be " + (integer ? "a whole number " : "") + "between " + min + " and " + max + ".");
  }
  return parsed;
}

export function random(seed, ...keys) {
  let state = 2166136261;
  for (const char of JSON.stringify([seed, ...keys])) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let sample = Math.imul(state ^ (state >>> 15), state | 1);
    sample ^= sample + Math.imul(sample ^ (sample >>> 7), sample | 61);
    return ((sample ^ (sample >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = (values, draw) => values[Math.floor(draw() * values.length)];

export function table(headers, rows) {
  const head = el("tr", {}, headers.map(label => el("th", {scope: "col"}, label)));
  const body = rows.map(row => el("tr", {}, row.map(cell => el("td", {}, cell))));
  return el("div", {class: "table-wrap"}, el("table", {}, el("thead", {}, head), el("tbody", {}, body)));
}
