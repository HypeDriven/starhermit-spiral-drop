// Adds translations for new English strings to every locale table: reads
// out/l10n/<lang>.json (flat English -> translation, one file per language,
// written by the translators) and appends the keys to assets/strings.json and
// assets/l10n/strings/<locale>.json. English locales take the key itself.
// Usage: node tools/add-strings.mjs   (keys missing from en-US are added)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tablesPath = join(root, 'assets/strings.json');
const raw = readFileSync(tablesPath, 'utf8');
const tables = JSON.parse(raw);
const keys = JSON.parse(readFileSync(join(root, 'out/l10n/keys.json'), 'utf8'));
const langOf = (loc) => (loc.startsWith('en-') ? 'en' : loc === 'zh-SG' ? 'zh-Hans' : loc === 'zh-HK' ? 'zh-Hant' : loc.split('-')[0]);
const src = {};
const missing = [];
for (const loc of Object.keys(tables)) {
  const lang = langOf(loc);
  if (lang !== 'en' && !src[lang]) {
    const f = join(root, 'out/l10n', lang + '.json');
    if (!existsSync(f)) { missing.push(lang); continue; }
    src[lang] = JSON.parse(readFileSync(f, 'utf8'));
  }
}
if (missing.length) { console.error('missing translations for: ' + [...new Set(missing)].join(' ')); process.exit(1); }
let added = 0, bad = 0;
for (const loc of Object.keys(tables)) {
  const lang = langOf(loc);
  for (const k of keys) {
    const v = lang === 'en' ? k : src[lang][k];
    if (typeof v !== 'string' || !v.trim()) { console.error(`${loc}: no translation for ${k}`); bad++; continue; }
    const want = (k.match(/\{\w+\}/g) || []).sort().join();
    if (want !== (v.match(/\{\w+\}/g) || []).sort().join()) { console.error(`${loc}: placeholders differ: ${k} -> ${v}`); bad++; continue; }
    if (!(k in tables[loc])) { tables[loc][k] = v; added++; }
  }
}
if (bad) process.exit(1);
const nl = raw.endsWith('\n') ? '\n' : '';
writeFileSync(tablesPath, JSON.stringify(tables) + nl);
for (const loc of Object.keys(tables)) {
  const f = join(root, 'assets/l10n/strings', loc + '.json');
  const old = readFileSync(f, 'utf8');
  writeFileSync(f, JSON.stringify(tables[loc]) + (old.endsWith('\n') ? '\n' : ''));
}
console.log(`added ${added} entries across ${Object.keys(tables).length} locales`);
