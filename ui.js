"use strict";
const $ = (id) => document.getElementById(id);
function notice(message = "") {
  $("notice").textContent = message;
  $("notice").hidden = !message;
}
function download(name, data, type = "text/plain;charset=utf-8") {
  const el = document.createElement("a");
  el.href = URL.createObjectURL(new Blob([data], { type }));
  el.download = name;
  document.body.append(el);
  el.click();
  el.remove();
  setTimeout(() => URL.revokeObjectURL(el.href), 30000);
}
function textNode(tag, text, cls = "") {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
function message(label) {
  $("error").textContent = label;
  $("error").hidden = !label;
}
async function readFile(file, limit) {
  if (!file) throw Error("Choose a file first.");
  if (file.size > limit * 1024 * 1024) throw Error("File exceeds " + limit + " MiB.");
  return await file.text();
}
function connectFile(load, limit) {
  $("open").onclick = () => $("file").click();
  $("file").onchange = async () => {
    const f = $("file").files[0];
    if (!f) return;
    $("file").value = "";
    $("open").disabled = true;
    try {
      load(await readFile(f, limit));
    } catch (e) {
      notice(e.message + " Previous result retained.");
    } finally {
      $("open").disabled = false;
    }
  };
  $("cancel").onclick = () => $("dialog").close();
  $("dialog").onclose = () => {
    message("");
    $("data").value = "";
  };
}

let original, current, vertical;
const narrow = matchMedia("(max-width:730px)");
function example(loop) {
  const types = loop
    ? ["scheduleTrigger", "httpRequest", "if", "wait", "slack", "noOp"]
    : ["webhook", "if", "set", "slack", "googleSheets", "emailSend", "merge"];
  const flow = {
    nodes: types.map((type, i) => ({ type: "n8n-nodes-base." + type, name: "Step " + i })),
    connections: {},
  };
  const branches = loop
    ? [
        [0, [1]],
        [1, [2]],
        [2, [3, 4]],
        [3, [1]],
      ]
    : [
        [0, [1]],
        [1, [2, 3]],
        [2, [4]],
        [3, [5]],
        [4, [6]],
        [5, [6]],
      ];
  for (const [i, targets] of branches)
    flow.connections["Step " + i] = {
      main: targets.map((j) => [{ node: "Step " + j, index: 0, type: "main" }]),
    };
  return JSON.stringify(flow);
}
function trace() {
  const id = $("focus").selectedIndex - 1;
  const selection = id < 0 ? null : id;
  $("map").innerHTML = svg(current, vertical, selection);
  const focus = focusOn(current, selection);
  $("path").textContent =
    id < 0
      ? "Select a step on the map"
      : focus.before + " upstream · " + focus.after + " downstream";
}
function draw() {
  vertical = $("layout").selectedIndex === 0 ? narrow.matches : $("layout").selectedIndex === 2;
  $("code").textContent = mermaid(current, vertical);
  trace();
}
function render() {
  current = $("anon").checked
    ? { nodes: original.nodes.map(() => "Step"), edges: original.edges }
    : original;
  const active = Math.max(0, $("focus").selectedIndex);
  $("focus").replaceChildren(
    new Option("All steps"),
    ...current.nodes.map((name, i) => new Option(i + 1 + " · " + name)),
  );
  $("focus").selectedIndex = active;
  const { stats } = analyze(current);
  $("stats").replaceChildren();
  for (const [key, label] of Object.entries({
    steps: "Steps",
    links: "Links",
    branches: "Branch points",
    joins: "Joins",
    cyclic: "Steps in loops",
    isolated: "Isolated steps",
  })) {
    const item = document.createElement("div");
    item.append(textNode("b", stats[key]), textNode("small", label));
    $("stats").append(item);
  }
  $("kind").textContent = stats.cyclic ? "Contains loops" : "No loops";
  $("hint").textContent = stats.isolated
    ? "Isolated steps have no links. Check whether they belong in the diagram."
    : "Exports include every step. The trace highlight stays in the preview.";
  draw();
}
function load(raw, index = 2) {
  const next = project(raw);
  original = next;
  $("focus").selectedIndex = 0;
  $("demo").selectedIndex = index;
  notice();
  render();
}
$("demo").onchange = () => load(example($("demo").selectedIndex === 1), $("demo").selectedIndex);
$("focus").onchange = trace;
$("map").onclick = (e) => {
  const node = e.target.closest("g[data-index]");
  if (!node) return;
  const index = Number(node.dataset.index) + 1;
  $("focus").selectedIndex = $("focus").selectedIndex === index ? 0 : index;
  trace();
};
$("layout").onchange = draw;
narrow.addEventListener("change", draw);
$("anon").onchange = render;
$("zoom").onclick = () => {
  $("zoom").textContent = $("map").classList.toggle("fit") ? "Actual size" : "Fit view";
};
$("save").onclick = () => download("workflow.svg", svg(current, vertical), "image/svg+xml");
$("mmd").onclick = () => download("workflow.mmd", mermaid(current, vertical));
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("code").textContent);
    $("copy").textContent = "Copied";
    setTimeout(() => ($("copy").textContent = "Copy code"), 1500);
  } catch {
    const r = document.createRange();
    r.selectNodeContents($("code"));
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    notice("Source selected. Use your browser’s Copy command.");
  }
};
$("png").onclick = async () => {
  const src = URL.createObjectURL(new Blob([svg(current, vertical)], { type: "image/svg+xml" }));
  $("png").disabled = true;
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas"),
      { naturalWidth: w, naturalHeight: h } = img;
    const scale = Math.min(3, 8192 / Math.max(w, h), Math.sqrt(12000000 / (w * h)));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    if (!blob) throw Error();
    download("workflow.png", blob, "image/png");
  } catch {
    notice("PNG unavailable. Save SVG for a scalable diagram.");
  } finally {
    URL.revokeObjectURL(src);
    $("png").disabled = false;
  }
};
$("paste").onclick = () => $("dialog").showModal();
$("run").onclick = () => {
  try {
    load($("data").value);
    $("dialog").close();
  } catch (e) {
    message(e.message);
  }
};
connectFile(load, 5);
load(example(false), 0);
