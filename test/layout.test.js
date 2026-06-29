import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from '../src/layout.js';

const cards = (n) => Array.from({ length: n }, (_, i) => ({ name: `t${i + 1}` }));

test('duplex: front then mirrored back, padded, correct count', () => {
  const pages = paginate(cards(8), { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  assert.equal(pages.length, 2);
  assert.equal(pages[0].side, 'front');
  assert.deepEqual(pages[0].cells.map((c) => c.name), ['t1','t2','t3','t4','t5','t6','t7','t8']);
  assert.deepEqual(pages[1].cells.map((c) => c.name), ['t2','t1','t4','t3','t6','t5','t8','t7']);
});
test('duplex pads last page with nulls', () => {
  const pages = paginate(cards(3), { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  assert.equal(pages[0].cells.length, 8);
  assert.equal(pages[0].cells[3], null);
});
test('foldover: one page per chunk, no back', () => {
  const pages = paginate(cards(2), { cols: 2, rows: 4, layout: 'foldover', flip: 'long' });
  assert.equal(pages.length, 1);
  assert.equal(pages[0].side, 'fold');
});
