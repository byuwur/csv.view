/*
 * File: __tests__/rendering.cjs
 * Desc: Bounded, offline checks for the public CSV renderer contract.
 * Deps: node:assert/strict, node:path, node:test, playwright.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */
const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { chromium, firefox, webkit } = require("playwright");
const engine = process.env.BROWSER_ENGINE || "chromium";
assert.ok(["chromium", "firefox", "webkit"].includes(engine), "Unsupported BROWSER_ENGINE");

test("CSV library", { timeout: 30000 }, async (t) => {
  const browser = await { chromium, firefox, webkit }[engine].launch({
    timeout: 10000,
    ...(engine === "chromium" ? { channel: process.env.BROWSER_CHANNEL, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {})
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Load authored files directly; CDN availability is not part of this contract.
  await page.route("**/*", (route) => route.abort());
  // ===== BROWSER FIXTURE =====
  await page.setContent(/* HTML */ `
    <!doctype html>
    <meta charset="UTF-8" />
    <div id="viewer"></div>
  `);
  await page.addStyleTag({ path: path.join(__dirname, "../csv.css") });
  await page.addScriptTag({ path: path.join(__dirname, "../csv.js") });
  await page.evaluate(() => {
    window.root = document.getElementById("viewer");
  });

  // ===== RENDERING BEHAVIOR =====
  await t.test("parses quoted fields and renders searchable rows", async () => {
    const parsed = await page.evaluate(() => byCSVviewer.parse('name,note\r\n"A,B","a""b\r\nc"\r\nSam,ready'));
    assert.deepEqual(parsed, {
      columns: ["name", "note"],
      rows: [
        ["A,B", 'a"b\r\nc'],
        ["Sam", "ready"]
      ]
    });
    await page.evaluate(() => byCSVviewer(root, "name,note\nAmy,ready\nSam,waiting", { search: true, animations: false }).ready);
    assert.equal(await page.locator("tbody tr").count(), 2);
    await page.getByRole("searchbox").fill("Sam");
    await page.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1);
    assert.match(await page.locator("tbody").textContent(), /Sam/);
  });

  await t.test("rejects malformed CSV and renders cell markup as text", async () => {
    assert.equal(await page.evaluate(() => byCSVviewer(root, 'name\n"unclosed').ready), false);
    assert.equal(await page.evaluate(() => byCSVviewer(root, 'name\n"<img src=""x"" onerror=""window.injected=1"">"').ready), true);
    assert.equal(await page.locator("#viewer img").count(), 0);
    assert.match(await page.locator("tbody").textContent(), /<img/);
    assert.equal(await page.evaluate(() => window.injected), undefined);
  });

  await t.test("column headings and filters stay aligned while the table scrolls on both axes", async () => {
    await page.evaluate(async () => {
      root.style.width = "20rem";
      const rows = Array.from({ length: 70 }, (_, i) => ({ name: `Item ${i}`, note: "wide column ".repeat(10) }));
      await byCSVviewer(root, rows, { columnFilters: true, pagination: false }).ready;
    });
    for (const height of ["auto", "16rem"]) {
      const layout = await page.evaluate((height) => {
        root.style.height = height;
        const scroll = root.querySelector(".byCSVscroll");
        const table = scroll.querySelector("table");
        scroll.scrollTo(60, 180);
        const labels = table.tHead.rows[0].getBoundingClientRect();
        const filters = table.tHead.rows[1].getBoundingClientRect();
        const viewport = scroll.getBoundingClientRect();
        return {
          scrolled: scroll.scrollTop === 180 && scroll.scrollLeft === 60,
          labelsAtTop: Math.abs(labels.top - viewport.top) <= 1,
          filtersBelowLabels: Math.abs(filters.top - labels.bottom) <= 1,
          aligned: table.tHead.rows[0].cells[1].getBoundingClientRect().left === table.tBodies[0].rows[0].cells[1].getBoundingClientRect().left,
          fitsHost: viewport.bottom <= root.getBoundingClientRect().bottom
        };
      }, height);
      assert.deepEqual(layout, { scrolled: true, labelsAtTop: true, filtersBelowLabels: true, aligned: true, fitsHost: true }, height);
    }
    await page.evaluate(() => {
      root.style.width = "";
      root.style.height = "";
    });
  });

  await t.test("a bounded embed reserves space for host and viewer controls", async () => {
    const result = await page.evaluate(async () => {
      const host = document.createElement("section");
      host.style.cssText = "height: 26rem; width: 22rem; display: flex; flex-direction: column";
      const title = document.createElement("header");
      title.textContent = "Report";
      const viewer = document.createElement("div");
      host.append(title, viewer);
      root.after(host);
      const rows = Array.from({ length: 70 }, (_, i) => ({ name: `Item ${i}`, score: i }));
      const csv = byCSVviewer(viewer, rows, { columnsButton: true, search: true, columnFilters: true, controlsPosition: "bottom", animations: false });
      await csv.ready;
      const scroll = viewer.querySelector(".byCSVscroll");
      const initial = scroll.clientHeight;
      const titleHeight = title.clientHeight;
      title.style.paddingBottom = "3rem";
      const afterTitle = scroll.clientHeight;
      const headerFits = afterTitle < initial && Math.abs(initial - afterTitle - (title.clientHeight - titleHeight)) <= 1;
      viewer.querySelector(".byCSVcolumns").open = true;
      const controlsFit = scroll.clientHeight < afterTitle && viewer.scrollHeight === viewer.clientHeight && host.scrollHeight === host.clientHeight;
      scroll.scrollTop = scroll.scrollHeight;
      const lastRow = scroll.querySelector("tbody tr:last-child").getBoundingClientRect();
      const lastRowVisible = Math.abs(lastRow.bottom - (scroll.getBoundingClientRect().top + scroll.clientHeight)) <= 1;
      csv.destroy();
      host.remove();
      return { headerFits, controlsFit, lastRowVisible };
    });
    assert.deepEqual(result, { headerFits: true, controlsFit: true, lastRowVisible: true });
  });

  await t.test("replacement and disposal respect the current instance", async () => {
    const result = await page.evaluate(async () => {
      const old = byCSVviewer(root, "name\nold");
      await old.ready;
      const current = byCSVviewer(root, "name\ncurrent");
      const ready = await current.ready;
      old.destroy();
      const preserved = root.textContent.includes("current");
      current.destroy();
      return { ready, preserved, empty: root.childNodes.length === 0 };
    });
    assert.deepEqual(result, { ready: true, preserved: true, empty: true });
  });

  await t.test("loads a source URL through the public API", async () => {
    const url = "https://files.test/sample";
    await page.route(url, (route) =>
      route.fulfill({
        contentType: "text/plain",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: "title,value\nA,42"
      })
    );
    const displayed = await page.evaluate(async (url) => {
      const viewer = byCSVviewer(root, url);
      const copy = root.querySelector(".byVIEWcopy");
      if (!copy.disabled) throw new Error("Copy enabled before loading");
      const ready = await viewer.ready;
      if (copy.disabled) throw new Error("Copy disabled after loading");
      return ready && root.textContent;
    }, url);
    assert.match(displayed, /A/);
    assert.match(displayed, /42/);
  });

  await t.test("copy stays unavailable after a failed load and a toolbar rebuild", async () => {
    const url = "https://files.test/missing";
    await page.route(url, (route) => route.fulfill({ status: 404, headers: { "Access-Control-Allow-Origin": "*" } }));
    const ready = await page.evaluate(async (url) => {
      const viewer = byCSVviewer(root, url, { copyButton: false });
      const result = await viewer.ready;
      viewer.setOptions({ copyButton: true });
      return result;
    }, url);
    assert.equal(ready, false);
    assert.equal(await page.locator(".byVIEWcopy").isDisabled(), true);
  });

  await t.test("the limit counts data rows independently of a header row", async () => {
    const count = await page.evaluate(() => {
      const rows = [["header"], ...Array(100000).fill(["x"])];
      const valid = byCSVviewer.parse(rows).rows.length;
      try {
        byCSVviewer.parse(rows, { headers: false });
      } catch (error) {
        return [valid, error.name];
      }
    });
    assert.deepEqual(count, [100000, "RangeError"]);
  });

  await t.test("hidden column filters can be cleared without showing the column", async () => {
    await page.evaluate(() => byCSVviewer(root, "Name,Group\nAda,A\nBen,B", { columnFilters: true, columnsButton: true }).ready);
    await page.getByLabel("Filter Group").fill("B");
    await page.waitForSelector("tbody tr:only-child");
    await page.locator(".byCSVcolumns summary").click();
    await page.locator(".byCSVcolumns input").nth(1).uncheck();
    const clear = page.getByRole("button", { name: "Clear hidden column filters" });
    assert.equal(await page.locator("tbody tr").count(), 1);
    await clear.click();
    await page.waitForSelector("tbody tr:nth-child(2)");
    assert.equal(await clear.isVisible(), false);
    assert.equal(await page.locator("tbody tr:first-child td").count(), 1);
  });

  assert.deepEqual(errors, [], "No uncaught browser errors");
});
