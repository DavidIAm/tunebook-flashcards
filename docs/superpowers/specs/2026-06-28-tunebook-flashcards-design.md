# tunebook-flashcards — Design

- **Date:** 2026-06-28
- **Status:** Approved (pending spec review)
- **Owner:** skylos / David Ihnen

## Purpose

A Node.js CLI that turns a [thesession.org](https://thesession.org) member's **tunebook** into a printable, double-sided **flashcard PDF** for practice:

- **Front of card:** the tune's name(s) — primary name, type, and aliases.
- **Back of card:** the first few bars of the tune in standard musical notation, one mini-staff **per distinct key** (capped at 2).

The cards print N-up on plain US Letter paper, double-sided, and are cut apart by hand.

## Resolved decisions

| Topic | Decision |
|---|---|
| Runtime | Node.js + **abcjs** (engraving) |
| Rendering | Headless **Chrome via `puppeteer-core`** using the **system Chrome** (no Chromium download) → print-to-PDF |
| Input | thesession **username** (preferred) or numeric **member ID** |
| Default target | `skylos` → member id **91008** |
| Form factor | N-up grid on US Letter, cut by hand, **double-sided (duplex)** |
| Default grid | **2×4** (8 cards/page), overridable via `--grid RxC` |
| Backs | **per-key, deduped, capped at 2** distinct keys; stacked mini-staves |
| Bars shown | **2 minimum, 3 when there's room** (single-key cards get 3) |
| Duplex flip | long-edge default; `--flip long|short` controls the back-grid mirror axis |
| Alt layout | `--layout foldover` — single-sided fold-over cards (no duplex) |
| Meter band | top edge, **categorical color per meter** + fraction/type label (sort by meter) |
| Key strip | right edge, **colored by key signature** so modal cousins match (D maj ↔ E dor) + key label |
| Print target | **color** primary; all indicators also carry text labels (B&W-legible); optional `--bw` adds hatch/shading |
| Project location | `~/IdeaProjects/tunebook-flashcards` |

## Verified facts (probed against the live API)

- Tunebook: `GET /members/{id}/tunebook?format=json` → `{ total, pages, tunes:[{id,name,type,url}] }`. **skylos = 213 tunes, 3 pages** (perpage 100).
- Username resolution: `GET /members/search?q=<name>&format=json` → `{ total, members:[{id,name,url,...}] }`. `skylos` → exact unique match id **91008**. (Members are **not** addressable by username path — `/members/skylos` is 404.)
- Tune detail: `GET /tunes/{id}?format=json` → `{ name, type, aliases:[...], settings:[{key, abc, ...}], ... }`. The `abc` field is the **tune body only** (no `X:/T:/M:/L:/K:` header); bars are `|`-delimited, lines `!`-delimited. Example: Cooley's has **32 settings** but ~2 distinct keys (E dorian, A dorian) and **12 aliases**.
- The API **403s on a default/unknown User-Agent** — requests must send a browser-like UA.
- TLS: host-side fetches were **not** Zscaler-intercepted in testing; if a cert error ever appears, honor `NODE_EXTRA_CA_CERTS` (the Zscaler bundle exists at `~/.docker/mcp/zscaler-apigw/zscaler-bundle.pem`).

## Architecture

One-way pipeline of small, single-purpose modules. The only browser-dependent step (`pdf.js`) is isolated; everything else is plain, unit-testable Node.

```
cli ─▶ session-client ─▶ tune-model ─▶ render (HTML) ─▶ pdf (Chrome) ─▶ tunebook-flashcards.pdf
              │                │
           .cache/          abc.js (pure helpers)
```

## Components

Each module has one purpose, a clear interface, and is testable in isolation.

- **`cli.js`** — parse argv → options object; no I/O beyond stdout/usage.
- **`session-client.js`** — all thesession HTTP:
  - `resolveMember(ref)` → id. Numeric ref passes through; otherwise `/members/search` and require an **exact** name match (0 → error+suggest id; >1 → list `id · name` candidates).
  - `fetchTunebook(id)` → `[{id,name,type}]`, paginating the `pages` field.
  - `fetchTune(id)` → raw tune JSON.
  - Cross-cutting: browser User-Agent, retry/backoff on 429/5xx, on-disk JSON cache under `.cache/` (keyed by endpoint), concurrency cap (~5) for tune fetches.
- **`abc.js`** — pure helpers, no I/O:
  - `meterFor(type)` → `{ meter, unitNote }` lookup (see table below).
  - `firstBars(abcBody, n)` → first `n` `|`-delimited bars (handles `|:`, `:|`, `::`, leading pickups, `!`/newline line breaks).
  - `buildAbc({key, type, body})` → a minimal ABC string with synthesized header.
  - `keySignature(key)` → `{ count, label }` (signed sharp/flat count from tonic + mode; `null` if unparseable).
- **`tune-model.js`** — raw tune JSON → **card model**:
  - aliases: dedupe, drop the one equal to the primary name, keep order.
  - settings: group by `key`, rank keys by setting-count desc, take top **2**; pick a representative setting per key (**the lowest setting id**, for deterministic output); extract first 2–3 bars; build per-key ABC via `abc.js`.
  - also derive `meter` (label + color) from type, and per key its `signature` (count/label/color) via `abc.keySignature`.
  - output: `{ name, type, aliases:[...], meter:{label,color}, keys:[{ key, abc, signature:{count,label,color} }] }`.
- **`render.js`** — card models + options → a single HTML document string:
  - 2×4 CSS grid, `@page { size: Letter }`, margins, faint cut ticks.
  - **front indicators:** meter band across the top edge (categorical color) + key-signature strip down the right edge (ordinal ramp), per *Front-of-card indicators*; `--bw` adds hatch/shade.
  - **duplex:** pages interleaved `front_i, back_i`; back grid **column-mirrored** (long) or **row-mirrored** (short).
  - **foldover:** single-sided; each cell split names(top)/notation(bottom) with a fold line.
  - embeds abcjs; each key's ABC engraved to SVG; sets a global flag when all renders complete (for `pdf.js` to await).
- **`pdf.js`** — launch `puppeteer-core` with the system Chrome (auto-detect macOS path; `--chrome <path>` override), load the HTML, await render-complete, `page.pdf({ format:'Letter', printBackground:true })`.
- **`index.js`** — orchestrates the pipeline; prints progress and a final summary (tunes processed, cards with no notation, output path).

### type → meter lookup (`abc.js`)

| type | M: | L: | notes |
|---|---|---|---|
| reel, hornpipe, barndance, strathspey | 4/4 | 1/8 | |
| jig | 6/8 | 1/8 | |
| slip jig | 9/8 | 1/8 | |
| slide | 12/8 | 1/8 | |
| polka | 2/4 | 1/8 | |
| waltz, mazurka | 3/4 | 1/8 | |
| three-two | 3/2 | 1/8 | |
| march | 4/4 | 1/8 | **approximate** — marches vary (2/4, 4/4, 6/8); default 4/4, revisit if it looks wrong |
| (unknown) | 4/4 | 1/8 | fallback |

If a setting's JSON exposes an explicit meter field, prefer it over the lookup.

## Data flow

1. `cli` → `{ memberRef, grid:'2x4', barsMin:2, barsMax:3, keys:2, flip:'long', layout:'duplex'|'foldover', bw:false, out, chrome? }`
2. `resolveMember('skylos')` → `91008`
3. `fetchTunebook(91008)` → 213 `{id,name,type}`
4. each tune → `fetchTune` (cached, concurrency ~5) → `tune-model` → card
5. `render(cards, opts)` → HTML → `pdf(html)` → `tunebook-flashcards.pdf`

## Card rules

- **Front:** a **meter band** across the top edge, a **key-signature strip** down the right edge, then name (large) · type (small caps) · aliases (deduped, `·`-joined).
- **Back:** up to 2 keys, each a labeled mini-staff (e.g. "E dorian") of the first 2 bars; single-key cards get 3 bars.

## Front-of-card indicators

Two edge indicators make the printed deck sortable by hand. They use deliberately different visual logic so they don't read as one code, and both carry text labels so they stay legible in black & white (color is primary).

**Meter band (top edge)** — full-width colored band keyed to the tune's **meter** (the `M:` from the type lookup), labeled with the fraction + type (e.g. `6/8 · JIG`). Categorical hues; same-meter tunes (all 4/4 reels/hornpipes/barndances/marches) share a band, so you can group by meter at a glance.

| meter | color |
|---|---|
| 4/4 | blue `#2f6fed` |
| 6/8 | green `#1f9d57` |
| 9/8 | teal `#14a3a3` |
| 12/8 | violet `#7b53d6` |
| 2/4 | orange `#e8821a` |
| 3/4 | rose `#d23f6f` |
| 3/2 | brown `#8a6d3b` |

**Key-signature strip (right edge)** — one segment per distinct key shown on the back (so up to 2, mirroring the notation), colored by **key signature** (count of sharps/flats) on an ordinal warm→gray→cool ramp, labeled with the exact key + accidental count (e.g. `E dor · 2♯`). Because modal cousins share a key signature (D major, E dorian, A mixolydian, B minor … all 2♯), matching right-edge colors mark tunes that swap cleanly between modes; different colors mark genuine key changes. This is the **by-key-signature** scheme (chosen over coloring by exact key).

Key signature is computed from thesession's `key` string (e.g. `Edorian`, `Dmajor`, `Amixolydian`): parse tonic (+ accidental) and mode, then `signature = majorSharpCount(tonic) + modeOffset`, where `modeOffset` is a circle-of-fifths accidental offset — ionian 0, lydian +1, mixolydian −1, dorian −2, aeolian/minor −3, phrygian −4, locrian −5. (Check: E dorian → majorSharpCount(E)=4, +(−2) = 2♯ ✓; D major → 2♯ ✓ — same band.)

| sig | color | example keys |
|---|---|---|
| 1♭ | amber `#d97706` | F maj, D min, G dor |
| 0 | gray `#6b7280` | C maj, A min, D dor |
| 1♯ | teal `#14b8a6` | G maj, E min, A dor, D mix |
| 2♯ | blue `#3b82f6` | D maj, B min, E dor, A mix |
| 3♯ | indigo `#6366f1` | A maj, F♯ min, B dor, E mix |
| 4♯ | violet `#8b5cf6` | E maj, C♯ min, F♯ dor |

(Ramp extends ±1 as needed; trad rarely exceeds ~3♯ / 1♭.)

**`--bw` mode** — adds a per-category hatch/shade to both indicators for grayscale printing; otherwise identical.

## Layout / PDF

- 2×4 Letter grid (overridable `--grid RxC`), faint cut ticks at cell borders.
- **Duplex (default):** interleaved pages; back grid mirrored per `--flip`. The generator handles ordering + mirror; **the user selects "Two-Sided / long-edge" in the print dialog** (CSS cannot force duplex; an optional PDF `/ViewerPreferences /Duplex` hint may be embedded). Page count = `ceil(n / cardsPerPage) * 2`.
- **`--layout foldover`:** single-sided, names top / notation bottom per cell, fold line; ~half the finished-card density; no duplex, no mirror.

## Error handling & edge cases

- Member: 0 matches → error + suggest passing numeric id; >1 → list `id · name` candidates and exit.
- Empty tunebook → friendly message, no PDF written.
- Tune with no settings / no ABC → front prints; back shows a "♪ —" placeholder; recorded in the run summary.
- Tune with >2 distinct keys → cap at 2 (optional "+N more" footer); the key strip mirrors the same capped keys.
- Unparseable/exotic key string → key segment shows the label with a neutral gray band and no accidental count; recorded in the run summary.
- Unrenderable ABC → placeholder + warning; never aborts the whole run.
- API: browser UA always; backoff on 429/5xx; cache makes reruns cheap and polite.
- TLS/Zscaler: honor `NODE_EXTRA_CA_CERTS` if a cert error surfaces (bundle path documented in README).
- Chrome not found → clear error with `--chrome <path>` override.

## Testing (node:test built-in; fixtures captured from the real API)

- **`abc.js`:** meter map; `firstBars` across reel/jig/slip-jig, pickups, repeats, multi-line bodies.
- **`tune-model.js`:** key dedup + cap (Cooley's 32-setting fixture), alias cleanup, no-ABC fixture; meter+signature attached to the model.
- **`abc.keySignature`:** D maj / E dor / A mix / B min → 2♯; G maj / A dor / E min → 1♯; C maj / A min / D dor → 0; F maj / D min → 1♭; gibberish → null.
- **`session-client.js`:** mocked HTTP — resolve (none/one/many), tunebook pagination, cache hit/miss.
- **`render.js`:** assert page count = `ceil(n/8)*2` (duplex) and that back-page column order is the mirror of the front.
- **integration smoke:** a 3-tune fixed subset → non-empty PDF with the expected page count (skipped when no Chrome available).

## Project layout

```
tunebook-flashcards/
  package.json            # deps: abcjs, puppeteer-core
  src/{cli,session-client,abc,tune-model,render,pdf,index}.js
  test/*.test.js
  test/fixtures/*.json     # captured API responses
  .cache/                  # tune JSON cache (gitignored)
  README.md
```

## Out of scope (YAGNI)

- Audio playback, MIDI, transposition, full-tune (beyond first bars) rendering.
- Non-tunebook sources (sets, bookmarks, arbitrary tune lists) — could be a later flag.
- Print-shop card stock / Avery templates, bleed marks — plain-paper cut workflow only.
- Interactive/GUI; this is a one-shot CLI.
