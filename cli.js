"use strict";
const { project, mermaid, svg, analyze } = require("./core");
const fs = require("node:fs");
const [file, ...flags] = process.argv.slice(2);
try {
  const has = (flag) => flags.includes("--" + flag);
  if (
    !file ||
    flags.some((f) => !["--anonymous", "--vertical", "--mermaid", "--stats"].includes(f)) ||
    (has("stats") && has("mermaid"))
  )
    throw Error();
  const graph = project(fs.readFileSync(file === "-" ? 0 : file, "utf8"), has("anonymous"));
  const out = has("stats")
    ? JSON.stringify(analyze(graph).stats, null, 2) + "\n"
    : has("mermaid")
      ? mermaid(graph, has("vertical"))
      : svg(graph, has("vertical"));
  process.stdout.write(out);
} catch {
  console.error(
    "Check the workflow and arguments. Usage: node cli.js file.json [--anonymous] [--vertical] [--mermaid | --stats]",
  );
  process.exitCode = 2;
}
