// Optional contributor utility. Run from the project root after installing Playwright.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
  });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    page.setDefaultTimeout(4500);
    for (const [width, height] of [
      [1360, 940],
      [390, 844],
      [320, 720],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(pathToFileURL("index.html").href);
      const el = (id) => page.locator("#" + id);
      async function save(id) {
        const pending = page.waitForEvent("download");
        await el(id).click();
        const download = await pending;
        return readFileSync(await download.path());
      }
      assert.deepEqual(errors, []);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "Unexpected page overflow at " + width,
      );
      if (width > 320)
        await page.screenshot({
          path: "docs/" + (width === 1360 ? "desktop" : "mobile") + ".png",
          fullPage: true,
        });
      await el("focus").selectOption({ index: 3 });
      assert.match(await el("path").innerText(), /2 upstream/);
      if (width === 1360)
        await page.screenshot({ path: "docs/trace.png", fullPage: true });
      await el("anon").check();
      assert.doesNotMatch(
        (await save("save")).toString(),
        /Webhook|Condition|credentials/,
      );
      assert.match((await save("mmd")).toString(), /Step/);
      const png = await save("png");
      assert.equal(png.toString("ascii", 1, 4), "PNG");
      assert.ok(png.readUInt32BE(16) > 0);
      await el("demo").selectOption({ index: 1 });
      assert.match(await el("kind").innerText(), /Contains loops/);
      await el("paste").click();
      await el("data").fill("bad");
      await el("run").click();
      assert.ok(await el("error").isVisible());
      await el("cancel").click();
      await el("file").setInputFiles("examples/intake.json");
      await page.locator("#focus option").nth(4).waitFor({ state: "attached" });
      await page.waitForFunction(
        () => document.getElementById("focus").length === 5,
      );
      assert.equal(await el("anon").isChecked(), true);
      await el("layout").selectOption({ index: 2 });
      assert.match((await save("mmd")).toString(), /flowchart TD/);
      assert.deepEqual(errors, []);
      console.log("Browser checks passed at width", width);
    }
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
