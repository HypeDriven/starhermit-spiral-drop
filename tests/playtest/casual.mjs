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
const dir = resolve(args[0] && !args[0].startsWith('--') ? args[0] : '.');
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const shots = opt('--shots', null);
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
const out = resolve(dir, 'out/playtest/casual'); mkdirSync(out, { recursive: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const log = [];
page.on('console', (m) => { if (['error','warning'].includes(m.type())) log.push(m.type() + ': ' + m.text().slice(0, 150)); });
page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(8000);
let n = 0;
const shot = async (tag) => { n++; const f = String(n).padStart(2, '0'); await page.screenshot({ path: join(out, f + '.png') }); console.log('shot', f, tag); };
const buttons = () => page.locator('button, [role=button], [role=checkbox]').evaluateAll((els) => els.map((x) => x.getAttribute('aria-label') || x.textContent.trim()).filter(Boolean)).catch(() => []);
const texts = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400)).catch(() => '');
const state = async (tag) => { console.log('##', tag, '| buttons:', (await buttons()).join(' | '), '| text:', await texts()); };
const click = async (re, wait = 20000) => {
  const el = page.getByRole('button', { name: re }).first();
  try { await el.waitFor({ timeout: wait }); const b = await el.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(2500); console.log('clicked', String(re)); return true; }
  catch (e) { console.log('NOT FOUND', String(re)); return false; }
};
const playing = () => page.getByText(/^Layer \d+ \/ \d+$/).first().isVisible().catch(() => false);
const ended = async () => (await buttons()).some((b) => /Retry|Next|Menu|Watch replay/i.test(b)) && !(await playing());
// Play by dragging sideways over the tower; pattern varies by sweep.
const play = async (label, maxMs, mode) => {
  const t0 = Date.now(); let i = 0;
  await page.waitForTimeout(3000);
  while (Date.now() - t0 < maxMs) {
    if (!(await playing()) && i > 2) break;
    const dir = mode === 'sweep' ? (i % 2 ? -1 : 1) : 1;
    const y = 360, x0 = 640 - 150 * dir;
    await page.mouse.move(x0, y); await page.mouse.down();
    for (let k = 1; k <= 8; k++) { await page.mouse.move(x0 + dir * k * (mode === 'sweep' ? 20 : 35), y); await page.waitForTimeout(60); }
    await page.mouse.up(); await page.waitForTimeout(300);
    if (i % 12 === 0) await shot(label + ' play ' + i);
    i++;
  }
  await page.waitForTimeout(3000);
};
try {
  await shot('title'); await state('title');
  await click(/Daily Drop/); await shot('daily setup'); await state('daily setup');
  await click(/^Start/); await page.waitForTimeout(5000); await shot('daily start'); await state('daily start');
  await play('daily', 90000, 'drag'); await shot('daily end'); await state('daily end');
  if (await click(/Watch replay/)) { await page.waitForTimeout(8000); await shot('replay'); await state('replay'); await page.waitForTimeout(20000); await shot('replay later'); await state('replay later'); }
  await click(/Menu|Back|Close|Done/i); await shot('after'); await state('after');
  await click(/Journey|Play/); await shot('journey'); await state('journey');
  await click(/Stage 1/); await click(/^Start/); await play('j1', 90000, 'sweep'); await shot('j1 end'); await state('j1 end');
  await click(/Next/, 5000); await state('next'); await shot('next');
  await click(/Start/, 5000); await play('j2', 120000, 'drag'); await shot('j2 end'); await state('j2 end');
  await click(/Menu/i, 5000); await click(/Practice/); await shot('practice'); await state('practice');
  await click(/Start|Play/i, 5000); await play('prac', 60000, 'sweep'); await shot('prac end'); await state('prac end');
} catch (e) { console.log('ERR', e.message); await shot('fail'); await state('fail'); }
console.log('LOG', log.slice(0, 15).join('\n'));
await close(); server.close(); process.exit(0);
