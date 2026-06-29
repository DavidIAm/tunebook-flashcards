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

  return { resolveMember, fetchTunebook, fetchTune };
}
