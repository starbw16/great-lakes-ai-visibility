# Great Lakes AI Visibility

Helping others get found via AI chat.

One-page site for West Michigan plumbers, HVAC, roofers, dentists, law firms and pet groomers: a free 3-step generator for
`llms.txt`, JSON-LD schema and an `/ai-facts` page, plus a $149 audit and a $1,050 done-for-you offer.

- `index.html`: the whole site (React + Tailwind from CDN, no build step). Edit the `CONFIG` block at the top of the script for brand, prices, checkout links and the lead endpoint. FAQ answers live in the `faq-ld` JSON-LD block in `<head>`.
- AI and search findability: `robots.txt` (welcomes AI crawlers), `sitemap.xml`, `llms.txt`, `ai-facts.html`, and schema.org JSON-LD plus meta/Open Graph tags in the `<head>` of `index.html`.
- `scripts/prerender.mjs`: writes a plain-HTML copy of the page inside `<div id="root">` so crawlers that don't run JavaScript can read it. The `Prerender` GitHub Action runs it on every push to main that changes `index.html`, so you never edit that snapshot by hand. To run it locally: `cd scripts && npm ci && npm run prerender`.
- `appscript/`: Google Apps Script lead capture (Sheet + emails). Setup: `appscript/SETUP.md`.

Before launch: confirm the Yext 2026 stats (47%, 28%) against the report, and replace the placeholder phone and email in `CONFIG`.
