# Great Lakes AI Visibility

Helping others get found via AI chat.

One-page site for West Michigan plumbers, HVAC, roofers, dentists and law firms: a free 3-step generator for
`llms.txt`, JSON-LD schema and an `/ai-facts` page, plus a $149 audit and a $1,050 done-for-you offer.

- `index.html`: the whole site (React + Tailwind from CDN, no build step). Edit the `CONFIG` block at the top of the script for brand, prices, checkout links and the lead endpoint. FAQ answers live in the `faq-ld` JSON-LD block in `<head>`.
- `appscript/`: Google Apps Script lead capture (Sheet + emails). Setup: `appscript/SETUP.md`.

Before launch: confirm the Yext 2026 stats (47%, 28%) against the report, and replace the placeholder phone and email in `CONFIG`.
