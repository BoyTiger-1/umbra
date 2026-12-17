// Captures the README/Devpost screenshots into ../docs. Needs the app on :5107.
import { chromium } from 'playwright';
const E = process.env.CHROME || '/Users/ronit/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const D = new URL('../docs/', import.meta.url).pathname;
const b = await chromium.launch({ headless: true, executablePath: E });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
const go = async (q) => { await p.goto('http://127.0.0.1:5107/' + q, { waitUntil: 'networkidle' }); await p.waitForTimeout(1100); };
await go(''); await p.screenshot({ path: D + '1-plan.png' });
await go('?layer=heat&select=484530023152');
await p.evaluate(() => { const { F } = window.__umbra; });
await p.screenshot({ path: D + '2-block-detail.png' });
await go('?layer=holc'); await p.screenshot({ path: D + '3-redlining.png' });
await go('?budget=50000'); await p.evaluate(() => document.getElementById('rail').scrollTo(0, 640)); await p.waitForTimeout(500);
await p.screenshot({ path: D + '4-baselines-and-curve.png' });
await go(''); await p.click('#methodLink'); await p.waitForTimeout(400); await p.screenshot({ path: D + '5-method.png' });
console.log('errors:', errs); await b.close();
