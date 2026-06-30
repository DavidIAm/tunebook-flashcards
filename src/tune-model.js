import { meterFor, keySignature, prettyKey, buildAbc } from './abc.js';
import { meterColor, sigColor } from './palette.js';

export function buildCard(raw, { keys = 2, barsMin = 2, barsMax = 3 } = {}) {
  const name = raw.name;
  const aliases = [...new Set(raw.aliases || [])].filter((a) => a !== name);
  const meterLabel = meterFor(raw.type).meter;
  const meter = { label: meterLabel, color: meterColor(meterLabel) };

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

  return { id: raw.id, name, type: raw.type, aliases, meter, keys: keyCards };
}
