import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL, URL } from "node:url";

/* global document */

// Export for review only. Publication is a separate owner-approved file copy.
const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "temp/cv/ahammed-nibras-cv.pdf");
const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  // The source needs only local font files; never load analytics or remote assets.
  await page.route(/^https?:/, (route) => route.abort());
  await page.goto(pathToFileURL(resolve(root, "docs/cv.html")).href);
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => document.fonts.ready);
  const fits = await page.evaluate(() => {
    const pageHeight = (263 / 25.4) * 96;
    return document.body.getBoundingClientRect().height <= pageHeight;
  });
  if (!fits) throw new Error("CV exceeds one A4 page; edit the source first.");

  await mkdir(dirname(output), { recursive: true });
  await page.pdf({
    path: output,
    preferCSSPageSize: true,
    displayHeaderFooter: false,
    tagged: true,
    outline: true,
  });
} finally {
  await browser.close();
}
