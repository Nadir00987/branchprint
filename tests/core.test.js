const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { project, svg, mermaid } = require("../core");
const demo = fs.readFileSync("examples/intake.json", "utf8");
const flow = () => JSON.parse(demo);
test("branches preserve both targets", () =>
  assert.deepEqual(project(demo).edges, [
    [0, 1],
    [1, 2],
    [1, 3],
  ]));
test("inputs are absent from both renderers", () => {
  const obj = flow();
  obj.nodes[3].type = "<script>sentinel</script>";
  obj.pinData = { key: "sentinel" };
  for (const render of [svg, mermaid])
    assert.doesNotMatch(
      render(project(JSON.stringify(obj))),
      /sentinel|fictional|demo-id|private-demo|Customer form|Review/,
    );
});
test("anonymous labels", () =>
  assert.deepEqual(project(demo, true).nodes, Array(4).fill("Step")));
test("duplicate names fail", () => {
  const obj = flow();
  obj.nodes.push(obj.nodes[0]);
  assert.throws(() => project(JSON.stringify(obj)));
});
test("dangling references fail", () => {
  const obj = flow();
  obj.nodes.pop();
  assert.throws(() => project(JSON.stringify(obj)));
});
test("nonstandard port names and cycles", () => {
  const obj = flow();
  obj.connections.Save = { ai_tool: [[{ node: "Review" }]] };
  assert.match(svg(project(JSON.stringify(obj))), /<path/);
  assert.equal(project(JSON.stringify(obj)).edges.length, 4);
});
test("invalid JSON does not echo input", () =>
  assert.throws(
    () => project("secret"),
    (e) => !e.message.includes("secret"),
  ));
test("empty graph rejected", () => assert.throws(() => project('{"nodes":[],"connections":{}}')));
test("vertical layout handles a single node", () => {
  const rendered = svg({ nodes: ["Step"], edges: [] }, true);
  assert.doesNotMatch(rendered, /NaN|undefined/);
});
test("CLI anonymous Mermaid contains generic steps", () => {
  const run = require("node:child_process").spawnSync(
    process.execPath,
    ["cli.js", "examples/intake.json", "--anonymous", "--mermaid"],
    { encoding: "utf8" },
  );
  assert.equal(run.status, 0);
  assert.match(run.stdout, /Step/);
  assert.doesNotMatch(run.stdout, /Webhook/);
});
