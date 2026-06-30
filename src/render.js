import { METER_SLOTS, KEYSIG_SLOTS } from './palette.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BAND_GRAY = '#d7dbe0';

// Position a tab at its category's slot along the edge (0%..). Unknown values
// land in the middle slot rather than throwing off the alignment.
function slotPct(arr, val) {
  const i = arr.indexOf(val);
  const idx = i < 0 ? (arr.length - 1) / 2 : i;
  return ((idx / arr.length) * 100).toFixed(1);
}

function frontCell(card, bw) {
  if (!card) return '<div class="cell empty"></div>';
  const keys = card.keys.length ? card.keys : [{ label: '—', signature: { count: null, color: BAND_GRAY } }];
  // Top band: full width, colored by the primary key's signature (grouping).
  // Dark tabs are positioned at each key's sharp-count slot (alignment) — the
  // slot encodes the signature, the label names the exact key.
  // Distinct signatures on this card, low→high (matches the flats-left→sharps-right
  // slot direction). The band paints one color zone per signature so a card whose
  // keys span two signatures shows both cousin-families; single-signature cards
  // (the majority) stay solid.
  const seen = new Map();
  for (const k of keys) if (!seen.has(k.signature.count)) seen.set(k.signature.count, k.signature.color || BAND_GRAY);
  const sigs = [...seen].map(([count, color]) => ({ count, color })).sort((a, b) => (a.count ?? 99) - (b.count ?? 99));
  // Tabs are centered on their slot (CSS translateX(-50%)), so keyCenter() is a
  // tab's visual center. The color boundary before a signature sits at keyCut() —
  // the midpoint between that signature's slot center and the center of the slot
  // just below it — so a cut lands halfway between two tabs, and empty in-between
  // slots fold into the lower color (keys at 1♯ & 3♯ cut at the 2♯/3♯ midpoint).
  const N = KEYSIG_SLOTS.length;
  const keyIdx = (count) => { const i = KEYSIG_SLOTS.indexOf(count); return i < 0 ? (N - 1) / 2 : i; };
  const keyCenter = (count) => ((keyIdx(count) + 0.5) / N) * 100;
  const keyCut = (count) => (keyIdx(count) / N) * 100;
  let bandColor;
  if (bw) bandColor = BAND_GRAY;
  else if (sigs.length <= 1) bandColor = sigs[0]?.color || BAND_GRAY;
  else {
    const stops = sigs.map((s, k) => {
      const start = k === 0 ? 0 : keyCut(s.count);
      const end = k === sigs.length - 1 ? 100 : keyCut(sigs[k + 1].count);
      return `${s.color} ${start.toFixed(1)}% ${end.toFixed(1)}%`;
    }).join(', ');
    bandColor = `linear-gradient(90deg, ${stops})`;
  }
  const ktabs = keys.map((k) =>
    `<span class="ktab" style="left:${keyCenter(k.signature.count).toFixed(1)}%">${esc(k.label)}</span>`).join('');
  // Right band: full height, colored by meter; tab at the meter's vertical slot.
  const mbg = bw ? BAND_GRAY : card.meter.color;
  const mtab = `<span class="mtab" style="top:${slotPct(METER_SLOTS, card.meter.label)}%">${esc(card.meter.label)}</span>`;
  const aliases = card.aliases.length ? `<div class="al">${esc(card.aliases.join(' · '))}</div>` : '';
  // QR (links to the tune's thesession.org page) is pre-rendered SVG on the card
  // when the optional `qrcode` package is available; absent otherwise.
  const qr = card.qr ? `<div class="qr">${card.qr}</div>` : '';
  return `<div class="cell">
    <div class="ktop" style="background:${bandColor}">${ktabs}</div>
    <div class="mright" style="background:${mbg}">${mtab}</div>
    <div class="body"><div class="nm">${esc(card.name)}</div><div class="ty">${esc(card.type)}</div>${aliases}</div>${qr}
  </div>`;
}

function backCell(card) {
  if (!card) return '<div class="cell empty"></div>';
  const staves = card.keys.length
    ? card.keys.map((k) => `<div class="kl">${esc(k.label)}</div><div class="staff" data-abc="${esc(k.abc)}"></div>`).join('')
    : '<div class="kl">♪ —</div>';
  // Title in the upper-left so the notation side is self-identifying.
  return `<div class="cell back"><div class="bnm">${esc(card.name)}</div>${staves}</div>`;
}

// Registration marks at every cell corner (grid-line intersections), plus a TOP
// orientation tag. The column grid is symmetric about the fold line, so front
// and back marks coincide after a long-edge flip — drift shows as doubled marks
// when held to the light. The TOP tag lets a hand-fed page go back in the right
// way up. Both sit at the page's printable top edge.
function registrationOverlay(cols, rows) {
  let m = '';
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
    // Anchor marks on the outer edges fully inside the page (the page clips
    // overflow), so the top/bottom/left/right ticks aren't sliced off; interior
    // marks stay centered on the grid crossing.
    const tx = i === 0 ? '0' : i === cols ? '-100%' : '-50%';
    const ty = j === 0 ? '0' : j === rows ? '-100%' : '-50%';
    m += `<i class="tk" style="left:${(i / cols * 100).toFixed(2)}%;top:${(j / rows * 100).toFixed(2)}%;transform:translate(${tx},${ty})"></i>`;
  }
  m += '<span class="toptag">▲ TOP</span>';
  return `<div class="ticks">${m}</div>`;
}

export function buildHtml(pages, { cols, rows, bw = false, ticks = false, margin = 0.5, reinsert = false, outlines = true }) {
  const pageW = (8.5 - 2 * margin).toFixed(2);
  const pageH = (11 - 2 * margin).toFixed(2);
  const overlay = ticks ? registrationOverlay(cols, rows) : '';
  const pageDivs = pages.map((pg) => {
    const cells = pg.cells.map((c) => (pg.side === 'back' ? backCell(c) : frontCell(c, bw))).join('');
    // For manual re-insertion, pre-rotate back pages 180° so feeding the sheet
    // back in upside-down (which the user found edge-aligns) lands the notation
    // upright on the proper fronts.
    const rot = reinsert && pg.side === 'back' ? ' rot' : '';
    // Overlay after the cells so the edge ticks/TOP tag paint over the colored
    // bands instead of being hidden beneath them.
    return `<section class="page${rot}" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)">${cells}${overlay}</section>`;
  }).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @page { size: Letter; margin: ${margin}in; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, Helvetica, Arial, sans-serif; }
    .page { display: grid; height: ${pageH}in; width: ${pageW}in; page-break-after: always; gap: 0; overflow: hidden; position: relative; }
    .page.rot { transform: rotate(180deg); }
    .ticks { position: absolute; inset: 0; pointer-events: none; }
    .tk { position: absolute; width: 10px; height: 10px;
      background: linear-gradient(#333,#333) center/1.5px 10px no-repeat,
                  linear-gradient(#333,#333) center/10px 1.5px no-repeat;
      filter: drop-shadow(0 0 0.6px #fff) drop-shadow(0 0 0.6px #fff); }
    .toptag { position: absolute; top: 1px; left: 50%; transform: translateX(-50%);
      font-size: 8px; font-weight: 800; letter-spacing: .12em; color: #444;
      background: rgba(255,255,255,.82); padding: 0 4px; border-radius: 2px; }
    .cell { position: relative; border: ${outlines ? '1px dashed #bbb' : 'none'}; overflow: hidden; min-height: 0; }
    .ktop { position: relative; height: 26px; }
    .ktab { position: absolute; top: 3px; height: 20px; display: flex; align-items: center; background: #161616; color: #fff; font-size: 14px; font-weight: 900; padding: 0 5px; border-radius: 2px; white-space: nowrap; transform: translateX(-50%); }
    .mright { position: absolute; top: 26px; right: 0; bottom: 0; width: 26px; }
    .mtab { position: absolute; right: 3px; background: #161616; color: #fff; font-size: 14px; font-weight: 900; padding: 5px 1px; border-radius: 2px; writing-mode: vertical-rl; white-space: nowrap; }
    .body { padding: 10px 34px 8px 8px; }
    .nm { font-size: 15px; font-weight: 800; line-height: 1.05; }
    .ty { font-size: 9px; text-transform: uppercase; letter-spacing: .1em; opacity: .55; }
    .al { font-size: 11px; opacity: .8; margin-top: 3px; }
    .back { padding: 8px; display: flex; flex-direction: column; gap: 6px; justify-content: flex-start; overflow: hidden; }
    .bnm { font-size: 13px; font-weight: 800; line-height: 1.1; margin-bottom: 2px; }
    .kl { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; opacity: .6; }
    .qr { position: absolute; right: 32px; bottom: 6px; width: 46px; height: 46px; background: #fff; padding: 2px; border-radius: 2px; }
    .qr svg { display: block; width: 100%; height: 100%; }
    .staff { overflow: hidden; min-height: 0; }
    /* Cap staff height so a card fits its cell and never overflows onto the next
       page. Single-staff cards get a generous cap; two-staff cards shrink so both
       fit the row. */
    .staff svg { width: 100%; height: auto; max-height: 1.5in; }
    .back:has(.staff ~ .staff) .staff svg { max-height: 0.85in; }
    .empty { border: none; }
  </style></head><body>${pageDivs}</body></html>`;
}
