const test = require("node:test"),
  assert = require("node:assert/strict");
const { svg, mermaid, analyze, focusOn, project } = require("../core");
const graph = {
  nodes: Array(6).fill("Step"),
  edges: [
    [0, 1],
    [1, 2],
    [1, 3],
    [2, 4],
    [3, 4],
  ],
};
test("branch, merge and isolation counts", () =>
  assert.deepEqual(analyze(graph).stats, {
    steps: 6,
    links: 5,
    branches: 1,
    joins: 1,
    cyclic: 0,
    isolated: 1,
  }));
test("trace excludes siblings and unrelated nodes", () => {
  const result = focusOn(graph, 2);
  assert.deepEqual([...result.visible].sort(), [0, 1, 2, 4]);
  assert.equal(result.before, 2);
  assert.equal(result.after, 1);
});
test("loops can return to the source without counting the source in its own trace", () => {
  const cycle = {
    nodes: ["Step", "Step", "Step"],
    edges: [
      [0, 1],
      [1, 0],
      [1, 2],
    ],
  };
  assert.equal(analyze(cycle).stats.cyclic, 2);
  assert.equal(focusOn(cycle, 0).before, 1);
});
test("parallel edges do not inflate branch counts", () =>
  assert.equal(
    analyze({
      nodes: ["Step", "Step"],
      edges: [
        [0, 1],
        [0, 1],
      ],
    }).stats.branches,
    0,
  ));
test("self-loop and invalid selection", () => {
  const loop = { nodes: ["Step"], edges: [[0, 0]] };
  assert.equal(analyze(loop).stats.cyclic, 1);
  assert.match(svg(loop, true), /marker-end/);
  assert.throws(() => focusOn(loop, 3));
});
test("renderers independently reject untrusted labels and malformed endpoints", () => {
  for (const fn of [svg, mermaid]) {
    assert.throws(() => fn({ nodes: ["<fake>"], edges: [] }));
    assert.throws(() => fn({ nodes: ["Step"], edges: [[0, "unknown"]] }));
  }
});
test("vertical orientation affects Mermaid", () =>
  assert.match(mermaid(graph, true), /^flowchart TD/));
test("byte limit checked before parsing", () =>
  assert.throws(() => project("a".repeat(5242881)), /MiB/));
test("CLI reads standard input and returns anonymous counts", () => {
  const result = require("node:child_process").spawnSync(
    process.execPath,
    ["cli.js", "-", "--stats"],
    { input: require("node:fs").readFileSync("examples/intake.json"), encoding: "utf8" },
  );
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).branches, 1);
});
