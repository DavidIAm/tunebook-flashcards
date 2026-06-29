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
