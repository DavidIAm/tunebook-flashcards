# Tunebook Flashcards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Node.js CLI that turns a thesession.org member's tunebook into a printable double-sided flashcard PDF (front: names + meter/key edge indicators; back: first bars per key via abcjs).

**Architecture:** A one-way pipeline — `cli → session-client (cached HTTP) → tune-model → layout → render (HTML) → pdf (headless Chrome) → PDF`. Pure modules (abc, palette, tune-model, layout) are unit-tested with `node:test`; the only browser-dependent step (`pdf.js`) is isolated and integration-smoke-tested.

**Tech Stack:** Node.js ≥ 20 (ESM), `abcjs` (engraving), `puppeteer-core` + system Chrome (print-to-PDF), `node:test` (built-in runner). No build step.

## Global Constraints

- **Runtime:** Node.js ≥ 20, ESM (`"type": "module"`). Use the built-in `node:test` runner and `node:assert/strict`. No transpiler/bundler.
- **Dependencies:** only `abcjs` and `puppeteer-core`. No other runtime deps; no dev deps.
- **No network in unit tests:** inject a fake `fetch` / fake client. Only the explicitly-gated pdf/e2e smoke tests may touch Chrome, and they skip when Chrome is absent.
- **thesession API:** base `https://thesession.org`; always send a browser `User-Agent` (`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0 Safari/537.36`) — the API returns 403 otherwise. JSON via `?format=json`.
- **Meter palette (hex, verbatim):** `4/4 #2f6fed`, `6/8 #1f9d57`, `9/8 #14a3a3`, `12/8 #7b53d6`, `2/4 #e8821a`, `3/4 #d23f6f`, `3/2 #8a6d3b`. Meter slot order: `4/4, 6/8, 9/8, 12/8, 2/4, 3/4, 3/2`.
- **Key-signature ramp (hex, by signed accidental count):** `-1 #d97706`, `0 #6b7280`, `1 #14b8a6`, `2 #3b82f6`, `3 #6366f1`, `4 #8b5cf6`. Fallback color `#6b7280`. Sig slot order: `-1, 0, 1, 2, 3, 4`.
- **Layout:** US Letter; default grid 2×4 (8/page); duplex default with long-edge column mirror; `--layout foldover` alt; `--bw` renders bands gray.
- **Card content:** front = key band (top) + meter band (right) + name + type + aliases; back = up to 2 keys (deduped by key, ranked by setting count then lowest id), first `barsMin` bars (or `barsMax` when only one key).

---

### Task 1: Project scaffold + `abc.meterFor`

**Files:**
- Create: `package.json`, `.gitignore` (exists — verify), `src/abc.js`, `test/abc.test.js`

**Interfaces:**
- Produces: `meterFor(type) → { meter: string, unitNote: string }` (e.g. `{ meter:'6/8', unitNote:'1/8' }`).

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "tunebook-flashcards",
  "version": "0.1.0",
  "type": "module",
  "bin": { "tunebook-flashcards": "bin/tunebook-flashcards.js" },
  "scripts": { "test": "node --test", "start": "node bin/tunebook-flashcards.js" },
  "engines": { "node": ">=20" },
  "dependencies": { "abcjs": "^6.4.0", "puppeteer-core": "^23.0.0" }
}
```

- [ ] **Step 2: Install deps**

Run: `npm install`
Expected: `node_modules/` populated; `abcjs` and `puppeteer-core` present. (puppeteer-core does NOT download Chromium — we use system Chrome.)

- [ ] **Step 3: Write the failing test** — `test/abc.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meterFor } from '../src/abc.js';

test('meterFor maps known types', () => {
  assert.equal(meterFor('reel').meter, '4/4');
  assert.equal(meterFor('hornpipe').meter, '4/4');
  assert.equal(meterFor('jig').meter, '6/8');
  assert.equal(meterFor('slip jig').meter, '9/8');
  assert.equal(meterFor('slide').meter, '12/8');
  assert.equal(meterFor('polka').meter, '2/4');
  assert.equal(meterFor('waltz').meter, '3/4');
});
test('meterFor is case/space tolerant and defaults to 4/4', () => {
  assert.equal(meterFor('  Slip Jig ').meter, '9/8');
  assert.equal(meterFor('mazurka').meter, '3/4');
  assert.equal(meterFor('whatever').meter, '4/4');
  assert.equal(meterFor('jig').unitNote, '1/8');
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `node --test test/abc.test.js`
Expected: FAIL — `meterFor` not exported.

- [ ] **Step 5: Implement** — `src/abc.js`

```js
const METER_BY_TYPE = {
  reel: '4/4', hornpipe: '4/4', barndance: '4/4', strathspey: '4/4', march: '4/4',
  jig: '6/8', 'slip jig': '9/8', slide: '12/8', polka: '2/4',
  waltz: '3/4', mazurka: '3/4', 'three-two': '3/2',
};

export function meterFor(type) {
  const key = String(type || '').trim().toLowerCase();
  return { meter: METER_BY_TYPE[key] || '4/4', unitNote: '1/8' };
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `node --test test/abc.test.js`
Expected: PASS (2 tests).

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json src/abc.js test/abc.test.js
git commit -m "feat: project scaffold + abc.meterFor"
```

---

### Task 2: `abc.firstBars`

**Files:**
- Modify: `src/abc.js`
- Test: `test/abc.test.js`

**Interfaces:**
- Produces: `firstBars(body, n) → string` — first `n` bar-tokens of an ABC body, rejoined as `|t1|t2|`. Empty string if none.

- [ ] **Step 1: Write the failing test** (append to `test/abc.test.js`)

```js
import { firstBars } from '../src/abc.js';

test('firstBars takes first n bar tokens, stripping repeats and line marks', () => {
  const body = '|:D2|EBBA B2 EB|B2 AB dBAG|FDAD BDAD|! FDAD dAFD:|';
  assert.equal(firstBars(body, 2), '|D2|EBBA B2 EB|');
  assert.equal(firstBars(body, 3), '|D2|EBBA B2 EB|B2 AB dBAG|');
});
test('firstBars handles empty/garbage', () => {
  assert.equal(firstBars('', 2), '');
  assert.equal(firstBars('|:|::|', 2), '');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/abc.test.js`
Expected: FAIL — `firstBars` not exported.

- [ ] **Step 3: Implement** (add to `src/abc.js`)

```js
export function firstBars(body, n) {
  const cleaned = String(body || '').replace(/[!\n\r]+/g, ' ');
  const tokens = cleaned
    .split('|')
    .map((t) => t.replace(/^[\s:]+|[\s:]+$/g, '')) // strip surrounding spaces/repeat colons
    .filter((t) => t.length > 0);
  const bars = tokens.slice(0, n);
  return bars.length ? '|' + bars.join('|') + '|' : '';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/abc.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/abc.js test/abc.test.js
git commit -m "feat: abc.firstBars"
```

---

### Task 3: `abc.keySignature` + `abc.prettyKey`

**Files:**
- Modify: `src/abc.js`
- Test: `test/abc.test.js`

**Interfaces:**
- Produces:
  - `keySignature(key) → { count: number, label: string } | null` — signed accidental count (sharps +, flats −) and label like `2♯`, `1♭`, `0`.
  - `prettyKey(key) → string` — `"E dor"`, `"D maj"`; returns input unchanged if unparseable.

- [ ] **Step 1: Write the failing test** (append)

```js
import { keySignature, prettyKey } from '../src/abc.js';

test('keySignature: modal cousins share a signature', () => {
  for (const k of ['Edorian', 'Dmajor', 'Amixolydian', 'Bminor']) {
    assert.deepEqual(keySignature(k), { count: 2, label: '2♯' }, k);
  }
  for (const k of ['Gmajor', 'Ador', 'Eminor']) {
    assert.equal(keySignature(k).count, 1, k);
  }
  assert.equal(keySignature('Cmajor').count, 0);
  assert.equal(keySignature('Amin').count, 0);
  assert.equal(keySignature('Ddorian').count, 0);
  assert.deepEqual(keySignature('Fmajor'), { count: -1, label: '1♭' });
});
test('keySignature: null on garbage', () => {
  assert.equal(keySignature('zzz'), null);
  assert.equal(keySignature(''), null);
});
test('prettyKey shortens mode', () => {
  assert.equal(prettyKey('Edorian'), 'E dor');
  assert.equal(prettyKey('Dmajor'), 'D maj');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/abc.test.js`
Expected: FAIL — not exported.

- [ ] **Step 3: Implement** (add to `src/abc.js`)

```js
const MAJOR_SHARPS = { C:0, G:1, D:2, A:3, E:4, B:5, 'F#':6, 'C#':7,
  F:-1, Bb:-2, Eb:-3, Ab:-4, Db:-5, Gb:-6, Cb:-7 };
const MODE_OFFSET = { ionian:0, major:0, maj:0, lydian:1, lyd:1,
  mixolydian:-1, mix:-1, mixo:-1, dorian:-2, dor:-2,
  aeolian:-3, minor:-3, min:-3, aeo:-3, phrygian:-4, phr:-4, locrian:-5, loc:-5 };
const MODE_ABBR = { major:'maj', ionian:'maj', minor:'min', aeolian:'min',
  dorian:'dor', mixolydian:'mix', lydian:'lyd', phrygian:'phr', locrian:'loc' };

function parseKey(key) {
  const m = String(key || '').replace(/\s+/g, '').match(/^([A-Ga-g])([#b♯♭]?)([A-Za-z]*)$/);
  if (!m) return null;
  const tonic = m[1].toUpperCase() + (m[2] === '♯' ? '#' : m[2] === '♭' ? 'b' : m[2]);
  const mode = (m[3] || 'major').toLowerCase();
  return { tonic, mode };
}

export function keySignature(key) {
  const p = parseKey(key);
  if (!p) return null;
  const base = MAJOR_SHARPS[p.tonic];
  const off = MODE_OFFSET[p.mode];
  if (base === undefined || off === undefined) return null;
  const count = base + off;
  const label = count === 0 ? '0' : `${Math.abs(count)}${count > 0 ? '♯' : '♭'}`;
  return { count, label };
}

export function prettyKey(key) {
  const p = parseKey(key);
  if (!p) return String(key || '');
  return `${p.tonic} ${MODE_ABBR[p.mode] || p.mode.slice(0, 3)}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/abc.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/abc.js test/abc.test.js
git commit -m "feat: abc.keySignature + prettyKey"
```

---

### Task 4: `abc.buildAbc`

**Files:**
- Modify: `src/abc.js`
- Test: `test/abc.test.js`

**Interfaces:**
- Consumes: `meterFor`, `firstBars`, `parseKey` (internal).
- Produces: `buildAbc({ key, type, body, bars }) → string` — a complete ABC tune string (header + first `bars` bars) ready for `ABCJS.renderAbc`.

- [ ] **Step 1: Write the failing test** (append)

```js
import { buildAbc } from '../src/abc.js';

test('buildAbc synthesizes a header + first bars', () => {
  const out = buildAbc({ key: 'Edorian', type: 'reel', body: '|:D2|EBBA B2 EB|B2 AB dBAG|', bars: 2 });
  assert.match(out, /^X:1/m);
  assert.match(out, /^L:1\/8/m);
  assert.match(out, /^M:4\/4/m);
  assert.match(out, /^K:E dorian/m);
  assert.match(out, /\|D2\|EBBA B2 EB\|/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/abc.test.js`
Expected: FAIL — not exported.

- [ ] **Step 3: Implement** (add to `src/abc.js`; export `parseKey` is not needed — reuse internal)

```js
export function buildAbc({ key, type, body, bars }) {
  const { meter, unitNote } = meterFor(type);
  const p = parseKey(key);
  const kField = p ? `${p.tonic} ${p.mode}` : 'C';
  const measures = firstBars(body, bars);
  return `X:1\nL:${unitNote}\nM:${meter}\nK:${kField}\n${measures}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/abc.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/abc.js test/abc.test.js
git commit -m "feat: abc.buildAbc"
```

---

### Task 5: `session-client` core — cached fetch + `resolveMember`

**Files:**
- Create: `src/session-client.js`, `test/session-client.test.js`

**Interfaces:**
- Produces: `createSessionClient({ cacheDir, fetchImpl, ua }) → { resolveMember, fetchTunebook, fetchTune }`.
  - `resolveMember(ref) → Promise<number>` — numeric ref passes through; else searches `/members/search?q=…&format=json` and requires exactly one case-insensitive name match (throws on 0 or >1, listing candidates).

- [ ] **Step 1: Write the failing test** — `test/session-client.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSessionClient } from '../src/session-client.js';

function fakeFetch(routes) {
  return async (url) => {
    const body = routes[url];
    if (body === undefined) return { ok: false, status: 404, async json() { return {}; } };
    return { ok: true, status: 200, async json() { return body; } };
  };
}
const cacheDir = () => mkdtempSync(join(tmpdir(), 'tbf-'));

test('resolveMember passes numeric ids through', async () => {
  const c = createSessionClient({ cacheDir: cacheDir(), fetchImpl: fakeFetch({}) });
  assert.equal(await c.resolveMember('91008'), 91008);
});
test('resolveMember resolves a unique username', async () => {
  const url = 'https://thesession.org/members/search?q=skylos&format=json';
  const c = createSessionClient({ cacheDir: cacheDir(),
    fetchImpl: fakeFetch({ [url]: { total: 1, members: [{ id: 91008, name: 'skylos' }] } }) });
  assert.equal(await c.resolveMember('skylos'), 91008);
});
test('resolveMember throws on no match and on ambiguity', async () => {
  const url = (q) => `https://thesession.org/members/search?q=${q}&format=json`;
  const none = createSessionClient({ cacheDir: cacheDir(), fetchImpl: fakeFetch({ [url('x')]: { total: 0, members: [] } }) });
  await assert.rejects(() => none.resolveMember('x'), /no member/i);
  const many = createSessionClient({ cacheDir: cacheDir(),
    fetchImpl: fakeFetch({ [url('jo')]: { total: 2, members: [{ id: 1, name: 'jo' }, { id: 2, name: 'Jo' }] } }) });
  await assert.rejects(() => many.resolveMember('jo'), /multiple/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/session-client.test.js`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement** — `src/session-client.js`

```js
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://thesession.org';
const DEFAULT_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0 Safari/537.36';

export function createSessionClient({ cacheDir = '.cache', fetchImpl = globalThis.fetch, ua = DEFAULT_UA } = {}) {
  mkdirSync(cacheDir, { recursive: true });

  async function getJson(url) {
    const file = join(cacheDir, createHash('sha1').update(url).digest('hex') + '.json');
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
    let res, attempt = 0;
    while (true) {
      res = await fetchImpl(url, { headers: { 'User-Agent': ua, Accept: 'application/json' } });
      if (res.ok) break;
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt++));
        continue;
      }
      throw new Error(`GET ${url} → HTTP ${res.status}`);
    }
    const json = await res.json();
    writeFileSync(file, JSON.stringify(json));
    return json;
  }

  async function resolveMember(ref) {
    if (/^\d+$/.test(String(ref).trim())) return Number(ref);
    const q = encodeURIComponent(String(ref).trim());
    const data = await getJson(`${BASE}/members/search?q=${q}&format=json`);
    const members = data.members || [];
    const exact = members.filter((m) => m.name.toLowerCase() === String(ref).trim().toLowerCase());
    const pool = exact.length ? exact : members;
    if (pool.length === 0) throw new Error(`No member found for "${ref}". Pass a numeric member id instead.`);
    if (pool.length > 1) {
      const list = pool.map((m) => `${m.id} · ${m.name}`).join('\n  ');
      throw new Error(`Multiple members match "${ref}":\n  ${list}\nPass the numeric id.`);
    }
    return pool[0].id;
  }

  async function fetchTunebook(id) { /* Task 6 */ throw new Error('not implemented'); }
  async function fetchTune(id) { /* Task 6 */ throw new Error('not implemented'); }

  return { resolveMember, fetchTunebook, fetchTune, _getJson: getJson, _base: BASE };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/session-client.test.js`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/session-client.js test/session-client.test.js
git commit -m "feat: session-client cached fetch + resolveMember"
```

---

### Task 6: `session-client` — `fetchTunebook` (paginated) + `fetchTune`

**Files:**
- Modify: `src/session-client.js`
- Test: `test/session-client.test.js`

**Interfaces:**
- Produces:
  - `fetchTunebook(id) → Promise<Array<{id,name,type}>>` (walks all `pages`).
  - `fetchTune(id) → Promise<rawTuneJson>`.

- [ ] **Step 1: Write the failing test** (append)

```js
test('fetchTunebook walks all pages', async () => {
  const p = (n) => `https://thesession.org/members/5/tunebook?format=json&page=${n}`;
  const c = createSessionClient({ cacheDir: cacheDir(), fetchImpl: fakeFetch({
    [p(1)]: { pages: 2, tunes: [{ id: 1, name: 'A', type: 'reel' }] },
    [p(2)]: { pages: 2, tunes: [{ id: 2, name: 'B', type: 'jig' }] },
  }) });
  const tunes = await c.fetchTunebook(5);
  assert.deepEqual(tunes.map((t) => t.id), [1, 2]);
});
test('fetchTune fetches by id', async () => {
  const url = 'https://thesession.org/tunes/7?format=json';
  const c = createSessionClient({ cacheDir: cacheDir(), fetchImpl: fakeFetch({ [url]: { id: 7, name: 'X' } }) });
  assert.equal((await c.fetchTune(7)).name, 'X');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/session-client.test.js`
Expected: FAIL — `not implemented`.

- [ ] **Step 3: Implement** (replace the two stubs in `src/session-client.js`)

```js
  async function fetchTunebook(id) {
    const first = await getJson(`${BASE}/members/${id}/tunebook?format=json&page=1`);
    const pages = first.pages || 1;
    const all = [...(first.tunes || [])];
    for (let p = 2; p <= pages; p++) {
      const data = await getJson(`${BASE}/members/${id}/tunebook?format=json&page=${p}`);
      all.push(...(data.tunes || []));
    }
    return all.map((t) => ({ id: t.id, name: t.name, type: t.type }));
  }

  async function fetchTune(id) {
    return getJson(`${BASE}/tunes/${id}?format=json`);
  }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/session-client.test.js`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/session-client.js test/session-client.test.js
git commit -m "feat: session-client fetchTunebook + fetchTune"
```

---

### Task 7: `palette.js` + `tune-model.buildCard`

**Files:**
- Create: `src/palette.js`, `src/tune-model.js`, `test/tune-model.test.js`, `test/fixtures/cooleys.json`, `test/fixtures/single-key.json`, `test/fixtures/no-abc.json`

**Interfaces:**
- Consumes: `abc.{meterFor,keySignature,prettyKey,buildAbc}`, `palette`.
- Produces: `buildCard(raw, opts) → { name, type, aliases:[string], meter:{label,color}, keys:[{ key, label, abc, signature:{count,label,color} }] }`. `opts = { keys, barsMin, barsMax }`.

- [ ] **Step 1: Create `src/palette.js`**

```js
export const METER_COLORS = { '4/4':'#2f6fed','6/8':'#1f9d57','9/8':'#14a3a3','12/8':'#7b53d6','2/4':'#e8821a','3/4':'#d23f6f','3/2':'#8a6d3b' };
export const METER_SLOTS = ['4/4','6/8','9/8','12/8','2/4','3/4','3/2'];
export const KEYSIG_COLORS = { '-1':'#d97706','0':'#6b7280','1':'#14b8a6','2':'#3b82f6','3':'#6366f1','4':'#8b5cf6' };
export const KEYSIG_SLOTS = [-1, 0, 1, 2, 3, 4];
export const FALLBACK = '#6b7280';
export const meterColor = (m) => METER_COLORS[m] || FALLBACK;
export const sigColor = (c) => KEYSIG_COLORS[String(c)] || FALLBACK;
```

- [ ] **Step 2: Create fixtures** (trimmed real shapes)

`test/fixtures/cooleys.json`:
```json
{ "name": "Cooley's", "type": "reel",
  "aliases": ["Cooley's", "Joe Cooley's", "The Tulla"],
  "settings": [
    { "id": 1, "key": "Edorian", "abc": "|:D2|EBBA B2 EB|B2 AB dBAG|" },
    { "id": 9, "key": "Edorian", "abc": "|:E2|EBBA B2 EB|B2 AB defg|" },
    { "id": 12, "key": "Ador", "abc": "|:A2|cBAB cdef|gfed cAGE|" } ] }
```
`test/fixtures/single-key.json`:
```json
{ "name": "The Butterfly", "type": "slip jig", "aliases": [],
  "settings": [ { "id": 3, "key": "Eminor", "abc": "|:B2A FED|FEF B2A|" } ] }
```
`test/fixtures/no-abc.json`:
```json
{ "name": "Mystery", "type": "jig", "aliases": [], "settings": [] }
```

- [ ] **Step 3: Write the failing test** — `test/tune-model.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCard } from '../src/tune-model.js';

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url)));
const opts = { keys: 2, barsMin: 2, barsMax: 3 };

test('buildCard: dedupes aliases, caps keys, ranks by frequency', () => {
  const c = buildCard(fx('cooleys'), opts);
  assert.equal(c.name, "Cooley's");
  assert.deepEqual(c.aliases, ["Joe Cooley's", 'The Tulla']); // name removed
  assert.deepEqual(c.meter, { label: '4/4', color: '#2f6fed' });
  assert.equal(c.keys.length, 2);
  assert.equal(c.keys[0].label, 'E dor');          // Edorian has 2 settings → first
  assert.equal(c.keys[0].signature.count, 2);
  assert.equal(c.keys[1].label, 'A dor');
});
test('buildCard: single key uses barsMax', () => {
  const c = buildCard(fx('single-key'), opts);
  assert.equal(c.keys.length, 1);
  assert.equal((c.keys[0].abc.match(/\|/g) || []).length, 4); // 3 bars → 4 pipes
});
test('buildCard: no settings → empty keys', () => {
  assert.deepEqual(buildCard(fx('no-abc'), opts).keys, []);
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `node --test test/tune-model.test.js`
Expected: FAIL — module missing.

- [ ] **Step 5: Implement** — `src/tune-model.js`

```js
import { meterFor, keySignature, prettyKey, buildAbc } from './abc.js';
import { meterColor, sigColor } from './palette.js';

export function buildCard(raw, { keys = 2, barsMin = 2, barsMax = 3 } = {}) {
  const name = raw.name;
  const aliases = [...new Set(raw.aliases || [])].filter((a) => a !== name);
  const meter = { label: meterFor(raw.type).meter, color: meterColor(meterFor(raw.type).meter) };

  const groups = new Map(); // key string → { count, repId, abc }
  for (const s of raw.settings || []) {
    const g = groups.get(s.key);
    if (!g) groups.set(s.key, { count: 1, repId: s.id, abc: s.abc });
    else { g.count++; if (s.id < g.repId) { g.repId = s.id; g.abc = s.abc; } }
  }
  const ranked = [...groups.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].repId - b[1].repId)
    .slice(0, keys);
  const bars = ranked.length <= 1 ? barsMax : barsMin;

  const keyCards = ranked.map(([key, g]) => {
    const sig = keySignature(key) || { count: 0, label: '0' };
    return {
      key,
      label: prettyKey(key),
      abc: buildAbc({ key, type: raw.type, body: g.abc, bars }),
      signature: { count: sig.count, label: sig.label, color: sigColor(sig.count) },
    };
  });

  return { name, type: raw.type, aliases, meter, keys: keyCards };
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `node --test test/tune-model.test.js`
Expected: PASS (3 tests).

- [ ] **Step 7: Commit**

```bash
git add src/palette.js src/tune-model.js test/tune-model.test.js test/fixtures/
git commit -m "feat: palette + tune-model.buildCard"
```

---

### Task 8: `layout.paginate` (interleave + mirror)

**Files:**
- Create: `src/layout.js`, `test/layout.test.js`

**Interfaces:**
- Produces: `paginate(cards, { cols, rows, layout, flip }) → Array<{ side:'front'|'back'|'fold', cells:(card|null)[] }>`. Duplex emits front then back (mirrored) per chunk; foldover emits one page per chunk. Last page padded with `null` to fill the grid.

- [ ] **Step 1: Write the failing test** — `test/layout.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from '../src/layout.js';

const cards = (n) => Array.from({ length: n }, (_, i) => ({ name: `t${i + 1}` }));

test('duplex: front then mirrored back, padded, correct count', () => {
  const pages = paginate(cards(8), { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  assert.equal(pages.length, 2);
  assert.equal(pages[0].side, 'front');
  assert.deepEqual(pages[0].cells.map((c) => c.name), ['t1','t2','t3','t4','t5','t6','t7','t8']);
  // long-edge: each row reversed → row0 [t1,t2]→[t2,t1]
  assert.deepEqual(pages[1].cells.map((c) => c.name), ['t2','t1','t4','t3','t6','t5','t8','t7']);
});
test('duplex pads last page with nulls', () => {
  const pages = paginate(cards(3), { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  assert.equal(pages[0].cells.length, 8);
  assert.equal(pages[0].cells[3], null);
});
test('foldover: one page per chunk, no back', () => {
  const pages = paginate(cards(2), { cols: 2, rows: 4, layout: 'foldover', flip: 'long' });
  assert.equal(pages.length, 1);
  assert.equal(pages[0].side, 'fold');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/layout.test.js`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement** — `src/layout.js`

```js
function mirror(cells, cols, rows, flip) {
  const out = [];
  if (flip === 'short') {
    for (let r = rows - 1; r >= 0; r--) out.push(...cells.slice(r * cols, (r + 1) * cols));
  } else {
    for (let r = 0; r < rows; r++) out.push(...cells.slice(r * cols, (r + 1) * cols).reverse());
  }
  return out;
}

export function paginate(cards, { cols, rows, layout = 'duplex', flip = 'long' }) {
  const per = cols * rows;
  const pages = [];
  for (let i = 0; i < cards.length; i += per) {
    const chunk = cards.slice(i, i + per);
    while (chunk.length < per) chunk.push(null);
    if (layout === 'foldover') { pages.push({ side: 'fold', cells: chunk }); continue; }
    pages.push({ side: 'front', cells: chunk });
    pages.push({ side: 'back', cells: mirror(chunk, cols, rows, flip) });
  }
  return pages;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/layout.test.js`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/layout.js test/layout.test.js
git commit -m "feat: layout.paginate with duplex mirror + foldover"
```

---

### Task 9: `render.buildHtml`

**Files:**
- Create: `src/render.js`, `test/render.test.js`

**Interfaces:**
- Consumes: `paginate` (caller passes pages), card model, `palette`.
- Produces: `buildHtml(pages, { cols, rows, bw }) → string` — a full HTML document. Each back-cell key renders a `<div class="staff" data-abc="…">` (engraved later by pdf.js). Front cells carry the meter band (right) + key band (top, with dark tabs). `@page { size: Letter }`, grid, cut ticks.

- [ ] **Step 1: Write the failing test** — `test/render.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHtml } from '../src/render.js';
import { paginate } from '../src/layout.js';

const card = {
  name: "Cooley's", type: 'reel', aliases: ['The Tulla'],
  meter: { label: '4/4', color: '#2f6fed' },
  keys: [{ key: 'Edorian', label: 'E dor', abc: 'X:1\nK:E dorian\n|D2|', signature: { count: 2, label: '2♯', color: '#3b82f6' } }],
};

test('buildHtml emits a Letter document with bands, labels, and one staff per key', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4, bw: false });
  assert.match(html, /size:\s*Letter/i);
  assert.match(html, /#2f6fed/);          // meter color present
  assert.match(html, /data-abc=/);        // staff placeholder
  assert.match(html, /E dor/);            // key label
  assert.match(html, /4\/4/);             // meter label
});
test('bw mode replaces band colors with gray', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4, bw: true });
  assert.doesNotMatch(html, /#2f6fed/);
  assert.match(html, /data-abc=/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/render.test.js`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement** — `src/render.js`

```js
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BAND_GRAY = '#d7dbe0';

function frontCell(card, bw) {
  if (!card) return '<div class="cell empty"></div>';
  const kc = card.keys.length ? card.keys : [{ label: '—', signature: { label: '', color: BAND_GRAY } }];
  const ktop = kc.map((k) => {
    const bg = bw ? BAND_GRAY : (k.signature.color || BAND_GRAY);
    return `<div class="kseg" style="background:${bg}"><span class="tab">${esc(k.label)}${k.signature.label ? ' · ' + esc(k.signature.label) : ''}</span></div>`;
  }).join('');
  const mbg = bw ? BAND_GRAY : card.meter.color;
  const aliases = card.aliases.length ? `<div class="al">${esc(card.aliases.join(' · '))}</div>` : '';
  return `<div class="cell">
    <div class="ktop">${ktop}</div>
    <div class="mright" style="background:${mbg}"><span class="tab">${esc(card.meter.label)}</span></div>
    <div class="body"><div class="nm">${esc(card.name)}</div><div class="ty">${esc(card.type)}</div>${aliases}</div>
  </div>`;
}

function backCell(card) {
  if (!card) return '<div class="cell empty"></div>';
  const staves = card.keys.length
    ? card.keys.map((k) => `<div class="kl">${esc(k.label)}</div><div class="staff" data-abc="${esc(k.abc)}"></div>`).join('')
    : '<div class="kl">♪ —</div>';
  return `<div class="cell back">${staves}</div>`;
}

export function buildHtml(pages, { cols, rows, bw = false }) {
  const pageDivs = pages.map((pg) => {
    const render = pg.side === 'back' ? backCell : frontCell;
    const cells = pg.cells.map((c) => (pg.side === 'back' ? render(c) : render(c, bw))).join('');
    return `<section class="page" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)">${cells}</section>`;
  }).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @page { size: Letter; margin: 0.3in; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, Helvetica, Arial, sans-serif; }
    .page { display: grid; height: 10.4in; width: 7.9in; page-break-after: always; gap: 0; }
    .cell { position: relative; border: 1px dashed #bbb; overflow: hidden; }
    .ktop { display: flex; height: 22px; }
    .kseg { flex: 1; display: flex; align-items: center; justify-content: center; }
    .tab { background: #161616; color: #fff; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 3px; }
    .mright { position: absolute; top: 22px; right: 0; bottom: 0; width: 22px; display: flex; align-items: center; justify-content: center; }
    .mright .tab { writing-mode: vertical-rl; }
    .body { padding: 8px 28px 8px 8px; }
    .nm { font-size: 15px; font-weight: 800; line-height: 1.05; }
    .ty { font-size: 9px; text-transform: uppercase; letter-spacing: .1em; opacity: .55; }
    .al { font-size: 11px; opacity: .8; margin-top: 3px; }
    .back { padding: 8px; display: flex; flex-direction: column; gap: 6px; justify-content: center; }
    .kl { font-size: 9px; text-transform: uppercase; letter-spacing: .08em; opacity: .55; }
    .staff svg { width: 100%; height: auto; }
    .empty { border: none; }
  </style></head><body>${pageDivs}</body></html>`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/render.test.js`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/render.js test/render.test.js
git commit -m "feat: render.buildHtml (bands, tabs, staff placeholders)"
```

---

### Task 10: `pdf.toPdf` (system Chrome) — integration smoke

**Files:**
- Create: `src/pdf.js`, `test/pdf.test.js`

**Interfaces:**
- Consumes: an HTML string from `buildHtml`.
- Produces: `toPdf(html, outPath, { chromePath, abcjsPath }) → Promise<void>` — loads HTML in headless Chrome, injects abcjs, engraves every `[data-abc]`, writes a Letter PDF. `findChrome()` → default path or throws a helpful error.

- [ ] **Step 1: Write the failing test** — `test/pdf.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChrome, toPdf } from '../src/pdf.js';
import { buildHtml } from '../src/render.js';
import { paginate } from '../src/layout.js';

test('findChrome returns a path or throws clearly', () => {
  try { assert.ok(typeof findChrome() === 'string'); }
  catch (e) { assert.match(e.message, /chrome/i); }
});

test('toPdf writes a non-empty PDF (skips without Chrome)', { skip: !safeChrome() }, async () => {
  const card = { name: 'Test', type: 'reel', aliases: [],
    meter: { label: '4/4', color: '#2f6fed' },
    keys: [{ key: 'Dmajor', label: 'D maj', abc: 'X:1\nL:1/8\nM:4/4\nK:D major\n|DEFG ABcd|', signature: { count: 2, label: '2♯', color: '#3b82f6' } }] };
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4, bw: false });
  const dir = mkdtempSync(join(tmpdir(), 'tbf-pdf-'));
  const out = join(dir, 'out.pdf');
  await toPdf(html, out, {});
  const { statSync } = await import('node:fs');
  assert.ok(existsSync(out) && statSync(out).size > 1000);
  rmSync(dir, { recursive: true, force: true });
});

function safeChrome() { try { findChrome(); return true; } catch { return false; } }
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/pdf.test.js`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement** — `src/pdf.js`

```js
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer-core';

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export function findChrome(explicit) {
  const candidates = [explicit, process.env.CHROME_PATH, MAC_CHROME].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error('Chrome not found. Pass --chrome <path> or set CHROME_PATH (looked for: ' + candidates.join(', ') + ').');
}

function abcjsDistPath() {
  const require = createRequire(import.meta.url);
  return require.resolve('abcjs/dist/abcjs-basic-min.js');
}

export async function toPdf(html, outPath, { chromePath, abcjsPath } = {}) {
  const executablePath = findChrome(chromePath);
  const abcjs = abcjsPath || abcjsDistPath();
  const browser = await puppeteer.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.addScriptTag({ path: abcjs });
    await page.evaluate(() => {
      document.querySelectorAll('[data-abc]').forEach((el) => {
        // eslint-disable-next-line no-undef
        ABCJS.renderAbc(el, el.dataset.abc, { staffwidth: 180, scale: 0.7, paddingtop: 0, paddingbottom: 0, paddingleft: 0, paddingright: 0 });
      });
    });
    await page.pdf({ path: outPath, format: 'Letter', printBackground: true });
  } finally {
    await browser.close();
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/pdf.test.js`
Expected: PASS (the write test SKIPS if Chrome is missing; `findChrome` test always runs).

- [ ] **Step 5: Commit**

```bash
git add src/pdf.js test/pdf.test.js
git commit -m "feat: pdf.toPdf via system Chrome + abcjs"
```

---

### Task 11: `cli.parseArgs`

**Files:**
- Create: `src/cli.js`, `test/cli.test.js`

**Interfaces:**
- Produces: `parseArgs(argv) → { memberRef, cols, rows, barsMin, barsMax, keys, flip, layout, bw, out, chrome }`. `argv` is `process.argv.slice(2)`. Throws if no member ref.

- [ ] **Step 1: Write the failing test** — `test/cli.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../src/cli.js';

test('defaults', () => {
  const o = parseArgs(['skylos']);
  assert.equal(o.memberRef, 'skylos');
  assert.deepEqual([o.cols, o.rows], [2, 4]);
  assert.deepEqual([o.barsMin, o.barsMax], [2, 3]);
  assert.equal(o.keys, 2);
  assert.equal(o.flip, 'long');
  assert.equal(o.layout, 'duplex');
  assert.equal(o.bw, false);
  assert.equal(o.out, 'tunebook-flashcards.pdf');
});
test('overrides', () => {
  const o = parseArgs(['91008', '--grid', '3x4', '--flip', 'short', '--layout', 'foldover', '--bw', '--out', 'x.pdf', '--chrome', '/c']);
  assert.deepEqual([o.cols, o.rows], [3, 4]);
  assert.equal(o.flip, 'short');
  assert.equal(o.layout, 'foldover');
  assert.equal(o.bw, true);
  assert.equal(o.out, 'x.pdf');
  assert.equal(o.chrome, '/c');
});
test('throws without a member', () => {
  assert.throws(() => parseArgs([]), /member/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/cli.test.js`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement** — `src/cli.js`

```js
export function parseArgs(argv) {
  const o = { memberRef: null, cols: 2, rows: 4, barsMin: 2, barsMax: 3, keys: 2,
    flip: 'long', layout: 'duplex', bw: false, out: 'tunebook-flashcards.pdf', chrome: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--grid') { const [c, r] = next().split('x').map(Number); o.cols = c; o.rows = r; }
    else if (a === '--flip') o.flip = next();
    else if (a === '--layout') o.layout = next();
    else if (a === '--keys') o.keys = Number(next());
    else if (a === '--bars') { const [lo, hi] = next().split('-').map(Number); o.barsMin = lo; o.barsMax = hi ?? lo; }
    else if (a === '--bw') o.bw = true;
    else if (a === '--out') o.out = next();
    else if (a === '--chrome') o.chrome = next();
    else if (!a.startsWith('--') && o.memberRef === null) o.memberRef = a;
  }
  if (!o.memberRef) throw new Error('Usage: tunebook-flashcards <member-id-or-username> [--grid 2x4] [--flip long|short] [--layout duplex|foldover] [--keys 2] [--bars 2-3] [--bw] [--out file.pdf] [--chrome path]');
  return o;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/cli.test.js`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/cli.js test/cli.test.js
git commit -m "feat: cli.parseArgs"
```

---

### Task 12: `index.run` orchestration + `bin` + end-to-end smoke

**Files:**
- Create: `src/index.js`, `bin/tunebook-flashcards.js`, `test/index.test.js`

**Interfaces:**
- Consumes: `createSessionClient`, `buildCard`, `paginate`, `buildHtml`, `toPdf` (all injectable for tests).
- Produces: `run(options, deps?) → Promise<{ count, missing, out }>`. Default `deps` wires the real modules. `bin/` parses argv and calls `run`.

- [ ] **Step 1: Write the failing test** — `test/index.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/index.js';

test('run resolves → fetches → renders → writes, returning a summary', async () => {
  let pdfHtml = null, pdfOut = null;
  const fakeClient = {
    resolveMember: async () => 91008,
    fetchTunebook: async () => [{ id: 1, name: 'Cooley\'s', type: 'reel' }, { id: 2, name: 'Mystery', type: 'jig' }],
    fetchTune: async (id) => id === 1
      ? { name: "Cooley's", type: 'reel', aliases: ["Cooley's", 'The Tulla'], settings: [{ id: 1, key: 'Edorian', abc: '|:D2|EBBA B2 EB|B2 AB dBAG|' }] }
      : { name: 'Mystery', type: 'jig', aliases: [], settings: [] },
  };
  const deps = {
    createClient: () => fakeClient,
    toPdf: async (html, out) => { pdfHtml = html; pdfOut = out; },
  };
  const res = await run({ memberRef: 'skylos', cols: 2, rows: 4, barsMin: 2, barsMax: 3, keys: 2, flip: 'long', layout: 'duplex', bw: false, out: 'x.pdf' }, deps);
  assert.equal(res.count, 2);
  assert.equal(res.missing, 1);        // Mystery has no notation
  assert.equal(pdfOut, 'x.pdf');
  assert.match(pdfHtml, /Cooley/);     // rendered into the document
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/index.test.js`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement** — `src/index.js`

```js
import { createSessionClient } from './session-client.js';
import { buildCard } from './tune-model.js';
import { paginate } from './layout.js';
import { buildHtml } from './render.js';
import { toPdf as realToPdf } from './pdf.js';

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx], idx); }
  }));
  return out;
}

export async function run(options, deps = {}) {
  const createClient = deps.createClient || ((o) => createSessionClient(o));
  const toPdf = deps.toPdf || realToPdf;
  const client = createClient({ cacheDir: '.cache' });

  const id = await client.resolveMember(options.memberRef);
  const tunes = await client.fetchTunebook(id);
  console.log(`Member ${id}: ${tunes.length} tunes`);

  const cards = await mapLimit(tunes, 5, async (t, idx) => {
    const raw = await client.fetchTune(t.id);
    if ((idx + 1) % 25 === 0) console.log(`  …${idx + 1}/${tunes.length}`);
    return buildCard(raw, options);
  });

  const missing = cards.filter((c) => c.keys.length === 0).length;
  const pages = paginate(cards, options);
  const html = buildHtml(pages, options);
  await toPdf(html, options.out, { chromePath: options.chrome });

  console.log(`Wrote ${options.out} — ${cards.length} cards${missing ? `, ${missing} without notation` : ''}`);
  return { count: cards.length, missing, out: options.out };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/index.test.js`
Expected: PASS.

- [ ] **Step 5: Create `bin/tunebook-flashcards.js`**

```js
#!/usr/bin/env node
import { parseArgs } from '../src/cli.js';
import { run } from '../src/index.js';

try {
  await run(parseArgs(process.argv.slice(2)));
} catch (e) {
  console.error('Error: ' + e.message);
  process.exit(1);
}
```

- [ ] **Step 6: Make executable + full test run**

Run: `chmod +x bin/tunebook-flashcards.js && node --test`
Expected: ALL tests PASS (pdf write test may SKIP without Chrome).

- [ ] **Step 7: Real end-to-end check (manual, requires Chrome + network)**

Run: `node bin/tunebook-flashcards.js skylos --out /tmp/skylos.pdf`
Expected: logs `Member 91008: 213 tunes`, progress, `Wrote /tmp/skylos.pdf`; open the PDF and confirm fronts (key band top, meter band right, names/aliases) and backs (engraved bars per key) across ~27 front/back sheet pairs.

- [ ] **Step 8: Commit**

```bash
git add src/index.js bin/tunebook-flashcards.js test/index.test.js
git commit -m "feat: orchestration (index.run) + bin + e2e smoke"
```

---

### Task 13: README

**Files:**
- Create: `README.md`

**Interfaces:** none (docs).

- [ ] **Step 1: Write `README.md`**

```markdown
# tunebook-flashcards

Generate a printable double-sided flashcard PDF from a thesession.org tunebook.
Front: tune names + a meter band (right edge) and key-signature band (top edge,
modal cousins share a color). Back: first bars per key, engraved with abcjs.

## Requirements
- Node.js ≥ 20
- Google Chrome installed (used headless for PDF; no Chromium download)

## Usage
    npm install
    node bin/tunebook-flashcards.js <username-or-member-id> [options]

Examples:
    node bin/tunebook-flashcards.js skylos
    node bin/tunebook-flashcards.js 91008 --grid 2x3 --out cards.pdf
    node bin/tunebook-flashcards.js skylos --layout foldover     # no duplex
    node bin/tunebook-flashcards.js skylos --bw                  # gray bands

Options: `--grid RxC` (2x4), `--flip long|short` (long), `--layout duplex|foldover`,
`--keys N` (2), `--bars MIN-MAX` (2-3), `--bw`, `--out FILE`, `--chrome PATH`.

## Printing (duplex)
Print two-sided, flip on the **long edge**. The back grid is pre-mirrored so each
card's notation lands behind its names; cut along the gridlines.

## Notes
- Tune JSON is cached under `.cache/` (safe to delete).
- If outbound HTTPS fails with a certificate error (corporate TLS interception),
  set `NODE_EXTRA_CA_CERTS` to your proxy root CA.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: README with usage + printing instructions"
```

---

## Self-Review

**Spec coverage:** username/ID resolution (T5), tunebook pagination (T6), tune fetch + cache + UA + retry (T5–T6), alias dedupe / key dedupe+cap / representative / signature / meter (T7), first 2–3 bars + ABC header (T2,T4,T7), key-signature algorithm (T3), 2×4 duplex mirror + foldover (T8), front indicators bands+tabs+bw + back staves + placeholder for no-ABC (T9), Letter PDF via system Chrome + abcjs (T10), CLI flags incl. `--bw`/`--flip`/`--layout`/`--keys`/`--bars`/`--chrome` (T11), orchestration + concurrency + summary + Chrome-not-found error (T10,T12), README incl. NODE_EXTRA_CA_CERTS note (T13). All spec sections map to a task.

**Placeholders:** none — every code/test step contains real content. (The two `not implemented` stubs in T5 are intentionally replaced in T6 and are covered by T6 tests.)

**Type consistency:** `buildCard` output (`{name,type,aliases,meter:{label,color},keys:[{key,label,abc,signature:{count,label,color}}]}`) is consumed unchanged by `frontCell`/`backCell` (T9) and `run` (T12). `paginate(cards,{cols,rows,layout,flip})` (T8) is called with the options object from `parseArgs` (T11) by `run` (T12) — field names match (`cols,rows,layout,flip`). `toPdf(html,out,{chromePath})` (T10) matches the call in `run` (T12) and the injected fake in T12's test. `createSessionClient`/`createClient` injection matches between T5, T12.
