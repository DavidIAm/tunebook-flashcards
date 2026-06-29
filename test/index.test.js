import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/index.js';

test('run resolves → fetches → renders → writes, returning a summary', async () => {
  let pdfHtml = null, pdfOut = null;
  const fakeClient = {
    resolveMember: async () => 91008,
    fetchTunebook: async () => [
      { id: 1, name: "Cooley's", type: 'reel' },
      { id: 2, name: 'Mystery', type: 'jig' },
    ],
    fetchTune: async (id) => id === 1
      ? { name: "Cooley's", type: 'reel', aliases: ["Cooley's", 'The Tulla'], settings: [{ id: 1, key: 'Edorian', abc: '|:D2|EBBA B2 EB|B2 AB dBAG|' }] }
      : { name: 'Mystery', type: 'jig', aliases: [], settings: [] },
  };
  const deps = {
    createClient: () => fakeClient,
    toPdf: async (html, out) => { pdfHtml = html; pdfOut = out; },
  };
  const res = await run(
    { memberRef: 'skylos', cols: 2, rows: 4, barsMin: 2, barsMax: 3, keys: 2, flip: 'long', layout: 'duplex', bw: false, out: 'x.pdf' },
    deps,
  );
  assert.equal(res.count, 2);
  assert.equal(res.missing, 1);
  assert.equal(pdfOut, 'x.pdf');
  assert.match(pdfHtml, /Cooley/);
});
