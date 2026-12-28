# Public CV

Publication status: approved by Nibras on 2026-12-11 after reviewing the draft
and requesting creation and merger of the pull request. This authorizes the
current wording, public PDF, homepage download, and analytics extension under
[issue 94](https://github.com/ahammednibras8/portfolio/issues/94). Deployment and
provider receipt must be verified separately.

On 2026-12-28, Nibras supplied updated Insource Data dates of December 2025 to
December 2026 and requested the public CV be updated in
[issue #106](https://github.com/ahammednibras8/portfolio/issues/106). This
authorizes the date update in the editable source and the public PDF.

## Approved artifact

The PDF was regenerated from the reviewed source on 2026-12-28 after the
date update requested in issue #106. It is 34,791 bytes with SHA-256
`e51535fc6460dbad307efccbc29bc6d1cea04a55197678f57d3e2c4cb2e19b9e` and
renders as one A4 page. Deployment and download behavior still need separate
verification.

## Purpose and scope

Provide a short professional record that a recruiter or potential client can
save and forward. Nibras confirmed that the public document serves both roles
and contracts, with professional information and public contact details only.
Keep application-specific versions and private evidence outside this repository.

The editable source is [cv.html](../cv.html). It uses one column, semantic
headings, selectable text, and the site's existing IBM Plex Sans typography.
The simple print layout follows the issue's requested reading order; it adds
no new site palette, decorative artwork, or component system. Keep names,
public links, roles, and dates consistent with `src/data/profile.ts` and
`src/data/experience.ts` when updating the document.

## Sources and limits

- Identity, contact links, and role dates: the existing profile and experience
  data supplied by Nibras, retained in the approved public document.
- General skills: Nibras's [public profile README](https://github.com/ahammednibras8/ahammednibras8).
  A listed tool is not a proficiency score or evidence of a company-specific outcome.
- Insource Data bullets: drafted after Nibras requested review of his authored
  organization work. The wording describes contributions without client names,
  internal identifiers, private links, or quantitative impact claims. Authored
  changes establish contribution, not sole ownership or a production outcome.
  Nibras approved the current summary for publication.
- NysaClan: role and dates only; no verified contribution was available.
- Rivet: [public project](https://github.com/ahammednibras8/rivet), including
  authored [provisioning toolchain work](https://github.com/ahammednibras8/rivet/pull/54)
  and [backup restoration work](https://github.com/ahammednibras8/rivet/pull/27).
  The CV claims the recorded replacement-host check, not regional failover
  or service availability guarantees.
- Education and certifications are omitted because no verified details were supplied.

## Export and review

Use the pinned Node.js and pnpm versions, installed dependencies, and Playwright
Chromium. From the repository root:

```sh
pnpm run cv:pdf
```

This exports `temp/cv/ahammed-nibras-cv.pdf` for local review. It does not replace
the public file. The exporter uses local fonts, blocks remote assets, requests
PDF tags and an outline, and rejects content taller than one A4 page. Review
the actual PDF; successful generation alone does not prove PDF accessibility.

For future revisions, obtain Nibras's approval of:

- [ ] Current dates, titles, and employment context.
- [ ] Each contribution, its attribution, and permission to disclose it.
- [ ] Skills, selected project, and whether to include education.
- [ ] Email, location, and linked public profiles.
- [ ] Final PDF layout, wording, metadata, annotations, and links under the
      [evidence checklist](evidence-and-disclosure.md).
- [ ] Tagged reading and keyboard order, selectable text extracted in order,
      one-page length, and public link destinations. Check with a PDF reader
      and assistive technology; tags alone do not establish conformance.
- [ ] The proposed event and notice changes in [ADR 0005](../decisions/0005-hosted-portfolio-analytics.md).

After approval, copy the reviewed PDF to `public/ahammed-nibras-cv.pdf`, record
approval here, and commit it together with the homepage link. Run `pnpm run verify`
and the cross-browser suites before review. Reopen the built PDF and confirm
its bytes match the reviewed source file. Preserve the stable public filename.

Browser tests cover mouse, keyboard, touch emulation, no JavaScript, blocked
analytics, static delivery, and the suggested filename in Chromium, Firefox,
and WebKit. PDF tags, language, one-page length, extracted text order, public
links, and metadata were inspected. Physical-device save UI and assistive-
technology checks remain manual follow-ups, not established by emulation or
tags. A browser may open its PDF/save interface rather than save silently.

After deployment, verify the deployed file and homepage together. Keep all
automated collector requests intercepted. Confirm provider receipt from
eligible activity before describing `cv_download_clicked` as live. It measures
link activation, not a completed save, reading, sharing, or hiring interest.
