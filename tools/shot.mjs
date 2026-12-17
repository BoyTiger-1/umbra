// Screenshot harness: node shot.mjs <out.png> [query] [action]
import { chromium } from 'playwright';
const [,, out, query = '', action = ''] = process.argv;
const b = await chromium.launch({ headless: true, executablePath: process.env.CHROME || '/Users/ronit/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await p.goto('http://127.0.0.1:5107/' + query, { waitUntil: 'networkidle' });
await p.waitForTimeout(1200);
if (action === 'method') await p.click('#methodLink');
if (action === 'play') { await p.click('#play'); await p.waitForTimeout(2300); }
await p.waitForTimeout(500);
await p.screenshot({ path: out });
const t = await p.evaluate(() => ({ pdeg: document.getElementById('pdeg').textContent, opt: document.getElementById('opt').textContent, people: document.getElementById('people').textContent, blocks: document.getElementById('blocks').textContent, mult: document.querySelector('.mult')?.textContent }));
console.log(JSON.stringify(t)); if (errs.length) console.log(errs.join('\n'));
await b.close();
