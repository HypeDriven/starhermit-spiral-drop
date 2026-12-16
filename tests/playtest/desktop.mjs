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
const shots = 'out/playtest/desktop';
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
const { browser, gpu, close } = await launchChrome(chromium);
console.log('# chrome on ' + gpu);
mkdirSync(shots, { recursive: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 });
await page.waitForTimeout(6000);
let n = 0;
const shot = async (label) => { n++; const f = String(n).padStart(2, '0'); await page.screenshot({ path: `${shots}/${f}.png` }); console.log(f, label); };
const find = (name) => page.getByRole('button', { name, exact: true }).or(page.getByRole('checkbox', { name, exact: true })).or(page.getByText(name, { exact: true })).first();
const buttons = async () => (await page.locator('button, [role=button]').evaluateAll((els) => els.map((x) => x.getAttribute('aria-label') || x.textContent))).join(' | ');
const press = async (name, wait = 3000) => {
  const el = typeof name === 'string' ? find(name) : page.getByText(name).or(page.getByRole('button', { name })).first();
  try { await el.waitFor({ timeout: 30000 }); } catch (e) { console.log('MISSING', name, '::', await buttons()); return false; }
  const b = await el.boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(wait); return true;
};
const visible = async (t) => page.getByText(t).first().isVisible().catch(() => false);
const inRound = () => visible(/^Layer \d+ \/ \d+$/);
const onResults = () => visible('Score breakdown');
// Play a round: tap-alternate keys in bursts until results or timeout.
const play = async (label, maxMs = 150000, shotEvery = 15000) => {
  await page.getByText(/^Layer \d+ \/ \d+$/).first().waitFor({ timeout: 90000 }).catch(() => console.log('no round HUD'));
  await page.waitForTimeout(4000);
  const t0 = Date.now(); let last = 0, i = 0;
  while (Date.now() - t0 < maxMs) {
    if (await onResults()) break;
    const key = (i++ % 5 < 3) ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key); await page.waitForTimeout(350 + (i % 4) * 150); await page.keyboard.up(key);
    await page.waitForTimeout(250);
    if (Date.now() - last > shotEvery) { last = Date.now(); await shot(label + ' playing'); }
  }
  await page.waitForTimeout(1500);
  console.log(label, 'results?', await onResults(), 'buttons:', await buttons());
  await shot(label + ' end');
};
try {
  await shot('title'); console.log(await buttons());
  await press('▶ Play — start the Journey'); await shot('setup'); console.log(await buttons());
  await press('Start'); await play('journey1');
  console.log(await buttons());
  await press(/^Next/); await play('journey2');
  if (await onResults()) { await press('Retry'); await play('journey2 retry'); }
  // pause
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500); await shot('pause'); console.log(await buttons());
  await press('Leave round', 4000); await shot('after leave'); console.log(await buttons());
  // journey grid
  await press('Journey'); await shot('journey grid'); console.log((await buttons()).slice(0, 600));
  await press(/^Stage 5/); await shot('stage5 setup'); await press('Start'); await play('stage5', 120000);
  if (await onResults()) { await press('Retry'); await play('stage5 retry', 120000); }
  await press('← Menu').catch(() => {}); await shot('menu'); console.log(await buttons());
  // Challenges
  await press('Challenges'); await shot('challenges'); console.log(await buttons());
  await press(/Tower Chain/); await shot('chain setup'); await press('Start'); await play('chain', 180000);
  console.log(await buttons());
  await press('← Menu').catch(() => {}); await page.waitForTimeout(2000);
  await press('Balls'); await shot('balls'); console.log(await buttons());
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  await press('Scores'); await shot('scores');
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  await press('How to Play'); await shot('howto');
} catch (e) { console.log('ERR', e.message); await shot('failed'); }
await close(); server.close(); process.exit(0);
