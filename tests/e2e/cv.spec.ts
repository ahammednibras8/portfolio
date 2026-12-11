import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

for (const mode of ["mouse", "keyboard", "touch", "no JavaScript"] as const) {
  test(`the CV downloads with ${mode} while analytics is blocked`, async ({
    browser,
    baseURL,
  }) => {
    if (!baseURL) throw new Error("CV tests require the configured site URL.");
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: mode !== "no JavaScript",
      hasTouch: mode === "touch",
      viewport:
        mode === "touch"
          ? { width: 390, height: 844 }
          : { width: 1280, height: 800 },
    });
    try {
      await context.route(/^https:\/\/(cloud|gateway)\.umami\.is\//, (route) =>
        route.abort(),
      );
      const page = await context.newPage();
      await page.goto("/");
      const link = page.getByRole("link", {
        name: "Download CV (PDF)",
        exact: true,
      });
      await expect(link).toHaveAttribute("href", "/ahammed-nibras-cv.pdf");
      await expect(link).toHaveAttribute("download", "ahammed-nibras-cv.pdf");
      await expect(link).not.toHaveAttribute("target");
      await expect(link).not.toHaveAttribute("aria-describedby");
      const box = await link.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      // Native downloads can bypass Playwright request events and routing.
      // Check the browser's download, its URL, and actual received file instead.
      const downloadUrls: string[] = [];
      page.on("download", (download) => downloadUrls.push(download.url()));
      const downloaded = page.waitForEvent("download");
      if (mode === "keyboard") {
        await link.focus();
        await expect(link).toHaveCSS("outline-style", "solid");
        await page.keyboard.press("Enter");
      } else if (mode === "touch") {
        await link.tap();
      } else {
        await link.click();
      }
      const download = await downloaded;
      expect(download.suggestedFilename()).toBe("ahammed-nibras-cv.pdf");
      expect(await download.failure()).toBeNull();
      const path = await download.path();
      if (!path) throw new Error("The CV download did not produce a file.");
      const bytes = await readFile(path);
      expect(bytes.equals(await readFile("public/ahammed-nibras-cv.pdf"))).toBe(
        true,
      );
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
      expect(downloadUrls).toEqual([
        new URL("/ahammed-nibras-cv.pdf", baseURL).href,
      ]);
      await expect(page).toHaveURL("/");
      expect(context.pages()).toHaveLength(1);
    } finally {
      await context.close();
    }
  });
}

test("the static HTML and PDF are available together", async ({ request }) => {
  const homepage = await request.get("/");
  expect(await homepage.text()).toContain('href="/ahammed-nibras-cv.pdf"');
  const pdf = await request.get("/ahammed-nibras-cv.pdf");
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect(
    (await pdf.body()).equals(await readFile("public/ahammed-nibras-cv.pdf")),
  ).toBe(true);
});
