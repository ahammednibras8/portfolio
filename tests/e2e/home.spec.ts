import { expect, test } from "@playwright/test";
import { pressTab } from "../helpers/keyboard";

const homepageTitle = "Ahammed Nibras — Software developer";
const homepageDescription =
  "Ahammed Nibras is a software developer who builds AI products and the systems that keep them running.";
const siteOrigin = new URL(process.env.SITE_URL ?? "").origin;

test("the homepage introduces Nibras, experience, and contact", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle(homepageTitle);
  await expect(
    page.getByRole("heading", { level: 1, name: "Hi, I’m Ahammed Nibras." }),
  ).toBeVisible();
  await expect(page.locator("main > section > h2")).toHaveText([
    "Writing",
    "Experience",
    "Contact",
  ]);
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link"),
  ).toHaveText(["Blog"]);
  await expect(page.getByRole("radio", { name: "System" })).toBeChecked();
  await expect(
    page.getByRole("link", { name: "Ahammed Nibras Software developer" }),
  ).toHaveAttribute("href", "/");
  await expect(page.locator(".experience-list h3")).toHaveText([
    "Developer · Insource Data",
    "Intern · NysaClan",
  ]);
  await expect(page.locator(".experience-dates")).toHaveText([
    "Dec 2025 — Dec 2026",
    "Jun 2025 — Sep 2025",
  ]);
  const writing = page.getByRole("region", { name: "Writing" });
  await expect(writing.getByRole("heading", { level: 3 })).toHaveText([
    "This Time, I Let the AI Answer",
    "I Use AI SDKs at Work, So I Decided to Build My Own",
    "Why I’m writing about the software I build",
  ]);
  await expect(writing.locator("time")).toHaveText([
    "Dec 21, 2026",
    "Dec 19, 2026",
    "Dec 12, 2026",
  ]);
  await expect(
    writing.getByRole("link", { name: "This Time, I Let the AI Answer" }),
  ).toHaveAttribute(
    "href",
    "https://blog.ahammednibras.com/articles/this-time-i-let-the-ai-answer/",
  );
  await expect(page.locator(".site-footer-location")).toHaveText(
    "Ahammed Nibras · Kozhikode, Kerala, India",
  );
});

test("shared navigation and page content work without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/");

    await expect(
      page.getByRole("navigation", { name: "Primary" }).getByRole("link"),
    ).toHaveText(["Blog"]);
    await expect(page.locator("[data-theme-picker]")).toBeHidden();
    await expect(
      page.getByRole("heading", { level: 1, name: "Hi, I’m Ahammed Nibras." }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("the homepage publishes canonical, social, and favicon metadata", async ({
  page,
  request,
}) => {
  await page.goto("/");

  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    homepageDescription,
  );
  await expect(page.locator('meta[name="author"]')).toHaveAttribute(
    "content",
    "Ahammed Nibras",
  );

  const canonicalLink = page.locator('link[rel="canonical"]');
  await expect(canonicalLink).toHaveCount(1);

  await expect(canonicalLink).toHaveAttribute("href", `${siteOrigin}/`);

  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
    "content",
    "Ahammed Nibras",
  );
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
    "content",
    "website",
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    homepageTitle,
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    homepageDescription,
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    `${siteOrigin}/`,
  );

  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary",
  );
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
    "content",
    homepageTitle,
  );
  await expect(
    page.locator('meta[name="twitter:description"]'),
  ).toHaveAttribute("content", homepageDescription);

  for (const path of ["/favicon.ico", "/favicon.svg"]) {
    await expect(page.locator(`link[rel="icon"][href="${path}"]`)).toHaveCount(
      1,
    );
    const response = await request.get(path);

    expect(response.ok()).toBe(true);
    expect((await response.body()).byteLength).toBeGreaterThan(0);
  }
});

test("the 320px layout keeps profile and contact paths usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
  await expect(
    page.getByRole("link", { name: "GitHub", exact: true }),
  ).toBeInViewport();
  await expect(
    page.getByRole("link", { name: "LinkedIn", exact: true }),
  ).toBeInViewport();
  await expect(
    page.getByRole("link", { name: "Download CV (PDF)", exact: true }),
  ).toBeInViewport();
  await expect(page.locator("[itemprop='email']")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy email address" }),
  ).toBeVisible();
});

test("the homepage exposes a complete keyboard path", async ({
  browserName,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Copy email address" }),
  ).toBeVisible();
  const focusOrder = [
    page.getByRole("link", { name: "Ahammed Nibras Software developer" }),
    page
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", { name: "Blog" }),
    page.getByRole("radio", { name: "System" }),
    page.getByRole("link", { name: "GitHub", exact: true }),
    page.getByRole("link", { name: "LinkedIn", exact: true }),
    page.getByRole("link", { name: "Download CV (PDF)", exact: true }),
    page.getByRole("link", { name: "This Time, I Let the AI Answer" }),
    page.getByRole("link", {
      name: "I Use AI SDKs at Work, So I Decided to Build My Own",
    }),
    page.getByRole("link", {
      name: "Why I’m writing about the software I build",
    }),
    page.getByRole("link", { name: "Read all writing" }),
    page.getByRole("link", { name: "Insource Data", exact: true }),
    page.getByRole("link", { name: "NysaClan", exact: true }),
    page.getByRole("button", { name: "Copy email address" }),
    page.getByRole("link", { name: "Write in Gmail" }),
    page.getByRole("link", { name: "Open email app" }),
    page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Privacy", exact: true }),
  ];
  await expect(
    page.locator("a, button:not([hidden]), input[type=radio]:checked"),
  ).toHaveCount(focusOrder.length);
  for (const control of focusOrder) {
    await pressTab(page, browserName);
    await expect(control).toBeFocused();
  }
});

test("reduced motion removes link and control animations", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const reducedMotion = await page
    .locator("a, button, .theme-picker label")
    .evaluateAll((links) =>
      links.map((link) => ({
        animationName: getComputedStyle(link).animationName,
        transitionDuration: getComputedStyle(link).transitionDuration,
      })),
    );

  expect(
    new Set(reducedMotion.map(({ animationName }) => animationName)),
  ).toEqual(new Set(["none"]));
  expect(
    new Set(reducedMotion.map(({ transitionDuration }) => transitionDuration)),
  ).toEqual(new Set(["0s"]));
});

test("forced colors preserve link and keyboard-focus visibility", async ({
  browserName,
  page,
}) => {
  test.skip(
    browserName !== "chromium",
    "Forced-colors emulation is Chromium-only.",
  );

  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  await page.keyboard.press("Tab");

  const firstLink = page.getByRole("link", {
    name: "Ahammed Nibras Software developer",
  });
  const contactLink = page.getByRole("link", { name: "Open email app" });
  await expect(firstLink).toBeFocused();
  await expect(firstLink).toHaveCSS("outline-style", "solid");
  expect(
    await firstLink.evaluate((link) =>
      Number.parseFloat(getComputedStyle(link).outlineWidth),
    ),
  ).toBeGreaterThan(0);

  const bodyColor = await page.evaluate(
    () => getComputedStyle(document.body).color,
  );
  await expect(contactLink).not.toHaveCSS("color", bodyColor);
});

test("the theme picker follows the system and persists explicit choices", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const picker = page.getByRole("group", { name: "Appearance" });
  const system = picker.getByRole("radio", { name: "System" });
  const light = picker.getByRole("radio", { name: "Light" });
  const dark = picker.getByRole("radio", { name: "Dark" });
  await expect(system).toBeChecked();
  for (const icon of ["monitor", "sun", "moon"]) {
    await expect(picker.locator(`svg.lucide-${icon}`)).toBeVisible();
  }
  await expect(page.locator("meta[data-theme-color]")).toHaveAttribute(
    "content",
    "#19181b",
  );
  const darkCanvas = await page
    .locator("body")
    .evaluate((body) => getComputedStyle(body).backgroundColor);

  await page.emulateMedia({ colorScheme: "light" });
  await expect
    .poll(() =>
      page
        .locator("body")
        .evaluate((body) => getComputedStyle(body).backgroundColor),
    )
    .not.toBe(darkCanvas);
  await expect(page.locator("meta[data-theme-color]")).toHaveAttribute(
    "content",
    "#f3f1ed",
  );
  const lightCanvas = await page
    .locator("body")
    .evaluate((body) => getComputedStyle(body).backgroundColor);

  await picker.locator("svg.lucide-moon").click();
  await expect(dark).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("meta[data-theme-color]")).toHaveAttribute(
    "content",
    "#19181b",
  );
  await expect
    .poll(() =>
      page
        .locator("body")
        .evaluate((body) => getComputedStyle(body).backgroundColor),
    )
    .not.toBe(lightCanvas);
  expect(
    await page.evaluate(() => localStorage.getItem("portfolio-appearance")),
  ).toBe("dark");

  await page.reload();
  await expect(dark).toBeChecked();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("body")).toHaveCSS("background-color", darkCanvas);
  await dark.press("ArrowLeft");
  await expect(light).toBeFocused();
  await expect(light).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await light.press("ArrowLeft");
  await expect(system).toBeChecked();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await expect(page.locator("meta[data-theme-color]")).toHaveAttribute(
    "content",
    "#f3f1ed",
  );
  expect(
    await page.evaluate(() => localStorage.getItem("portfolio-appearance")),
  ).toBeNull();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("body")).toHaveCSS("background-color", darkCanvas);
  await expect(page.locator("meta[data-theme-color]")).toHaveAttribute(
    "content",
    "#19181b",
  );
});

test("the contact links expose their real destinations", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("link", { name: "Open email app" }),
  ).toHaveAttribute("href", "mailto:ahammednibras737@gmail.com");
  await expect(page.getByRole("link", { name: "GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/ahammednibras8",
  );
  await expect(page.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
    "href",
    "https://linkedin.com/in/ahammednibras8",
  );
});
