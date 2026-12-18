# Branchprint

[**Open the live demo**](https://branchprint-nadir.nadyi-s-0679.chatgpt.site) · [Mobile view](docs/mobile.png) · [Example workflow](examples/intake.json) · [MIT license](LICENSE)

Turn an n8n export into an SVG, PNG or Mermaid diagram. Trace any step and see which parts of the workflow it touches. Share the diagram while keeping node names, request headers and pinned data out of the export.

![Branchprint showing a seven-step order workflow with one branch and one join](docs/desktop.png)

## Try it in a minute

1. Open the demo and select **Edit fields** on the map. The trace shows two steps before it and two after it. The parallel chat route dims.
2. Turn on **Hide types**. The map and Mermaid text now use numbered steps only.
3. Select **Save SVG** for a scalable handoff, **Save PNG** for a slide or **Mermaid** for a text file. Exports include the whole workflow. The highlight only affects the preview.
4. Switch to **Demo · Retry loop**. Inspect the count of steps in loops and the isolated step.

To use your own workflow, open one n8n JSON export or paste a JSON object with `nodes` and `connections`. For confidential workflows, download the source, extract it and open `index.html` offline.

## Why a separate diagram?

[n8n's guide to exported workflows](https://docs.n8n.io/workflows/export-import/) points out that files can contain credential names and imported request headers. A reviewer who only needs to understand the route can work from a smaller artifact. Branchprint resolves connections using node names, then builds a graph from numeric indices and fixed labels. Unknown types become **Other**.

| Kept in diagrams | Omitted from diagrams |
| --- | --- |
| Node order, graph shape, direction, repeated edges | Workflow title, original node names, notes and coordinates |
| Generic type labels unless hidden | Credentials, IDs, parameters, expressions, request bodies and pinned data |

**Read the diagram before sharing.** The shape and visible categories may reveal business logic. The original workflow is unchanged and may contain secrets. The exported diagram cannot be imported into n8n as an executable workflow.

## Run on your computer

The app uses static HTML, CSS and JavaScript. There are no runtime packages, build steps, accounts or API keys. Use Node.js 22 or 24 for the CLI and tests. Run these commands from the extracted folder.

```sh
node cli.js examples/intake.json > intake.svg
node cli.js examples/intake.json --anonymous --vertical --mermaid > intake.mmd
node cli.js examples/intake.json --stats
node --test
```

The bundled [example SVG](docs/example.svg) is generated from the same intake fixture. The stats command prints

```json
{"steps":4,"links":3,"branches":1,"joins":0,"isolated":0,"cyclic":0}
```

Use `-` for stdin. Invalid input or incompatible flags produce exit code 2. Direct output to a fresh file because shell redirection can truncate an existing file.

## Use the graph in another script

```js
const { readFileSync } = require("node:fs")
const { project, analyze, focusOn, svg } = require("./core")
const graph = project(readFileSync("examples/intake.json", "utf8"), true)
const { stats } = analyze(graph)
const trace = focusOn(graph, 1)
console.log(stats, trace.before, trace.after)
const diagram = svg(graph, true)
```

Indices in JavaScript start at zero. The UI numbers steps from one. Traversal follows edges in both directions separately. Sets prevent repeated visits and terminate cycles. A step on a loop can be both upstream and downstream. The selected step itself is excluded from both totals.

![Tracing Edit fields in the demo](docs/trace.png)

## Boundaries

- One UTF-8 JSON workflow up to 5 MiB, 200 nodes and 500 links. Node names must be unique.
- Branch and join counts use distinct neighbors. Connections from different sockets are flattened. Positions, port types, conditions and execution order are not reproduced.
- Feedback paths and long links may overlap. Use **Actual size** to scroll a large map or render the Mermaid file separately. PNG scaling is bounded by 8,192 pixels per side and approximately 12 megapixels.
- All processing happens in the current tab. Loading a hosted page still contacts its host. See [security notes](SECURITY.md).

## Development

[Contributing](CONTRIBUTING.md) covers local checks and browser screenshots. [Release notes](CHANGELOG.md) describe the current version. This independent project is maintained by Nadir Nawaz and distributed under the [MIT license](LICENSE).
