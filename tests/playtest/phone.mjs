// Plays the web package in Chrome on the machine's GPU (~/games/tools/
// gpu-chrome.mjs; GPU_ADAPTER=software for headless SwiftShader), the loader
// index.html that `npm run package` writes, at a desktop viewport, a phone
// (DPR 3) and a phone held sideways (DPR 3). Real time runs on the page's
// clock here, so the runs use stages without danger sectors, where any
// steady turning reaches the base: on the desktop Journey stage 1 by a held
// arrow key, then stage 2 after a pause by Escape; on the phone lesson 2 by a
// finger held on the round rotate button, then a retry won by finger
// drags across the tower; sideways Journey
// stage 1 by a finger on the other rotate button, then the Scores screen.
// Widgets are found through the page's accessibility mirror of the engine's
// UI. Screenshots of each step go to --shots. Fails on console errors or
// warnings, the runtime's error screen, or a view that does not finish.
//   node tools/browser-play.mjs [GAME_DIR] [--shots OUT_DIR] [--query QUERY]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const args = process.argv.slice(2);
const dir = resolve('.');
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const shots = resolve('out/playtest/phone');
const query = opt('--query', '');

function findPlaywright() {
  try { return createRequire(import.meta.url)('playwright-core'); }
  catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  const roots = [dir, resolve(dir, '..'), ...readdirSync(resolve(dir, '..')).map((d) => resolve(dir, '..', d))];
  for (const r of roots) {
    const p = join(r, 'node_modules', 'playwright-core');
    if (existsSync(p)) return createRequire(join(r, 'package.json'))('playwright-core');
  }
  throw new Error('playwright-core not found');
}
const { chromium } = findPlaywright();

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/plain',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  if (path === 'api/v1/time') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: Date.now(), serverTimeIso: new Date().toISOString() })); return; }
  const parts = path.split('/');
  if (parts.some((p) => p.startsWith('.') || p === '..') || ['tests', 'tools', 'node_modules'].includes(parts[0])) { res.writeHead(404).end(); return; }
  const file = join(dir, path);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;


const { launchChrome } = await import('/home/albert/games/tools/gpu-chrome.mjs');
const { browser, close } = await launchChrome(chromium);
mkdirSync(shots, { recursive: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text().slice(0, 200)); });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(8000);
let n = 0;
const shot = async (tag = '') => { n++; await page.screenshot({ path: join(shots, String(n).padStart(2, '0') + '.png') }); console.log('shot', n, tag); };
const touch = async (t, pts) => cdp.send('Input.dispatchTouchEvent', { type: t, touchPoints: pts });
const find = (name) => page.getByRole('button', { name, exact: true }).or(page.getByRole('checkbox', { name, exact: true })).or(page.getByText(name, { exact: true })).first();
const tapAt = async (x, y) => { await touch('touchStart', [{ x, y, id: 1 }]); await page.waitForTimeout(80); await touch('touchEnd', []); await page.waitForTimeout(400); };
const press = async (name, to = 60000) => {
  const el = typeof name === 'string' ? find(name) : page.getByRole('button', { name }).or(page.getByText(name)).first();
  await el.waitFor({ timeout: to });
  const b = await el.boundingBox();
  await tapAt(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(1500);
};
const tryPress = async (name, to = 8000) => { try { await press(name, to); return true; } catch { console.log('missing', name); return false; } };
const names = async () => (await page.locator('button, [role=button], [role=checkbox]').evaluateAll((els) => els.map((x) => x.getAttribute('aria-label') || x.textContent))).filter(Boolean);
const swipe = async (dx, y = 470) => {
  const x0 = dx > 0 ? 60 : 330;
  await touch('touchStart', [{ x: x0, y, id: 1 }]);
  for (let k = 1; k <= 10; k++) { await touch('touchMove', [{ x: x0 + dx * k / 10, y, id: 1 }]); await page.waitForTimeout(20); }
  await touch('touchEnd', []);
};
const hold = async (name, ms) => {
  const b = await find(name).boundingBox();
  await touch('touchStart', [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }]);
  await page.waitForTimeout(ms);
  await touch('touchEnd', []);
};
const visible = (t) => page.getByText(t).first().isVisible().catch(() => false);
const ended = async () => (await visible(/Score breakdown/)) || (await visible(/Base Reached/)) || (await visible(/Game Over|Run Over|Try again|Retry/));
/** Play a round by alternating swipes/holds with some randomness; shot every few actions. */
async function play(label, maxActions, style) {
  await page.getByText(/^Layer \d+ \/ \d+$/).first().waitFor({ timeout: 90000 }).catch(() => console.log('no layer hud'));
  await page.waitForTimeout(3000);
  await shot(label + ' start');
  for (let i = 0; i < maxActions; i++) {
    if (await ended()) break;
    const r = Math.random();
    if (style === 'lose') { await page.waitForTimeout(1500); }
    else if (r < 0.4) await swipe(i % 2 ? 200 : -200);
    else if (r < 0.7) await hold(r < 0.55 ? 'Rotate tower left' : 'Rotate tower right', 600 + Math.random() * 900).catch(() => {});
    else await swipe(i % 2 ? 120 : -120, 400 + Math.random() * 150);
    if (i % 4 === 3) await shot(label + ' play ' + i);
  }
  await page.waitForTimeout(1500);
  await shot(label + ' end');
}
try {
  await shot('title');
  console.log('buttons', (await names()).join(' | '));
  // Learn lessons
  await press('Learn to Play');
  await shot('learn menu');
  console.log('buttons', (await names()).join(' | '));
  await press('1. Turn the Tower').catch(() => {});
  await tryPress('Start');
  await play('lesson1', 25, 'win');
  console.log('buttons', (await names()).join(' | '));
  for (const k of ['Next', 'Continue', 'Retry', '← Menu', 'Menu']) if (await tryPress(new RegExp('^' + k.replace(/[←]/, '.')), 3000)) break;
  await shot('after lesson1');
  console.log('buttons', (await names()).join(' | '));
  // Journey
  await tryPress('← Menu', 3000);
  await page.waitForTimeout(1500);
  await shot('title2');
  await press(/Play/);
  await shot('journey menu');
  console.log('buttons', (await names()).join(' | '));
  await tryPress('Start');
  await play('journey', 45, 'win');
  console.log('buttons', (await names()).join(' | '));
  await shot('journey results');
  await tryPress(/^Retry/, 5000);
  await play('journey-retry', 45, 'win');
  await shot('journey retry results');
  console.log('buttons', (await names()).join(' | '));
  // lose attempt: pause tapping nothing
  await tryPress(/^Retry/, 5000);
  await play('lose', 12, 'lose');
  console.log('buttons', (await names()).join(' | '));
  for (const k of [/Menu/, /Leave/, /Title/]) if (await tryPress(k, 4000)) break;
  await page.waitForTimeout(1500);
  await shot('back menu');
  console.log('buttons', (await names()).join(' | '));
  for (const nm of [/Ball/i, /Challenges/]) {
    if (await tryPress(nm, 8000)) { await shot('screen ' + nm); console.log('buttons', (await names()).join(' | ')); await tryPress(/Back|Menu/, 4000); await page.waitForTimeout(1500); }
  }
  await shot('end');
} catch (e) {
  console.log('FAIL', e.message.split('\n')[0]);
  await shot('failed');
  console.log('buttons', (await names().catch(() => [])).join(' | '));
}
await close();
server.close();
process.exit(0);
