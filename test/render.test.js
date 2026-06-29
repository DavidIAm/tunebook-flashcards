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
  assert.match(html, /#2f6fed/);
  assert.match(html, /data-abc=/);
  assert.match(html, /E dor/);
  assert.match(html, /4\/4/);
});
test('tabs are positioned by category slot, not centered', () => {
  const mk = (sigCount, meterLabel) => ({ name: 'X', type: 'reel', aliases: [],
    meter: { label: meterLabel, color: '#000' },
    keys: [{ key: 'k', label: 'K', abc: 'X:1', signature: { count: sigCount, label: '', color: '#000' } }] });
  const html = (c) => buildHtml(paginate([c], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' }), { cols: 2, rows: 4 });
  const h1 = html(mk(1, '4/4'));
  const h2 = html(mk(2, '9/8'));
  const kleft = (h) => h.match(/ktab" style="left:([\d.]+)%/)[1];
  const mtop = (h) => h.match(/mtab" style="top:([\d.]+)%/)[1];
  assert.notEqual(kleft(h1), kleft(h2)); // 1♯ vs 2♯ → different horizontal slot
  assert.notEqual(mtop(h1), mtop(h2));   // 4/4 vs 9/8 → different vertical slot
});
test('bw mode replaces band colors with gray', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4, bw: true });
  assert.doesNotMatch(html, /#2f6fed/);
  assert.match(html, /data-abc=/);
});
