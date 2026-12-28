import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { promisify } from "node:util";
import { expect, test, type Page, type Route } from "@playwright/test";

const run = promisify(execFile);
let buildDirectory = "";

const homepagePayload = {
  website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f",
  hostname: "ahammednibras.com",
  url: "/",
  title: "Ahammed Nibras — Software developer",
  language: "en-GB",
  screen: "1440x900",
  referrer: "",
};

type AnalyticsWindow = Window & {
  portfolioAnalyticsBeforeSend?: (
    type: string,
    input: unknown,
  ) => Record<string, unknown> | false;
  umami?: { track: (payload: Record<string, unknown>) => unknown };
  testPageviews?: Record<string, unknown>[];
  testPolicyViolations?: { directive: string; url: string }[];
};

// Each project builds both settings once; do not change source or the local env.
test.describe.configure({ mode: "default" });
test.use({ locale: "en-GB", screen: { width: 1440, height: 900 } });
test.beforeAll(async () => {
  test.setTimeout(120_000);
  buildDirectory = await mkdtemp(join(tmpdir(), "portfolio-analytics-"));
  for (const enabled of ["false", "true"]) {
    await run(
      "pnpm",
      ["exec", "astro", "build", "--outDir", join(buildDirectory, enabled)],
      {
        env: { ...process.env, PUBLIC_ANALYTICS_ENABLED: enabled },
        timeout: 60_000,
      },
    );
  }
});

test.afterAll(async () => {
  if (buildDirectory)
    await rm(buildDirectory, { recursive: true, force: true });
});

async function visitBuild(
  page: Page,
  enabled: string,
  destination: string,
  policy: string,
  respondToExternal?: (route: Route) => Promise<void>,
) {
  const externalRequests: string[] = [];
  const origin = new URL(destination).origin;
  const contentTypes: Record<string, string> = {
    ".html": "text/html",
    ".js": "application/javascript",
    ".css": "text/css",
    ".woff2": "font/woff2",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".pdf": "application/pdf",
  };
  const documents: Record<string, string> = {
    "/": "index.html",
    "/privacy/": "privacy/index.html",
    "/ahammed-nibras-cv.pdf": "ahammed-nibras-cv.pdf",
  };

  // Serve actual build files at each origin without visiting the live website.
  // Preserve the deployed policy and prevent every external request escaping.
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      externalRequests.push(url.href);
      if (respondToExternal) await respondToExternal(route);
      else await route.abort();
      return;
    }

    const isDocument = route.request().resourceType() === "document";
    const filename = isDocument
      ? (documents[url.pathname] ?? "404.html")
      : url.pathname.slice(1);
    await route.fulfill({
      status: isDocument && !documents[url.pathname] ? 404 : 200,
      contentType:
        contentTypes[extname(filename)] ?? "application/octet-stream",
      headers: { "content-security-policy": policy },
      body: await readFile(join(buildDirectory, enabled, filename)),
    });
  });

  await page.goto(destination);
  return externalRequests;
}

for (const enabled of ["false", "true"] as const) {
  test(`the privacy notice reflects analytics ${enabled} without loading the tracker`, async ({
    page,
    request,
  }) => {
    const response = await request.get("/");
    const externalRequests = await visitBuild(
      page,
      enabled,
      "https://ahammednibras.com/privacy/?private=value#questions",
      response.headers()["content-security-policy"] ?? "",
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
    await expect(page.locator("body")).not.toHaveAttribute(
      "data-analytics-path",
    );
    await expect(page.locator(".introduction > p").first()).toHaveText(
      enabled === "true"
        ? "Optional analytics is configured for the production homepage."
        : "Analytics collection is currently disabled.",
    );
    await expect(
      page.locator('script[src="https://cloud.umami.is/script.js"]'),
    ).toHaveCount(0);
    expect(externalRequests).toEqual([]);
  });
}

for (const [enabled, destination] of [
  ["false", "https://ahammednibras.com/"],
  ["true", "http://127.0.0.1:4322/"],
  ["true", "https://feedback.ahammed-nibras.pages.dev/"],
  ["true", "https://ahammednibras.com.preview.example/"],
  ["true", "http://ahammednibras.com/"],
  ["true", "https://ahammednibras.com/404.html"],
  ["true", "https://ahammednibras.com/missing/"],
] as const) {
  test(`analytics ${enabled} does not load on ${destination}`, async ({
    page,
    request,
  }) => {
    const response = await request.get("/");
    const policy = response.headers()["content-security-policy"];
    expect(policy).toBeTruthy();
    const externalRequests = await visitBuild(
      page,
      enabled,
      destination,
      policy ?? "",
    );

    await expect(
      page.locator('script[src="https://cloud.umami.is/script.js"]'),
    ).toHaveCount(0);
    expect(externalRequests).toEqual([]);
  });
}

test("the enabled production homepage configures manual tracking at the permitted URLs", async ({
  page,
  request,
}) => {
  const response = await request.get("/");
  const policy = response.headers()["content-security-policy"];
  expect(policy).toContain(
    "script-src 'self' https://cloud.umami.is/script.js;",
  );
  expect(policy).toContain(
    "connect-src 'self' https://gateway.umami.is/api/send;",
  );
  const externalRequests = await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/?source=ignored#contact",
    policy ?? "",
  );

  const tracker = page.locator(
    'script[src="https://cloud.umami.is/script.js"]',
  );
  await expect(page.locator("body")).toHaveAttribute(
    "data-analytics-path",
    "/",
  );
  await expect(tracker).toHaveCount(1);
  await expect(tracker).toHaveAttribute(
    "data-website-id",
    "994f1189-2ae4-48b0-9b15-6b8c6f5c785f",
  );
  await expect(tracker).toHaveAttribute("data-auto-track", "false");
  await expect(tracker).toHaveAttribute(
    "data-host-url",
    "https://gateway.umami.is",
  );
  await expect(tracker).toHaveAttribute("data-domains", "ahammednibras.com");
  await expect(tracker).toHaveAttribute("data-exclude-search", "true");
  await expect(tracker).toHaveAttribute("data-exclude-hash", "true");
  await expect(tracker).toHaveAttribute(
    "data-before-send",
    "portfolioAnalyticsBeforeSend",
  );
  await expect(tracker).toHaveJSProperty("referrerPolicy", "no-referrer");
  await expect(page.locator("script:not([src])")).toHaveCount(0);
  expect(externalRequests).toEqual(["https://cloud.umami.is/script.js"]);
});

test("pageviews and successful copies keep approved campaign labels through the collector", async ({
  page,
  request,
}) => {
  const collected: unknown[] = [];
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    // Pageviews and contact tracking also work in browsers without the observer.
    Object.defineProperty(window, "IntersectionObserver", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.resolve() },
    });
  });
  const response = await request.get("/");
  const externalRequests = await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/?utm_source=linkedin&utm_medium=social&utm_campaign=portfolio_launch&utm_content=profile&private=value&fbclid=ignored#contact",
    response.headers()["content-security-policy"] ?? "",
    async (route) => {
      const url = route.request().url();
      if (url === "https://cloud.umami.is/script.js") {
        expect(route.request().headers().referer).toBeUndefined();
        // Replace only the third-party SDK. The product must initiate tracking
        // after the browser's real load event and use native fetch under CSP.
        await route.fulfill({
          contentType: "application/javascript",
          body: `
            const collector = document.currentScript.dataset.hostUrl + "/api/send";
            window.umami = {
              track: (payload) => fetch(collector, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type: "event", payload }),
              }).then((response) => {
                if (!response.ok) throw new Error("Collection failed");
              }),
            };
          `,
        });
      } else if (url === "https://gateway.umami.is/api/send") {
        if (route.request().method() === "POST") {
          collected.push(route.request().postDataJSON());
        }
        await route.fulfill({
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "https://ahammednibras.com",
            "access-control-allow-methods": "POST, OPTIONS",
            "access-control-allow-headers": "content-type",
          },
          body: "{}",
        });
      } else {
        await route.abort();
      }
    },
  );
  const payload = {
    ...homepagePayload,
    url: "/?utm_source=linkedin&utm_medium=social&utm_campaign=portfolio_launch&utm_content=profile",
  };
  await expect.poll(() => collected).toEqual([{ type: "event", payload }]);
  await page.getByRole("button", { name: "Copy email address" }).click();
  await expect(page.getByRole("status")).toHaveText("Email address copied.");
  const expectedRecords = [
    { type: "event", payload },
    { type: "event", payload: { ...payload, name: "contact_email_copied" } },
  ];
  await expect.poll(() => collected).toEqual(expectedRecords);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download CV (PDF)" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("ahammed-nibras-cv.pdf");
  expectedRecords.push({
    type: "event",
    payload: { ...payload, name: "cv_download_clicked" },
  });
  await expect.poll(() => collected).toEqual(expectedRecords);

  for (const source of [
    "devto",
    "discord",
    "github",
    "instagram",
    "medium",
    "x",
  ]) {
    const url = `/?utm_source=${source}&utm_medium=social&utm_campaign=portfolio_launch&utm_content=profile`;
    await page.goto(`https://ahammednibras.com${url}`);
    expectedRecords.push({
      type: "event",
      payload: { ...homepagePayload, url },
    });
    await expect.poll(() => collected).toEqual(expectedRecords);
  }

  await page.goto(
    "https://ahammednibras.com/?utm_campaign=blog&utm_content=author&utm_medium=referral&utm_source=blog",
  );
  expectedRecords.push({
    type: "event",
    payload: {
      ...homepagePayload,
      url: "/?utm_source=blog&utm_medium=referral&utm_campaign=blog&utm_content=author",
    },
  });
  await expect.poll(() => collected).toEqual(expectedRecords);

  expect(
    externalRequests.every((url) =>
      [
        "https://cloud.umami.is/script.js",
        "https://gateway.umami.is/api/send",
      ].includes(url),
    ),
  ).toBe(true);
  expect(pageErrors).toEqual([]);
});

test("the policy blocks other script and collection paths, other hosts, and inline scripts", async ({
  page,
  request,
}) => {
  const response = await request.get("/");
  const externalRequests = await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/",
    response.headers()["content-security-policy"] ?? "",
  );
  await page.evaluate(async () => {
    const violations: { directive: string; url: string }[] = [];
    (window as AnalyticsWindow).testPolicyViolations = violations;
    document.addEventListener("securitypolicyviolation", (event) => {
      violations.push({
        directive: event.effectiveDirective.startsWith("script-src")
          ? "script-src"
          : event.effectiveDirective,
        url:
          event.blockedURI === "inline"
            ? "inline"
            : new URL(event.blockedURI).origin,
      });
    });
    for (const src of [
      "https://cloud.umami.is/other.js",
      "https://unapproved.example/script.js",
    ]) {
      const script = document.createElement("script");
      script.src = src;
      document.head.append(script);
    }
    const inline = document.createElement("script");
    inline.textContent =
      "document.documentElement.dataset.inlineExecuted = 'true'";
    document.head.append(inline);
    await Promise.allSettled([
      fetch("https://gateway.umami.is/api/other", { method: "POST" }),
      fetch("https://unapproved.example/api/send", { method: "POST" }),
    ]);
  });
  await expect
    .poll(() =>
      page.evaluate(() => (window as AnalyticsWindow).testPolicyViolations),
    )
    .toEqual(
      expect.arrayContaining([
        { directive: "script-src", url: "https://cloud.umami.is" },
        { directive: "script-src", url: "https://unapproved.example" },
        { directive: "script-src", url: "inline" },
        { directive: "connect-src", url: "https://gateway.umami.is" },
        { directive: "connect-src", url: "https://unapproved.example" },
      ]),
    );
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-inline-executed",
  );
  expect(externalRequests).toEqual(["https://cloud.umami.is/script.js"]);
});

test.describe("analytics payload filter", () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.get("/");
    await visitBuild(
      page,
      "true",
      "https://ahammednibras.com/?private=value#contact",
      response.headers()["content-security-policy"] ?? "",
    );
  });

  test("pageviews, contact events, and CV intent contain only allowed fields", async ({
    page,
  }) => {
    const results = await page.evaluate(() => {
      const filter = (window as AnalyticsWindow).portfolioAnalyticsBeforeSend;
      if (!filter) throw new Error("Analytics filter was not registered.");
      return [
        undefined,
        "contact_gmail_clicked",
        "contact_email_app_clicked",
        "contact_email_copied",
        "cv_download_clicked",
        "blog_link_clicked",
      ].map((name) =>
        filter("event", {
          website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f",
          hostname: "unexpected.example",
          url: "/private?email=visitor@example.invalid#private",
          title: "Unapproved title",
          referrer: "https://github.com/private?source=private#private",
          name,
          id: "visitor-id",
          data: { email: "visitor@example.invalid", message: "Private text" },
          timestamp: 1,
          screen: "1920x1080",
          language: "en-US",
        }),
      );
    });

    const base = {
      ...homepagePayload,
      referrer: "https://github.com",
    };
    expect(results).toEqual([
      base,
      { ...base, name: "contact_gmail_clicked" },
      { ...base, name: "contact_email_app_clicked" },
      { ...base, name: "contact_email_copied" },
      { ...base, name: "cv_download_clicked" },
      { ...base, name: "blog_link_clicked" },
    ]);
  });

  test("malformed payloads, other websites, unknown names, and other record types are rejected", async ({
    page,
  }) => {
    const results = await page.evaluate(() => {
      const filter = (window as AnalyticsWindow).portfolioAnalyticsBeforeSend;
      if (!filter) throw new Error("Analytics filter was not registered.");
      const valid = { website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f" };
      return {
        malformed: [null, undefined, [], "text", 5, {}].map((input) =>
          filter("event", input),
        ),
        otherWebsite: filter("event", { website: "other-website" }),
        names: ["unknown_event", "", null, 5].map((name) =>
          filter("event", { ...valid, name }),
        ),
        types: ["identify", "performance", "error"].map((type) =>
          filter(type, valid),
        ),
      };
    });

    expect(results).toEqual({
      malformed: [false, false, false, false, false, false],
      otherWebsite: false,
      names: [false, false, false, false],
      types: [false, false, false],
    });
  });

  test("outbound events keep approved destinations and derive placement", async ({
    page,
  }) => {
    const { accepted, rejected } = await page.evaluate(() => {
      const filter = (window as AnalyticsWindow).portfolioAnalyticsBeforeSend;
      if (!filter) throw new Error("Analytics filter was not registered.");
      const outbound = {
        website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f",
        name: "outbound_clicked",
      };
      return {
        accepted: [
          "github_profile",
          "linkedin_profile",
          "Insource Data",
          "NysaClan",
        ].map((destination) =>
          filter("event", {
            ...outbound,
            data: {
              destination,
              placement: "unapproved",
              href: "https://example.invalid/?private=value",
            },
          }),
        ),
        rejected: [
          undefined,
          null,
          "github_profile",
          {},
          { destination: 5 },
          { destination: "https://example.invalid/" },
        ].map((data) => filter("event", { ...outbound, data })),
      };
    });

    expect(accepted.map((event) => event && event.name)).toEqual(
      Array(4).fill("outbound_clicked"),
    );
    expect(accepted.map((event) => event && event.data)).toEqual([
      { destination: "github_profile", placement: "introduction" },
      { destination: "linkedin_profile", placement: "introduction" },
      { destination: "Insource Data", placement: "experience" },
      { destination: "NysaClan", placement: "experience" },
    ]);
    expect(rejected).toEqual(Array(6).fill(false));
  });

  test("section views keep only an approved section name", async ({ page }) => {
    const results = await page.evaluate(() => {
      const filter = (window as AnalyticsWindow).portfolioAnalyticsBeforeSend;
      if (!filter) throw new Error("Analytics filter was not registered.");
      const view = {
        website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f",
        name: "section_view",
      };
      return [
        { section: "experience", time: 1234, label: "Private text" },
        { section: "contact", email: "visitor@example.invalid" },
        { section: "private" },
        { section: 1 },
        {},
        null,
      ].map((data) => filter("event", { ...view, data }));
    });

    expect(results).toEqual([
      {
        ...homepagePayload,
        name: "section_view",
        data: { section: "experience" },
      },
      {
        ...homepagePayload,
        name: "section_view",
        data: { section: "contact" },
      },
      false,
      false,
      false,
      false,
    ]);
  });

  test("duplicate campaign keys and unapproved values are excluded", async ({
    page,
  }) => {
    const results = await page.evaluate(() => {
      const filter = (window as AnalyticsWindow).portfolioAnalyticsBeforeSend;
      if (!filter) throw new Error("Analytics filter was not registered.");
      return [
        "/?utm_source=linkedin&utm_source=instagram&utm_medium=social&utm_medium=&utm_campaign=portfolio_launch&utm_content=recipient-123&utm_term=ignored#contact",
        "/?utm_source=instagram-recipient-123&utm_campaign=portfolio_launch",
      ].map((url) => {
        window.history.replaceState({}, "", url);
        return filter("event", {
          website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f",
        });
      });
    });

    const approvedPayload = {
      ...homepagePayload,
      url: "/?utm_campaign=portfolio_launch",
    };
    expect(results).toEqual([approvedPayload, approvedPayload]);
  });

  test("referrers retain only external HTTPS origins", async ({ page }) => {
    const results = await page.evaluate(() => {
      const filter = (window as AnalyticsWindow).portfolioAnalyticsBeforeSend;
      if (!filter) throw new Error("Analytics filter was not registered.");
      return [
        "https://visitor:placeholder@example.org:8443/private?email=ignored#private",
        "https://ahammednibras.com/private?email=ignored#private",
        "/private?email=ignored",
        "not a URL",
        "http://example.org/private",
        "file:///private",
        "",
        null,
        5,
      ].map((referrer) => {
        const result = filter("event", {
          website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f",
          referrer,
        });
        return result && result.referrer;
      });
    });

    expect(results).toEqual([
      "https://example.org:8443",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);
  });

  test("exclusion, route changes, and storage failures are checked again before sending", async ({
    page,
  }) => {
    const results = await page.evaluate(() => {
      const filter = (window as AnalyticsWindow).portfolioAnalyticsBeforeSend;
      if (!filter) throw new Error("Analytics filter was not registered.");
      const input = { website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f" };
      const initial = filter("event", input);
      window.localStorage.setItem("umami.disabled", "1");
      const excluded = filter("event", input);
      window.localStorage.removeItem("umami.disabled");
      const restored = filter("event", input);
      window.history.pushState({}, "", "/404.html");
      const otherRoute = filter("event", input);
      // Model the static declaration of a future article without adding a public route.
      window.history.replaceState({}, "", "/writing/example/");
      document.body.dataset.analyticsPath = "/writing/example/";
      document.title = "Example article";
      const article = filter("event", input);
      const articleCV = filter("event", {
        ...input,
        name: "cv_download_clicked",
      });
      window.history.replaceState({}, "", "/");
      document.body.dataset.analyticsPath = "/";
      document.title = "Ahammed Nibras — Software developer";
      const homeAgain = filter("event", input);
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Storage blocked", "SecurityError");
        },
      });
      return {
        initial,
        excluded,
        restored,
        otherRoute,
        article,
        articleCV,
        homeAgain,
        storageBlocked: filter("event", input),
      };
    });

    expect(results).toEqual({
      initial: homepagePayload,
      excluded: false,
      restored: homepagePayload,
      otherRoute: false,
      articleCV: false,
      article: {
        ...homepagePayload,
        url: "/writing/example/",
        title: "Example article",
      },
      homeAgain: homepagePayload,
      storageBlocked: false,
    });
  });
});

test.describe("analytics signals", () => {
  test.beforeEach(async ({ page, request }) => {
    // Stub the SDK boundary; the product listener must make the track call.
    await page.addInitScript(() => {
      const browserWindow = window as AnalyticsWindow;
      const pageviews: Record<string, unknown>[] = [];
      browserWindow.testPageviews = pageviews;
      browserWindow.umami = {
        track: (payload) => pageviews.push(payload),
      };
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: () => Promise.resolve() },
      });
    });
    const response = await request.get("/");
    await visitBuild(
      page,
      "true",
      "https://ahammednibras.com/?private=value#contact",
      response.headers()["content-security-policy"] ?? "",
    );
  });

  test("SDK readiness sends one filtered pageview even if signaled twice", async ({
    page,
  }) => {
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([]);
    const tracker = page.locator(
      'script[src="https://cloud.umami.is/script.js"]',
    );
    // Supply the dependency's ready signal; do not write the expected pageview.
    await tracker.dispatchEvent("load");
    await tracker.dispatchEvent("load");

    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([homepagePayload]);
  });

  test("section views require a full visible second and count each heading once", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 260 });
    await page.clock.install({ time: new Date("2026-11-24T08:00:00Z") });
    await page.clock.pauseAt(new Date("2026-11-24T10:00:00Z"));
    await page
      .locator('script[src="https://cloud.umami.is/script.js"]')
      .dispatchEvent("load");

    // Observe real scrolling independently so the clock advances after layout.
    await page.evaluate(() => {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const { target, intersectionRatio } of entries) {
            target.setAttribute(
              "data-test-in-view",
              String(intersectionRatio === 1),
            );
          }
        },
        { threshold: 1 },
      );
      for (const heading of document.querySelectorAll(
        "#experience-heading, #contact-heading",
      )) {
        observer.observe(heading);
      }
    });

    const experience = page.getByRole("heading", {
      name: "Experience",
      exact: true,
    });
    const contact = page.getByRole("heading", { name: "Contact", exact: true });
    const reveal = async (heading: typeof experience) => {
      await heading.evaluate((element) =>
        element.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await expect(heading).toHaveAttribute("data-test-in-view", "true");
    };
    const recordedViews = () =>
      page.evaluate(() =>
        (window as AnalyticsWindow).testPageviews
          ?.filter(({ name }) => name === "section_view")
          .map(({ data }) => data),
      );

    await reveal(experience);
    await page.clock.runFor(999);
    expect(await recordedViews()).toEqual([]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(experience).toHaveAttribute("data-test-in-view", "false");
    await page.clock.runFor(1000);
    expect(await recordedViews()).toEqual([]);

    await reveal(experience);
    await page.clock.runFor(999);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.runFor(1000);
    expect(await recordedViews()).toEqual([]);
    await page.evaluate(() => {
      Reflect.deleteProperty(document, "hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      window.scrollTo(0, 0);
    });
    await expect(experience).toHaveAttribute("data-test-in-view", "false");

    await reveal(experience);
    await page.clock.runFor(999);
    expect(await recordedViews()).toEqual([]);
    await page.clock.runFor(1);
    const experienceView = { section: "experience" };
    expect(await recordedViews()).toEqual([experienceView]);

    await reveal(contact);
    await expect(experience).toHaveAttribute("data-test-in-view", "false");
    await page.clock.runFor(1000);
    await reveal(experience);
    await page.clock.runFor(1000);
    expect(await recordedViews()).toEqual([
      experienceView,
      { section: "contact" },
    ]);
  });

  test("exclusion set before SDK readiness prevents the pageview", async ({
    page,
  }) => {
    await page.evaluate(() =>
      window.localStorage.setItem("umami.disabled", "1"),
    );
    await page
      .locator('script[src="https://cloud.umami.is/script.js"]')
      .dispatchEvent("load");

    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([]);
  });

  test("native contact link activation emits once without waiting for analytics", async ({
    page,
    context,
  }) => {
    await page.evaluate(() => {
      // Invalid signals must not turn into pageviews or arbitrary event data.
      for (const detail of [undefined, null, 5, {}, "unknown_event"]) {
        document.dispatchEvent(
          new CustomEvent("portfolio-contact", { detail }),
        );
      }
      document.dispatchEvent(new Event("portfolio-contact"));
      const browserWindow = window as AnalyticsWindow;
      browserWindow.umami = {
        track: (payload) => {
          browserWindow.testPageviews?.push(payload);
          return new Promise<never>(() => {
            // Stay pending to prove that navigation does not await tracking.
          });
        },
      };
    });
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([]);

    await context.route("https://mail.google.com/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><html lang='en'><head><title>Compose destination</title></head><body>Compose destination intercepted.</body></html>",
      }),
    );
    const popupPromise = context.waitForEvent("page");
    await page.getByRole("link", { name: "Write in Gmail" }).click();
    const popup = await popupPromise;
    await expect(popup).toHaveTitle("Compose destination");
    await popup.close();

    const emailApp = page.getByRole("link", { name: "Open email app" });
    // Keep the operating system mail handler outside this browser test.
    await emailApp.evaluate((link) =>
      link.addEventListener("click", (event) => event.preventDefault(), {
        once: true,
      }),
    );
    await emailApp.focus();
    await page.keyboard.press("Enter");
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([
      { ...homepagePayload, name: "contact_gmail_clicked" },
      { ...homepagePayload, name: "contact_email_app_clicked" },
    ]);
  });

  test("outbound link activation reports once and opens the destination without waiting", async ({
    page,
    context,
  }) => {
    await page.evaluate(() => {
      const browserWindow = window as AnalyticsWindow;
      browserWindow.umami = {
        track: (payload) => {
          browserWindow.testPageviews?.push(payload);
          return new Promise<never>(() => {
            // Keep tracking pending while the browser opens the link.
          });
        },
      };
    });

    const github = "https://github.com/ahammednibras8";
    const employer = "https://insourcedata.ai/";
    await context.route("**/*", (route) => {
      if (![github, employer].includes(route.request().url()))
        return route.abort();
      return route.fulfill({
        contentType: "text/plain",
        body: "Outbound destination intercepted.",
      });
    });

    const githubPopup = context.waitForEvent("page");
    await page
      .getByRole("link", { name: "GitHub", exact: true })
      .locator("svg")
      .click();
    const githubPage = await githubPopup;
    await expect(githubPage).toHaveURL(github);
    await githubPage.close();

    const employerPopup = context.waitForEvent("page");
    await page
      .getByRole("link", { name: "Insource Data", exact: true })
      .press("Enter");
    const employerPage = await employerPopup;
    await expect(employerPage).toHaveURL(employer);
    await employerPage.close();

    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([
      {
        ...homepagePayload,
        name: "outbound_clicked",
        data: { destination: "github_profile", placement: "introduction" },
      },
      {
        ...homepagePayload,
        name: "outbound_clicked",
        data: { destination: "Insource Data", placement: "experience" },
      },
    ]);
  });

  test("blog link activation reports no article data and opens without waiting", async ({
    page,
    context,
  }) => {
    await page.evaluate(() => {
      const browserWindow = window as AnalyticsWindow;
      browserWindow.umami = {
        track: (payload) => {
          browserWindow.testPageviews?.push(payload);
          return new Promise<never>(() => {
            // Keep tracking pending while the browser opens the link.
          });
        },
      };
    });

    const articleUrl =
      "https://blog.ahammednibras.com/articles/this-time-i-let-the-ai-answer/";
    await context.route(articleUrl, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "Blog article intercepted.",
      }),
    );

    const popupPromise = context.waitForEvent("page");
    await page
      .getByRole("link", { name: "This Time, I Let the AI Answer" })
      .press("Enter");
    const article = await popupPromise;
    await expect(article).toHaveURL(articleUrl);
    await article.close();

    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([{ ...homepagePayload, name: "blog_link_clicked" }]);
  });

  test("copy signals follow successful writes, ignore pending duplicates, and recover after failure", async ({
    page,
  }) => {
    await page.evaluate(() => {
      let writes = 0;
      Object.assign(navigator.clipboard, {
        writeText: () => {
          document.documentElement.dataset.copyWrites = String(++writes);
          return new Promise<void>((resolve) =>
            document.addEventListener("finish-copy", () => resolve(), {
              once: true,
            }),
          );
        },
      });
    });
    const copy = page.getByRole("button", { name: "Copy email address" });
    await copy.focus();
    await page.keyboard.press("Enter");
    await expect(copy).toBeDisabled();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-copy-writes", "1");
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([]);

    await page.evaluate(() => document.dispatchEvent(new Event("finish-copy")));
    await expect(page.getByRole("status")).toHaveText("Email address copied.");
    const copied = {
      ...homepagePayload,
      name: "contact_email_copied",
    };
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([copied]);

    await page.evaluate(() =>
      Object.assign(navigator.clipboard, {
        writeText: () => Promise.reject(new DOMException("Denied")),
      }),
    );
    await copy.click();
    await expect(page.getByRole("status")).toContainText("Couldn’t copy.");
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([copied]);

    await page.evaluate(() =>
      Object.assign(navigator.clipboard, {
        writeText: () => Promise.resolve(),
      }),
    );
    await copy.click();
    await expect(page.getByRole("status")).toHaveText("Email address copied.");
    await page.evaluate(() =>
      window.localStorage.setItem("umami.disabled", "1"),
    );
    await copy.click();
    await expect(page.getByRole("status")).toHaveText("Email address copied.");
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([copied, copied]);
  });

  for (const failure of ["missing", "throws", "rejects"] as const) {
    test(`a ${failure} SDK leaves email copying usable without an uncaught error`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.evaluate((mode) => {
        const browserWindow = window as AnalyticsWindow;
        if (mode === "missing") {
          delete browserWindow.umami;
        } else {
          browserWindow.umami = {
            track: () => {
              if (mode === "throws") throw new Error("SDK unavailable");
              return Promise.reject(new Error("Collection failed"));
            },
          };
        }
      }, failure);
      await page
        .locator('script[src="https://cloud.umami.is/script.js"]')
        .dispatchEvent("load");
      await page.getByRole("button", { name: "Copy email address" }).click();
      await expect(page.getByRole("status")).toHaveText(
        "Email address copied.",
      );
      expect(pageErrors).toEqual([]);
    });
  }
});

test("contact links still emit signals when the Clipboard API is unavailable", async ({
  page,
  request,
}) => {
  await page.addInitScript(() => {
    const browserWindow = window as AnalyticsWindow;
    const calls: Record<string, unknown>[] = [];
    browserWindow.testPageviews = calls;
    browserWindow.umami = { track: (payload) => calls.push(payload) };
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  const response = await request.get("/");
  await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/",
    response.headers()["content-security-policy"] ?? "",
  );
  await expect(
    page.getByRole("button", { name: "Copy email address" }),
  ).toHaveCount(0);
  for (const label of ["Write in Gmail", "Open email app"]) {
    const link = page.getByRole("link", { name: label });
    await link.evaluate((anchor) =>
      anchor.addEventListener("click", (event) => event.preventDefault()),
    );
    await link.focus();
    await page.keyboard.press("Enter");
  }
  expect(
    await page.evaluate(() =>
      (window as AnalyticsWindow).testPageviews?.map((event) => event.name),
    ),
  ).toEqual(["contact_gmail_clicked", "contact_email_app_clicked"]);
});

test("the privacy control excludes production visits across reload and removing it restores tracker loading", async ({
  page,
  request,
  context,
}) => {
  const response = await request.get("/");
  const externalRequests = await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/",
    response.headers()["content-security-policy"] ?? "",
  );
  const tracker = page.locator(
    'script[src="https://cloud.umami.is/script.js"]',
  );
  await expect(tracker).toHaveCount(1);

  // Save the preference through the product UI, then test the actual loader.
  const footer = page.getByRole("contentinfo");
  await footer.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(page).toHaveURL("https://ahammednibras.com/privacy/");
  const checkbox = page.getByRole("checkbox", {
    name: "Exclude this browser from analytics",
  });
  await checkbox.check();
  await footer.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL("https://ahammednibras.com/");
  await expect(tracker).toHaveCount(0);
  await page.reload();
  await expect(tracker).toHaveCount(0);
  expect(
    await page.evaluate(() => window.localStorage.getItem("umami.disabled")),
  ).toBeNull();
  const shared = (
    await context.cookies("https://blog.ahammednibras.com/")
  ).find((cookie) => cookie.name === "analytics_preference");
  expect(shared).toMatchObject({
    value: "disabled",
    domain: ".ahammednibras.com",
    path: "/",
    secure: true,
    sameSite: "Lax",
  });
  if (!shared) throw new Error("The shared preference cookie is missing.");
  expect(shared.expires - Date.now() / 1000).toBeGreaterThan(15_552_000 - 60);
  expect(shared.expires - Date.now() / 1000).toBeLessThanOrEqual(15_552_000);
  expect(externalRequests).toEqual(["https://cloud.umami.is/script.js"]);

  await footer.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  await footer.getByRole("link", { name: "Home", exact: true }).click();
  await expect(tracker).toHaveCount(1);
  expect(externalRequests).toEqual([
    "https://cloud.umami.is/script.js",
    "https://cloud.umami.is/script.js",
  ]);
});

for (const [legacy, shared, expected, loads] of [
  ["1", undefined, "disabled", false],
  ["", undefined, "disabled", false],
  ["1", "enabled", "enabled", true],
  ["1", "disabled", "disabled", false],
  ["1", "invalid", "invalid", false],
] as const) {
  test(`legacy exclusion ${JSON.stringify(legacy)} respects shared preference ${shared ?? "absent"}`, async ({
    page,
    request,
    context,
  }) => {
    await page.addInitScript(
      (value) => localStorage.setItem("umami.disabled", value),
      legacy,
    );
    if (shared !== undefined) {
      await context.addCookies([
        {
          name: "analytics_preference",
          value: shared,
          domain: ".ahammednibras.com",
          path: "/",
          secure: true,
          sameSite: "Lax",
        },
      ]);
    }
    const response = await request.get("/");
    const external = await visitBuild(
      page,
      "true",
      "https://ahammednibras.com/",
      response.headers()["content-security-policy"] ?? "",
    );
    const cookies = await context.cookies("https://blog.ahammednibras.com/");
    expect(
      cookies.find((cookie) => cookie.name === "analytics_preference")?.value,
    ).toBe(expected);
    expect(
      await page.evaluate(() => localStorage.getItem("umami.disabled")),
    ).toBe(shared === "invalid" ? legacy : null);
    expect(external).toEqual(loads ? ["https://cloud.umami.is/script.js"] : []);
  });
}

test("a rejected shared cookie preserves the legacy exclusion during migration and saving", async ({
  page,
  request,
  context,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("umami.disabled", "1");
    Object.defineProperty(document, "cookie", {
      get() {
        return "";
      },
      set() {},
    });
  });
  const response = await request.get("/");
  const external = await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/privacy/",
    response.headers()["content-security-policy"] ?? "",
  );
  const checkbox = page.getByRole("checkbox", {
    name: "Exclude this browser from analytics",
  });
  await expect(checkbox).toBeChecked();
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  await expect(page.getByRole("status")).toContainText(
    "Couldn’t finish saving",
  );
  expect(
    await page.evaluate(() => localStorage.getItem("umami.disabled")),
  ).toBe("1");
  expect(
    (await context.cookies()).filter(
      (cookie) => cookie.name === "analytics_preference",
    ),
  ).toEqual([]);
  expect(external).toEqual([]);
});

test("a blog exclusion cancels sends from an already-open portfolio page", async ({
  page,
  request,
  context,
}) => {
  const response = await request.get("/");
  await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/",
    response.headers()["content-security-policy"] ?? "",
  );
  const send = () =>
    page.evaluate(() =>
      (window as AnalyticsWindow).portfolioAnalyticsBeforeSend?.("event", {
        website: "994f1189-2ae4-48b0-9b15-6b8c6f5c785f",
      }),
    );
  expect(await send()).toEqual(homepagePayload);
  const blog = await context.newPage();
  await blog.route("**/*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Blog preference fixture</title>",
    }),
  );
  await blog.goto("https://blog.ahammednibras.com/privacy/");
  for (const choice of ["disabled", "enabled", "invalid"]) {
    await blog.evaluate((value) => {
      document.cookie = `analytics_preference=${value}; Domain=ahammednibras.com; Path=/; Secure; SameSite=Lax`;
    }, choice);
    expect(await send()).toEqual(
      choice === "enabled" ? homepagePayload : false,
    );
  }
  await blog.close();
});

test("production privacy controls refresh the shared choice on focus and history restoration", async ({
  page,
  request,
  context,
}) => {
  const response = await request.get("/");
  const policy = response.headers()["content-security-policy"] ?? "";
  await visitBuild(page, "true", "https://ahammednibras.com/privacy/", policy);
  const checkbox = page.getByRole("checkbox");
  const other = await context.newPage();
  await visitBuild(other, "true", "https://ahammednibras.com/privacy/", policy);
  await other.getByRole("checkbox").check();
  // Headless pages remain focused. Deliver the lifecycle events explicitly.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(checkbox).toBeChecked();
  await other.getByRole("checkbox").uncheck();
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );
  await expect(checkbox).not.toBeChecked();
  await other.close();
});

test("unreadable browser storage keeps analytics off without breaking contact", async ({
  page,
  request,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage blocked", "SecurityError");
      },
    });
  });
  const response = await request.get("/");
  const externalRequests = await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/",
    response.headers()["content-security-policy"] ?? "",
  );

  await expect(
    page.locator('script[src="https://cloud.umami.is/script.js"]'),
  ).toHaveCount(0);
  await expect(page.locator("[data-email-address]")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open email app" }),
  ).toHaveAttribute("href", "mailto:ahammednibras737@gmail.com");
  await expect(
    page.getByRole("link", { name: "Write in Gmail" }),
  ).toBeVisible();
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

for (const scenario of [
  "disabled",
  "preview",
  "excluded",
  "unreadable storage",
  "excluded after load",
  "storage fails after load",
] as const) {
  test(`CV download stays native without collection when ${scenario}`, async ({
    page,
    request,
  }) => {
    await page.addInitScript((scenario) => {
      const browserWindow = window as AnalyticsWindow;
      browserWindow.testPageviews = [];
      browserWindow.umami = {
        track: (payload) => browserWindow.testPageviews?.push(payload),
      };
      if (scenario === "excluded")
        window.localStorage.setItem("umami.disabled", "");
      if (scenario === "unreadable storage") {
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new DOMException("Storage blocked", "SecurityError");
          },
        });
      }
    }, scenario);
    const response = await request.get("/");
    const externalRequests = await visitBuild(
      page,
      scenario === "disabled" ? "false" : "true",
      scenario === "preview"
        ? "https://feedback.ahammed-nibras.pages.dev/"
        : "https://ahammednibras.com/",
      response.headers()["content-security-policy"] ?? "",
    );
    if (scenario === "excluded after load")
      await page.evaluate(() =>
        window.localStorage.setItem("umami.disabled", "1"),
      );
    if (scenario === "storage fails after load") {
      await page.evaluate(() =>
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new DOMException("Storage blocked", "SecurityError");
          },
        }),
      );
    }
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download CV (PDF)" }).click();
    expect((await downloadPromise).suggestedFilename()).toBe(
      "ahammed-nibras-cv.pdf",
    );
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual([]);
    expect(externalRequests).toEqual(
      scenario.endsWith("after load")
        ? ["https://cloud.umami.is/script.js"]
        : [],
    );
  });
}

for (const sdk of ["not ready", "throws", "rejects"] as const) {
  test(`the CV still downloads when the SDK ${sdk}`, async ({
    page,
    request,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript((sdk) => {
      if (sdk === "not ready") return;
      (window as AnalyticsWindow).umami = {
        track: () => {
          if (sdk === "throws") throw new Error("Tracking unavailable");
          return Promise.reject(new Error("Tracking unavailable"));
        },
      };
    }, sdk);
    const response = await request.get("/");
    await visitBuild(
      page,
      "true",
      "https://ahammednibras.com/",
      response.headers()["content-security-policy"] ?? "",
    );
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download CV (PDF)" }).click();
    expect((await downloadPromise).suggestedFilename()).toBe(
      "ahammed-nibras-cv.pdf",
    );
    expect(errors).toEqual([]);
  });
}

test("each CV activation sends one intent and contact signals cannot impersonate it", async ({
  page,
  request,
}) => {
  await page.addInitScript(() => {
    const browserWindow = window as AnalyticsWindow;
    browserWindow.testPageviews = [];
    browserWindow.umami = {
      track: (payload) => {
        browserWindow.testPageviews?.push(payload);
        return new Promise(() => {});
      },
    };
  });
  const response = await request.get("/");
  await visitBuild(
    page,
    "true",
    "https://ahammednibras.com/?private=discard#contact",
    response.headers()["content-security-policy"] ?? "",
  );
  await page.evaluate(() =>
    document.dispatchEvent(
      new CustomEvent("portfolio-contact", { detail: "cv_download_clicked" }),
    ),
  );
  expect(
    await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
  ).toEqual([]);
  const link = page.getByRole("link", { name: "Download CV (PDF)" });
  for (const activation of ["mouse", "keyboard"] as const) {
    const downloadPromise = page.waitForEvent("download");
    if (activation === "mouse") await link.click();
    else {
      await link.focus();
      await page.keyboard.press("Enter");
    }
    expect((await downloadPromise).suggestedFilename()).toBe(
      "ahammed-nibras-cv.pdf",
    );
    expect(
      await page.evaluate(() => (window as AnalyticsWindow).testPageviews),
    ).toEqual(
      Array.from({ length: activation === "mouse" ? 1 : 2 }, () => ({
        ...homepagePayload,
        name: "cv_download_clicked",
      })),
    );
  }
});
