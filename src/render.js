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
    const cells = pg.cells.map((c) => (pg.side === 'back' ? backCell(c) : frontCell(c, bw))).join('');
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
    .back { padding: 8px; display: flex; flex-direction: column; gap: 6px; justify-content: center; overflow: visible; }
    .kl { font-size: 9px; text-transform: uppercase; letter-spacing: .08em; opacity: .55; }
    .staff { overflow: visible; }
    .staff svg { width: 100%; height: auto; overflow: visible; }
    .empty { border: none; }
  </style></head><body>${pageDivs}</body></html>`;
}
