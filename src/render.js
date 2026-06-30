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
  // Top band: one color zone per distinct signature (low→high), so a card whose
  // keys span two signatures shows both cousin-families; dark tabs centered on
  // each key's sharp-count slot, color cuts at the slot midpoints between them.
  const seen = new Map();
  for (const k of keys) if (!seen.has(k.signature.count)) seen.set(k.signature.count, k.signature.color || BAND_GRAY);
  const sigs = [...seen].map(([count, color]) => ({ count, color })).sort((a, b) => (a.count ?? 99) - (b.count ?? 99));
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
  const mbg = bw ? BAND_GRAY : card.meter.color;
  const mtab = `<span class="mtab" style="top:${slotPct(METER_SLOTS, card.meter.label)}%">${esc(card.meter.label)}</span>`;
  const aliases = card.aliases.length ? `<div class="al">${esc(card.aliases.join(' · '))}</div>` : '';
  // QR links to the tune's thesession.org page; pre-rendered SVG when available.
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
  return `<div class="cell back"><div class="bnm">${esc(card.name)}</div>${staves}</div>`;
}

// Fixed card block centered on Letter; surrounding margins hold the crop marks.
function geometry(cols, rows, cardW, cardH) {
  const blockW = cols * cardW;
  const blockH = rows * cardH;
  return { blockW, blockH, mx: (8.5 - blockW) / 2, my: (11 - blockH) / 2 };
}

// Trim marks in the margins (never over the cards): a tick in the top and bottom
// margins at each vertical cut line, and in the left/right margins at each
// horizontal cut line.
function cropMarks(g, cols, rows, cardW, cardH) {
  const GAP = 0.06, LEN = 0.18; // inches
  const v = (x, top) => `<i class="cm cmv" style="left:${x.toFixed(3)}in;top:${top.toFixed(3)}in;height:${LEN}in"></i>`;
  const h = (y, left) => `<i class="cm cmh" style="left:${left.toFixed(3)}in;top:${y.toFixed(3)}in;width:${LEN}in"></i>`;
  let m = '';
  for (let i = 0; i <= cols; i++) {
    const x = g.mx + i * cardW;
    m += v(x, g.my - GAP - LEN) + v(x, g.my + g.blockH + GAP);
  }
  for (let j = 0; j <= rows; j++) {
    const y = g.my + j * cardH;
    m += h(y, g.mx - GAP - LEN) + h(y, g.mx + g.blockW + GAP);
  }
  return `<div class="crop">${m}</div>`;
}

// Back-page transform: optional manual-reinsertion 180° rotation plus the
// alignment offset (inches). Translate is applied in the page frame (outermost)
// so the same offset value converges whether or not the page is rotated.
function backTransform(reinsert, ox, oy) {
  const parts = [];
  if (ox || oy) parts.push(`translate(${ox}in, ${oy}in)`);
  if (reinsert) parts.push('rotate(180deg)');
  return parts.join(' ');
}

const SHEET_CSS = `
    @page { size: Letter; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, Helvetica, Arial, sans-serif; }
    .sheet { position: relative; width: 8.5in; height: 11in; overflow: hidden; page-break-after: always; }
    .grid { position: absolute; display: grid; gap: 0; }
    .crop { position: absolute; inset: 0; pointer-events: none; }
    .cm { position: absolute; background: #333; }
    .cmv { width: 0.012in; transform: translateX(-50%); }
    .cmh { height: 0.012in; transform: translateY(-50%); }`;

const CARD_CSS = `
    .cell { position: relative; border: %OUTLINE%; overflow: hidden; min-height: 0; }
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
    .staff svg { width: 100%; height: auto; max-height: 1.5in; }
    .back:has(.staff ~ .staff) .staff svg { max-height: 0.85in; }
    .empty { border: none; }`;

export function buildHtml(pages, opts) {
  const { cols, rows, cardW = 3.5, cardH = 2.5, bw = false, ticks = false,
    reinsert = false, outlines = true, offsetX = 0, offsetY = 0 } = opts;
  const g = geometry(cols, rows, cardW, cardH);
  const gridStyle = `left:${g.mx}in;top:${g.my}in;width:${g.blockW}in;height:${g.blockH}in;`
    + `grid-template-columns:repeat(${cols},${cardW}in);grid-template-rows:repeat(${rows},${cardH}in)`;
  const marks = ticks ? cropMarks(g, cols, rows, cardW, cardH) : '';
  const pageDivs = pages.map((pg) => {
    const cells = pg.cells.map((c) => (pg.side === 'back' ? backCell(c) : frontCell(c, bw))).join('');
    const tf = pg.side === 'back' ? backTransform(reinsert, offsetX, offsetY) : '';
    return `<section class="sheet"${tf ? ` style="transform:${tf}"` : ''}>`
      + `<div class="grid" style="${gridStyle}">${cells}</div>${marks}</section>`;
  }).join('');
  const css = SHEET_CSS + CARD_CSS.replace('%OUTLINE%', outlines ? '1px dashed #bbb' : 'none');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${pageDivs}</body></html>`;
}

// One corner target: concentric mm squares + crosshair + 1mm ticks, centered on
// the trim corner. Red on the front sheet, blue on the back, so holding the
// duplex print to a light shows the back's offset against the front's mm scale.
function targetSvg(color) {
  const l = [];
  l.push('<line x1="-7" y1="0" x2="7" y2="0"/>', '<line x1="0" y1="-7" x2="0" y2="7"/>');
  for (let r = 1; r <= 5; r++) l.push(`<rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}"/>`);
  for (let t = 1; t <= 6; t++) {
    l.push(`<line x1="${t}" y1="-0.6" x2="${t}" y2="0.6"/>`, `<line x1="${-t}" y1="-0.6" x2="${-t}" y2="0.6"/>`);
    l.push(`<line x1="-0.6" y1="${t}" x2="0.6" y2="${t}"/>`, `<line x1="-0.6" y1="${-t}" x2="0.6" y2="${-t}"/>`);
  }
  l.push('<text x="5.2" y="-1.2" font-size="2.2" stroke="none" fill="' + color + '">5</text>');
  return `<svg width="18mm" height="18mm" viewBox="-9 -9 18 18" fill="none" stroke="${color}" stroke-width="0.12">${l.join('')}</svg>`;
}

function cornerTargets(g, color) {
  const pts = [[g.mx, g.my], [g.mx + g.blockW, g.my], [g.mx, g.my + g.blockH], [g.mx + g.blockW, g.my + g.blockH]];
  return pts.map(([x, y]) => `<div class="tgt" style="left:${x}in;top:${y}in">${targetSvg(color)}</div>`).join('');
}

export function buildCalibrationHtml(opts) {
  const { cols, rows, cardW = 3.5, cardH = 2.5, reinsert = false, offsetX = 0, offsetY = 0 } = opts;
  const g = geometry(cols, rows, cardW, cardH);
  const note = `CALIBRATION — front <b style="color:#d00">red</b> / back <b style="color:#00d">blue</b>.<br>`
    + `Print duplex, hold to a light, read how far each blue corner sits from the red center (mm).<br>`
    + `Then set <b>--offset-x</b> / <b>--offset-y</b> (e.g. 2mm, 0.1in) to compensate and re-run until they coincide.<br>`
    + `Current offset: ${offsetX.toFixed(3)}in × ${offsetY.toFixed(3)}in${reinsert ? ' · reinsert' : ''}`;
  const tf = backTransform(reinsert, offsetX, offsetY);
  const front = `<section class="sheet">${cornerTargets(g, '#d00')}<div class="callbl">${note}</div></section>`;
  const back = `<section class="sheet"${tf ? ` style="transform:${tf}"` : ''}>${cornerTargets(g, '#00d')}</section>`;
  const css = SHEET_CSS + `
    .tgt { position: absolute; transform: translate(-50%, -50%); }
    .callbl { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 5in; text-align: center; font-size: 11px; line-height: 1.5; color: #333; }`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${front}${back}</body></html>`;
}
