import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { resolve, sep, join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const site = resolve(process.env.PDF_TEST_SITE || "_site");
const baseurl = process.env.PDF_TEST_BASEURL || "";
let server;
let browser;
let origin;
let output;

before(async () => {
  output = await mkdtemp(join(tmpdir(), "online-cv-pdf-test-"));
  server = createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const relative = pathname.slice(baseurl.length).replace(/^\//, "") || "index.html";
    const filename = ["print", "ats"].includes(relative) ? `${relative}.html` : relative;
    const path = resolve(site, filename);
    if (!pathname.startsWith(`${baseurl}/`) || !path.startsWith(`${site}${sep}`)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const data = await readFile(path);
      const type = path.endsWith(".js") ? "text/javascript" :
        path.endsWith(".css") ? "text/css" : path.endsWith(".html") ? "text/html" : "application/octet-stream";
      response.writeHead(200, { "Content-Type": type }).end(data);
    } catch (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: process.env.PDF_BROWSER_CHANNEL });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  if (output) await rm(output, { recursive: true });
});

const normalize = text => text.replace(/\s/g, "").toLowerCase();

async function checkPdf(path, expected, maxPages = 2) {
  const info = execFileSync("pdfinfo", [path], { encoding: "utf8" });
  const pages = Number(info.match(/Pages:\s+(\d+)/)[1]);
  assert.ok(pages >= 1 && pages <= maxPages, `Unexpected page count: ${pages}`);
  if (maxPages === 2) assert.equal(pages, 2, "The current CV must export as exactly two pages");
  assert.match(info, /595\.28 x 841\.89 pts \(A4\)/);
  assert.ok((await stat(path)).size < 1000000, "Export exceeds 1 MB");
  const text = execFileSync("pdftotext", ["-raw", path, "-"], { encoding: "utf8" });
  for (const entry of expected) {
    assert.ok(normalize(text).includes(normalize(entry)), `Missing PDF content: ${entry}`);
  }
  assert.doesNotMatch(text, /Resume PDF|Generating PDF|PDF ready/);
  const data = await readFile(path);
  assert.ok(data.includes(Buffer.from("/FontFile2")), "Fonts are not embedded");
  assert.ok(data.includes(Buffer.from("/Subtype /Link")), "Links are not clickable");
  const bounds = execFileSync("pdftotext", ["-bbox", path, "-"], { encoding: "utf8" });
  for (const word of bounds.matchAll(/<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)"/g)) {
    assert.ok(Number(word[1]) >= 0 && Number(word[2]) >= 0 &&
      Number(word[3]) <= 595.29 && Number(word[4]) <= 841.90, "Text is clipped outside A4 bounds");
  }
  assert.ok(text.split("\f").filter(page => page.trim()).every(page => page.trim().length > 80), "Empty PDF page");
  return text;
}

test("click generates a fresh complete PDF without fetching a static PDF", async () => {
  const page = await browser.newPage();
  try {
    const requests = [];
    const errors = [];
    page.on("request", request => requests.push(request.url()));
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*.pdf", route => route.abort());
    await page.goto(`${origin}${baseurl}/`);
    assert.ok(!requests.some(url => url.endsWith("pdf-engine.js")), "PDF engine loaded before export");
    const expected = await page.locator(".name, .ats-name, .profile-summary p, .summary p, .degree, .job-title, .cert-title, .project-title, .level-title, .details p, .details li, .project-tagline")
      .allTextContents();
    await page.route(`**${baseurl}/print`, async route => {
      const response = await route.fetch();
      const html = (await response.text()).replace("Professional Experience", "Professional Experience Fresh export verification");
      await route.fulfill({ response, body: html });
    });
    const downloadPromise = page.waitForEvent("download");
    await page.locator("[data-resume-pdf]:not([href$='/ats'])").click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), "hyoussef-online-cv.pdf");
    const path = join(output, "desktop.pdf");
    await download.saveAs(path);
    await checkPdf(path, [...expected, "Fresh export verification"]);
    const iconCount = await page.locator(".contact-list li:not(.pdf) i").count();
    const embeddedImages = execFileSync("pdfimages", ["-list", path], { encoding: "utf8" }).trim().split("\n").length - 2;
    assert.ok(embeddedImages >= iconCount, `Contact icons missing from the PDF: ${embeddedImages} images for ${iconCount} icons`);
    await page.waitForFunction(() => document.querySelector("[data-resume-pdf]:not([href$='/ats'])").parentElement.querySelector("[data-pdf-status]").textContent === "PDF ready.");
    assert.equal(await page.locator("iframe").count(), 0);
    assert.ok(!requests.some(url => /\.pdf(?:$|\?)/.test(url)));
    assert.ok(requests.every(url => url.startsWith(origin)), "Export used an external service");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("the ATS version exports a two-page PDF with plain, extractable text", async () => {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}${baseurl}/ats`);
    assert.equal(await page.locator("body.theme-ats").count(), 1);
    assert.equal(await page.locator("img").count(), 0, "The ATS page must not contain images");
    const downloadPromise = page.waitForEvent("download");
    await page.locator("[data-resume-pdf]").click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), "hyoussef-online-cv-ats.pdf");
    const path = join(output, "ats.pdf");
    await download.saveAs(path);
    const text = await checkPdf(path, ["Professional Summary", "Professional Experience", "Education", "Core Competencies"]);
    assert.doesNotMatch(text, /\b[A-Z] [A-Z] [A-Z] [A-Z]\b/, "Headings must not be letter-spaced");
  } finally {
    await page.close();
  }
});

test("mobile export keeps the desktop PDF layout without changing the visible page", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    let downloads = 0;
    page.on("download", () => downloads++);
    await page.goto(`${origin}${baseurl}/`);
    await page.locator("[data-resume-pdf]:not([href$='/ats'])").scrollIntoViewIfNeeded();
    const before = await page.locator(".wrapper").boundingBox();
    const downloadPromise = page.waitForEvent("download");
    await page.locator("[data-resume-pdf]:not([href$='/ats'])").click();
    await page.locator("[data-resume-pdf]:not([href$='/ats'])").click();
    const download = await downloadPromise;
    const path = join(output, "mobile.pdf");
    await download.saveAs(path);
    await checkPdf(path, ["Houssem YOUSSEF", "Managing a Data Science Project (RS 1527)"].map(text => text.toUpperCase()));
    await page.waitForFunction(() => !document.querySelector("[data-resume-pdf]:not([href$='/ats'])").hasAttribute("aria-busy"));
    assert.deepEqual(await page.locator(".wrapper").boundingBox(), before);
    assert.equal(await page.locator("iframe").count(), 0);
    assert.equal(downloads, 1);
  } finally {
    await page.close();
  }
});

test("PDF engine failure is visible and cleans up the export frame", async () => {
  const page = await browser.newPage();
  try {
    await page.route("**/pdf-engine.js", route => route.abort());
    await page.goto(`${origin}${baseurl}/`);
    await page.locator("[data-resume-pdf]:not([href$='/ats'])").click();
    await page.waitForFunction(() => document.querySelector("[data-resume-pdf]:not([href$='/ats'])").parentElement.querySelector("[data-pdf-status]").getAttribute("role") === "alert");
    assert.match(await page.locator("[data-pdf-status]").first().textContent(), /PDF generation failed/);
    assert.equal(await page.locator("[data-resume-pdf]:not([href$='/ats'])").getAttribute("aria-busy"), null);
    assert.equal(await page.locator("iframe").count(), 0);
  } finally {
    await page.close();
  }
});

test("without JavaScript the link opens the current printable page", async () => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto(`${origin}${baseurl}/`);
    await page.locator("[data-resume-pdf]:not([href$='/ats'])").click();
    await page.waitForURL(`${origin}${baseurl}/print`);
  } finally {
    await page.close();
  }
});

test("an oversized experience paginates without losing its final text", async () => {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}${baseurl}/print`);
    const base64 = await page.evaluate(async baseurl => {
      const paragraph = document.createElement("p");
      paragraph.textContent = `${"Extended engineering experience. ".repeat(180)}End of extended experience.`;
      document.querySelector(".experiences-section .details").append(paragraph);
      const { createResumePdf } = await import(`${baseurl}/assets/js/pdf-engine.js`);
      const blob = await createResumePdf(document);
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    }, baseurl);
    const path = join(output, "extended.pdf");
    await writeFile(path, Buffer.from(base64, "base64"));
    await checkPdf(path, ["End of extended experience.", "SAP Solution Manager"], 10);
  } finally {
    await page.close();
  }
});
