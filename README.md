# AccessAI

A local accessibility audit workbench. Audit a website snapshot with **axe-core**, inspect the affected elements, then verify proposed repairs with a second run. Built with vanilla JavaScript, Node.js, Playwright and Chromium. No account, AI key, website deployment or database is needed to run the audit.

![AccessAI dashboard showing the broken Northstar demo, six failed rules, six affected nodes and one manual review flag](docs/dashboard.png)

## Run it

Requirements: **Node.js 20+**, npm, and Chromium. Node 24 was used for the verified run.

```bash
npm ci
npx playwright install chromium
npm start
```

Open **http://127.0.0.1:4177** exactly as shown in the terminal. On Linux, install Chromium system dependencies if necessary with `npx playwright install --with-deps chromium`. If you already have a compatible Chromium executable, set `CHROMIUM_PATH` instead of downloading the Playwright browser. To use a different local port, set `PORT` and open the URL the server prints.

1. Select **Load broken demo**, then **Run accessibility audit**.
2. Expand **Form elements must have labels** to inspect the CSS selector, failing markup and suggested repair.
3. Select **Load fixed demo**, rerun and compare the counts.
4. Download JSON, or import a previous AccessAI report to inspect it again. Report imports do not rerun an audit.

## What the demo actually found

Both runs inspect the synthetic **Northstar Market** signup page. Results below are from Chromium and axe-core 4.14.1, using the same WCAG-tag filter and viewport.

| Metric | Broken | Fixed |
|---|---:|---:|
| Failed rules | 6 | 0 |
| Rule–element failures | 6 | 0 |
| Rules flagged for human review | 1 | 0 |
| Passed rules | 11 | 17 |

The broken page has no document title, no document language, a decorative image without `alt`, low contrast body text, an unlabeled email field, and an icon-only submit button without an accessible name. The fixed page adds purpose and language metadata, marks the illustration as decorative, improves contrast, associates a visible label and gives the button visible text.

“Rule–element failures” counts each rule's matching nodes; one element can fail more than one rule. A zero does not prove WCAG conformance. [Before JSON](examples/before.json) · [After JSON](examples/after.json).

## Audit a file or authorized URL

```bash
npm run audit -- --file fixtures/before.html --out my-report.json
npm run audit -- --url https://your-public-site.com/page --authorized --out url-report.json
```

Replace the example with a page you own or have permission to review. The URL mode lives **only in the local CLI**: it does a single direct public HTTPS fetch and audits the returned HTML offline. It rejects private/local addresses, redirects, authentication, URL query strings, fragments, IP literals, non-default ports, compressed/non-HTML responses and responses over 250 KB. If the site redirects, use its final URL only after confirming it is within your audit authorization. Import the resulting JSON in the dashboard.

For the closest snapshot of a rendered page, use your own markup with style rules inline. Script-rendered views and content behind sign-in are out of scope.

## Explanations: local guidance or optional AI

The dashboard’s explanations are a **local rule glossary**, not AI output. To use the text interface:

```bash
npm run explain -- examples/before.json label
```

The separate CLI AI command requires an explicit opt-in. Set `OPENAI_API_KEY` and `OPENAI_MODEL` in your shell (use a model your account permits, do not paste keys into the repo). Then:

```bash
npm run explain -- examples/before.json label --send-to-ai
```

This makes a request to the OpenAI Responses API and can incur API charges. It sends the rule ID and an instruction, not your HTML, report name, site URL, selectors or findings. The returned prose is a general suggestion, separate from the deterministic audit result. Verify it before applying it. The live AI call was not run for this project; no provider key is required for anything else.

## Architecture and tests

```text
Browser dashboard → localhost POST /api/audit → isolated Chromium snapshot → axe-core
                                                          ↓
CLI file input or one authorized HTTPS response → same report engine → JSON
                                                          ↓
Dashboard imports JSON; optional explain CLI sends only one rule ID when opted in
```

- `app/`: dashboard, accessibility-friendly UI controls, local guidance and reporting.
- `lib/audit.mjs`: serves a synthetic snapshot inside an isolated Chromium context, with page scripts and remote subresources blocked. Executes only trusted axe code through the browser automation channel. Returns engine version, WCAG scope, pass/fail summaries, rule metadata, selectors and snippets.
- `lib/public-html.mjs`: validates and pins the CLI URL’s public DNS answer for HTTPS, with a time and response-size cap and no redirects. The web server exposes no URL fetch endpoint.
- `scripts/ai-notes.mjs`: opt-in AI explanation or deterministic glossary; no provider credentials in the browser.
- `fixtures/`, `examples/`, `test/`: reproducible mock pages, real reports and assertions.

```bash
npm test
npm run demo          # regenerate both sample reports
npm run test:ui       # run in another terminal while npm start is active
```

The UI test loads both demos in Chromium, verifies the before/after counts, filters to manual review, downloads and imports JSON, checks 375px layout width and verifies that cross-origin and URL-only web requests are rejected. CI runs both test sets. The URL fetcher tests validate public-address decisions and a mocked HTTPS response; no third-party site was audited.

## Limitations and manual review

- A snapshot is not the running site. JS, external CSS, fonts, assets, iframes and forms are blocked. Responsive states, menus, dialogs, interactions, screen-reader announcements and signed-in screens require separate review.
- The audit runs automated axe rules tagged for applicable WCAG 2.0, 2.1 and 2.2 A/AA criteria; it does not test every success criterion. Inspect `incomplete` entries manually. Confirm focus order, operation without a mouse, accessible names in context, zoom/reflow, meaningful alt text, error announcements and real assistive-technology behavior.
- Source snippets may include your page content. Check them before sharing a JSON report. The audit service lives on loopback, processes one request at a time and does not save submitted source. This is a local portfolio tool, not a multi-user hosted scanner.
- Selectors and snippets are capped for readability; rule and node counts still reflect the full engine result.

**Interview explanation:** “I built a local audit dashboard. The user drops in an HTML snapshot; Node loads it in a fenced Chromium context and axe returns violations, affected nodes and incomplete rules. I normalize that data, show concrete fixes and export a report. The proof is a controlled before–after fixture with six rule failures cleared, not a claim of WCAG certification. The optional AI step is separated from detection so a model can’t change the measurements.”

## License

MIT for the project source. Dependencies retain their individual licenses.
