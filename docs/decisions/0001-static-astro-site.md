# 0001: Build a static Astro site

- Status: Accepted
- Date: 2026-09-22
- Updated: 2026-12-28

## Decision

Use Astro with static output and strict TypeScript.

Describe the public identity with HTML microdata in the generated documents. Use a shared profile record for the name, role, location, and public links. Keep the WebSite and Person scopes distinct, with stable identifiers derived from the configured canonical origin.

## Reason

The portfolio needs reusable pages, checked content, and optimized images. It does not need an application server or database.

Static HTML keeps the site fast, accessible without JavaScript, and easy to move between hosts.

Microdata describes the same identity that visitors can read without requiring JavaScript. It does not require a client library, duplicate JSON payload, or crawler-specific version of the page. The homepage provides the identity destination. On 2026-11-20, Nibras requested removal of the About page; its former route returns the authored 404 page. The unused ProfilePage metadata is removed with it. A separate project route belongs to the broader navigation work in ADR 0002 and should be added only when reviewed evidence is ready.

On 2026-11-17, Nibras requested a contact path that does not depend on a configured mail application. The shared email component progressively enhances a selectable address with a Clipboard API button. The static build remains complete without it. Permit only same-origin external scripts through `script-src 'self'`; keep inline and third-party scripts blocked, and keep all other CSP directives unchanged. This adds no framework or server. Reconsider the enhancement if it stops providing a useful fallback or needs broader script permissions.

Set Vite's `assetsInlineLimit` to zero so Astro's small processed contact script stays external and can execute under that policy. Browser tests use the built site with Cloudflare's headers, including a real clipboard write and an assertion that no inline scripts are emitted.

On 2026-11-22, [ADR 0005](0005-hosted-portfolio-analytics.md) adds a
narrow exception to the same-origin script and connection policy for hosted
analytics. The SDK and collection URLs are allowlisted by path. Inline scripts
remain blocked. Analytics stays disabled until the documented rollout
verification is complete.

On 2026-12-28, Nibras approved showing the three newest published blog posts
on the portfolio homepage in [issue #106](https://github.com/ahammednibras8/portfolio/issues/106).
Fetch the blog's public RSS feed during the Astro build and render the article
titles, dates and canonical links into static HTML. Sort by publication date,
exclude query strings, and fail the build with a clear error if the feed cannot
be read or contains invalid article entries. Do not add a runtime feed request,
server route or duplicate article content in this repository. This keeps the
blog as the source of publication state while the portfolio remains complete
without JavaScript. Reconsider if the feed cannot be reliably reached during
the portfolio build.

## Evidence or source

- The current homepage and navigation work as complete HTML.
- The product has no server-only feature or persistent application state.
- The build, HTML validation, browser tests, accessibility tests, and Lighthouse checks run against the generated site.
- Google documents [microdata as a supported structured-data format](https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data) and [WebSite information for site names](https://developers.google.com/search/docs/appearance/site-names).
- The existing homepage already publishes the name, location, role, and GitHub/LinkedIn links used by this identity record. No alternate spelling or project claim is needed.

## Constraints

- Important content and navigation must remain available without JavaScript.
- Browser JavaScript is added only when HTML and CSS cannot provide the required behavior.
- A client framework, server code, or database requires a replacement decision record.
- Identity markup must match the visible content. Only actual public identifiers belong in alternate names; guessed typing mistakes and other people's profiles do not.

## Where it is used

- `astro.config.mjs` keeps Astro in static-output mode.
- `src/layouts/DocumentLayout.astro` owns the shared document shell and metadata used by route pages.
- `src/pages/` contains the route entry points.
- `src/data/profile.ts` and `src/data/experience.ts` hold shared identity, public links, and verified role facts.
- `src/pages/index.astro` describes the public identity with WebSite and Person microdata.
- `src/lib/blog-feed.ts` validates the blog RSS entries used for the static Writing section.
- CI tests the generated `dist/` output that will be deployed.

## Reconsider when

Replace this decision only when an approved product requirement cannot be delivered as a static site. The replacement must account for accessibility, performance, security, deployment, and host portability.

Reconsider the microdata format if required structured-data features cannot be expressed accurately with it, or if maintaining correct scopes becomes harder than another static format. A format change must preserve visible facts, stable identity, HTML validation, and the security policy.
