// Renders the React app in index.html to plain HTML and writes it inside <div id="root">,
// between the prerender markers. Crawlers that don't run JavaScript (most AI bots) then see
// the real page. In the browser, React replaces this snapshot as soon as it loads.
//
// Run: cd scripts && npm ci && npm run prerender
// The "Prerender" GitHub Action runs this on every push to main that changes index.html.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const htm = require('htm');

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(here, '..', 'index.html');
const src = fs.readFileSync(file, 'utf8');

const START = '<!-- prerender:start -->';
const END = '<!-- prerender:end -->';
if (!src.includes(START) || !src.includes(END)) throw new Error('prerender markers not found in index.html');

// The app script is the inline <script> that calls ReactDOM.createRoot.
const scripts = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const app = scripts.find(s => s.includes('ReactDOM.createRoot'));
if (!app) throw new Error('app script not found');

const faq = src.match(/<script type="application\/ld\+json" id="faq-ld">([\s\S]*?)<\/script>/);
if (!faq) throw new Error('faq-ld block not found');

let element = null;
const sandbox = {
  React,
  htm,
  ReactDOM: { createRoot: () => ({ render: el => { element = el; } }) },
  document: {
    getElementById: id => (id === 'faq-ld' ? { textContent: faq[1] } : {}),
    documentElement: { dataset: { theme: 'dark' } },
  },
  localStorage: { getItem: () => null, setItem: () => {} },
  location: { href: 'https://starbw16.github.io/great-lakes-ai-visibility/' },
  navigator: {},
  window: {},
  console,
  setTimeout, clearTimeout, URL, Blob: class {}, fetch: async () => {},
  addEventListener() {}, removeEventListener() {},
};
vm.runInNewContext(app, sandbox, { filename: 'index.html#app' });
if (!element) throw new Error('app did not render');

const markup = renderToStaticMarkup(element);
const out = src.replace(
  new RegExp(START + '[\\s\\S]*?' + END),
  () => START + markup + END,
);
if (out !== src) {
  fs.writeFileSync(file, out);
  console.log('index.html updated (' + markup.length + ' chars of static HTML)');
} else {
  console.log('index.html already up to date');
}
