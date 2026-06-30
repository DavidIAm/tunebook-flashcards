import { createSessionClient } from './session-client.js';
import { buildCard } from './tune-model.js';
import { paginate } from './layout.js';
import { buildHtml, buildCalibrationHtml } from './render.js';
import { toPdf as realToPdf } from './pdf.js';
import { qrSvg } from './qr.js';
import { writeFileSync } from 'node:fs';

const SESSION = 'https://thesession.org';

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

  if (options.calibrate) {
    const html = buildCalibrationHtml(options);
    if (options.html) writeFileSync(options.html, html);
    await toPdf(html, options.out, { chromePath: options.chrome });
    console.log(`Wrote calibration page ${options.out} (offset ${options.offsetX.toFixed(3)}in × ${options.offsetY.toFixed(3)}in)`);
    return { calibration: true, out: options.out };
  }

  const client = createClient({ cacheDir: '.cache' });
  const id = await client.resolveMember(options.memberRef);
  let tunes = await client.fetchTunebook(id);
  if (options.limit) tunes = tunes.slice(0, options.limit);
  console.log(`Member ${id}: ${tunes.length} tunes${options.limit ? ` (limited to ${options.limit})` : ''}`);

  const cards = await mapLimit(tunes, 5, async (t, idx) => {
    const raw = await client.fetchTune(t.id);
    if ((idx + 1) % 25 === 0) console.log(`  …${idx + 1}/${tunes.length}`);
    const card = buildCard(raw, options);
    card.qr = card.id ? await qrSvg(`${SESSION}/tunes/${card.id}`) : null;
    return card;
  });

  const missing = cards.filter((c) => c.keys.length === 0).length;
  const pages = paginate(cards, options);
  const html = buildHtml(pages, options);
  if (options.html) { writeFileSync(options.html, html); console.log(`Wrote HTML ${options.html} (${pages.length} pages)`); }
  await toPdf(html, options.out, { chromePath: options.chrome });

  console.log(`Wrote ${options.out} — ${cards.length} cards${missing ? `, ${missing} without notation` : ''}`);
  return { count: cards.length, missing, out: options.out };
}
