"use strict";
// Only these labels, integer indices and connectivity can reach a renderer.
const labels = new Map(
  Object.entries({
    webhook: "Webhook",
    manualTrigger: "Manual start",
    scheduleTrigger: "Schedule",
    formTrigger: "Form",
    httpRequest: "HTTP request",
    set: "Edit fields",
    if: "Condition",
    switch: "Switch",
    code: "Code",
    merge: "Merge",
    googleSheets: "Spreadsheet",
    postgres: "Database",
    mySql: "Database",
    slack: "Team chat",
    gmail: "Email",
    emailSend: "Email",
    telegram: "Message",
    wait: "Wait",
    splitInBatches: "Loop",
    filter: "Filter",
    respondToWebhook: "Response",
    stickyNote: "Note",
    noOp: "No operation",
    executeWorkflow: "Subflow",
    aggregate: "Aggregate",
    sort: "Sort",
  }).map(([key, label]) => ["n8n-nodes-base." + key, label]),
);
for (const [type, label] of Object.entries({
  notion: "Notes",
  airtable: "Records",
  github: "Git hosting",
  googleDrive: "Storage",
  discord: "Team chat",
  googleCalendar: "Calendar",
  redis: "Cache",
  s3: "Storage",
  mongoDb: "Database",
  stripe: "Payments",
  errorTrigger: "On error",
  splitOut: "Split list",
  xml: "XML",
  dateTime: "Date / time",
  removeDuplicates: "Deduplicate",
  limit: "Limit",
  convertToFile: "Create file",
  html: "HTML",
  gmailTrigger: "Email trigger",
  googleSheetsTrigger: "Sheet trigger",
}))
  labels.set("n8n-nodes-base." + type, label);
labels.set("@n8n/n8n-nodes-langchain.agent", "AI agent");
labels.set("@n8n/n8n-nodes-langchain.lmChatOpenAi", "Chat model");
function project(raw, anonymous = false) {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).length > 5 * 1024 * 1024)
    throw Error("Use one JSON workflow up to 5 MiB.");
  const bad = () => {
    throw Error("Invalid workflow. Check node names, links and file structure.");
  };
  let flow;
  try {
    flow = JSON.parse(raw);
  } catch {
    bad();
  }
  if (
    !Array.isArray(flow?.nodes) ||
    !flow.nodes.length ||
    !flow.connections ||
    typeof flow.connections !== "object" ||
    Array.isArray(flow.connections)
  )
    bad();
  if (flow.nodes.length > 200) throw Error("Use a workflow of up to 200 nodes.");
  const ids = new Map();
  const nodes = flow.nodes.map((n, i) => {
    if (
      !n ||
      typeof n.name !== "string" ||
      !n.name ||
      ids.has(n.name) ||
      typeof n.type !== "string"
    )
      bad();
    ids.set(n.name, i);
    return anonymous ? "Step" : labels.get(n.type) || "Other";
  });
  const edges = [];
  for (const [name, ports] of Object.entries(flow.connections)) {
    if (!ids.has(name) || !ports || typeof ports !== "object" || Array.isArray(ports)) bad();
    for (const sockets of Object.values(ports)) {
      if (!Array.isArray(sockets)) bad();
      for (const targets of sockets) {
        if (targets === null) continue;
        if (!Array.isArray(targets)) bad();
        for (const t of targets) {
          if (!ids.has(t?.node)) bad();
          if (edges.length >= 500) throw Error("Use a workflow of up to 500 connections.");
          edges.push([ids.get(name), ids.get(t.node)]);
        }
      }
    }
  }
  return { nodes, edges };
}
// Keep exported renderers safe even when called without project().
const allowedLabels = new Set([...labels.values(), "Step", "Other"]);
function checkGraph({ nodes, edges }) {
  if (
    !Array.isArray(nodes) ||
    !nodes.length ||
    nodes.length > 200 ||
    !Array.isArray(edges) ||
    edges.length > 500 ||
    !Array.from(nodes).every((label) => allowedLabels.has(label)) ||
    !Array.from(edges).every(
      (edge) =>
        Array.isArray(edge) &&
        edge.length === 2 &&
        Array.from(edge).every((n) => Number.isInteger(n) && n >= 0 && n < nodes.length),
    )
  )
    throw Error("Expected a projected workflow.");
}
function mermaid({ nodes, edges }, vertical = false) {
  checkGraph({ nodes, edges });
  return (
    [
      vertical ? "flowchart TD" : "flowchart LR",
      ...nodes.map((label, i) => "  n" + i + '["' + (i + 1) + " · " + label + '"]'),
      ...edges.map(([a, b]) => "  n" + a + " --> n" + b),
    ].join("\n") + "\n"
  );
}
// Longest path from a source. Break cycles in input order so the preview always terminates.
function layout({ nodes, edges }) {
  const pending = nodes.map(() => 0),
    level = nodes.map(() => 0),
    done = new Set();
  for (const [, b] of edges) pending[b]++;
  while (done.size < nodes.length) {
    let a = pending.findIndex((count, i) => !count && !done.has(i));
    if (a < 0) a = nodes.findIndex((_, i) => !done.has(i));
    done.add(a);
    for (const [from, b] of edges)
      if (from === a && !done.has(b)) {
        pending[b]--;
        level[b] = Math.max(level[b], level[a] + 1);
      }
  }
  const rows = level.map((l) => level.filter((n) => n === l).length);
  const height = Math.max(300, Math.max(...rows) * 112 + 72);
  const pos = level.map((l, i) => [
    45 + l * 214,
    height / 2 + (level.slice(0, i).filter((n) => n === l).length - (rows[i] - 1) / 2) * 112,
  ]);
  return { pos, width: 246 + 214 * Math.max(...level), height };
}
// Iterative reachability visits a node once, even when a workflow loops.
function analyze(graph) {
  const { nodes, edges } = graph;
  const incoming = nodes.map(() => new Set()),
    outgoing = nodes.map(() => new Set());
  for (const [a, b] of edges) {
    incoming[b].add(a);
    outgoing[a].add(b);
  }
  function walk(start, reverse = false) {
    if (!Number.isInteger(start) || start < 0 || start >= nodes.length)
      throw Error("Invalid step");
    const links = reverse ? incoming : outgoing,
      seen = new Set(),
      queue = [...links[start]];
    while (queue.length) {
      const i = queue.pop();
      if (seen.has(i)) continue;
      seen.add(i);
      for (const n of links[i]) queue.push(n);
    }
    return seen;
  }
  const stats = {
    steps: nodes.length,
    links: edges.length,
    branches: outgoing.filter((set) => set.size > 1).length,
    joins: incoming.filter((set) => set.size > 1).length,
    isolated: nodes.filter((_, i) => !incoming[i].size && !outgoing[i].size).length,
    cyclic: nodes.filter((_, i) => walk(i).has(i)).length,
  };
  return { walk, stats, incoming, outgoing };
}
function focusOn(graph, id) {
  if (id === null) return { visible: new Set(graph.nodes.keys()), before: 0, after: 0 };
  const { walk } = analyze(graph),
    upstream = walk(id, true),
    downstream = walk(id);
  upstream.delete(id);
  downstream.delete(id);
  return {
    visible: new Set([id, ...upstream, ...downstream]),
    before: upstream.size,
    after: downstream.size,
  };
}
function svg(graph, vertical = false, selected = null) {
  checkGraph(graph);
  const grid = layout(graph),
    { visible } = focusOn(graph, selected);
  const cols = Math.max(1, ...grid.pos.map((p) => grid.pos.filter((n) => n[0] === p[0]).length));
  const width = vertical ? cols * 188 + 16 : grid.width;
  const height = vertical ? Math.round((grid.width - 246) / 214) * 112 + 116 : grid.height;
  const pos = vertical
    ? grid.pos.map(([x, y]) => [
        width / 2 - 78 + ((y - grid.height / 2) * 188) / 112,
        58 + ((x - 45) * 112) / 214,
      ])
    : grid.pos;
  const paths = graph.edges.map(([a, b]) => {
    const [x, y] = pos[a],
      [u, v] = pos[b];
    const d = vertical
      ? v > y
        ? `M${x + 78} ${y + 31} C${x + 78} ${y + 57} ${u + 78} ${v - 57} ${u + 78} ${v - 36}`
        : `M${x + 78} ${y + 31} v12 H${x - 10} V${v - 43} H${u + 78} v7`
      : u > x
        ? `M${x + 156} ${y} C${x + 188} ${y} ${u - 32} ${v} ${u - 5} ${v}`
        : `M${x + 156} ${y} h18 V${y + 46} H${u - 20} V${v} h15`;
    const active = visible.has(a) && visible.has(b);
    return `<path d="${d}" fill="none" stroke="${selected === null ? "#7f9a98" : "#087969"}" stroke-width="2.2" opacity="${active ? 1 : 0.2}" marker-end="url(#arrow)"/>`;
  });
  const boxes = graph.nodes.map((name, i) => {
    const [x, y] = pos[i];
    const selectedNode = selected === i;
    const color =
      name === "Step" ? "#405870" : ["#096859", "#364fa2", "#a64e1d", "#723aa1"][i % 4];
    return `<g data-index="${i}" transform="translate(${x} ${y})" opacity="${visible.has(i) ? 1 : 0.29}"><rect x="0" y="-29" width="156" height="62" rx="12" fill="#223d3920"/><rect x="0" y="-31" width="156" height="62" rx="12" fill="${selectedNode ? "#e3fff4" : "#fff"}" stroke="${selectedNode ? "#087969" : "#c3d5d2"}" stroke-width="${selectedNode ? 2.5 : 1}"/><rect x="11" y="-16" width="32" height="32" rx="9" fill="${color}"/><text x="27" y="5" fill="white" text-anchor="middle">${i + 1}</text><text x="51" y="5" fill="#152c2a">${name}</text></g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial,sans-serif" font-size="13" font-weight="600"><defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="1" fill="#cbd9d7"/></pattern><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#648a85"/></marker></defs><rect width="100%" height="100%" fill="#f3f8f7"/><rect width="100%" height="100%" fill="url(#dots)"/>${paths.join("")}${boxes.join("")}</svg>`;
}
if (typeof module !== "undefined") module.exports = { project, mermaid, svg, analyze, focusOn };
