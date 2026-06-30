import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHtml, buildCalibrationHtml } from '../src/render.js';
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
test('back cards carry the tune title for reference', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4 });
  assert.match(html, /class="bnm">Cooley's/);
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
test('multi-signature band cuts halfway between centered tabs', () => {
  const two = (c1, col1, c2, col2) => ({ name: 'X', type: 'reel', aliases: [],
    meter: { label: '4/4', color: '#000' },
    keys: [{ key: 'a', label: 'A', abc: 'X:1', signature: { count: c1, label: '', color: col1 } },
      { key: 'b', label: 'B', abc: 'X:1', signature: { count: c2, label: '', color: col2 } }] });
  const html = (c) => buildHtml(paginate([c], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' }), { cols: 2, rows: 4 });
  // slots are [-3..4] (8 wide). adjacent 1♯ & 2♯ → cut halfway between tab centers = 62.5%
  assert.match(html(two(1, '#aaa', 2, '#bbb')), /linear-gradient\(90deg, #aaa 0\.0% 62\.5%, #bbb 62\.5% 100\.0%\)/);
  // 1♯ & 3♯ → cut at the 2♯/3♯ center-midpoint = 75.0%, lower color fills the empty 2♯ slot
  assert.match(html(two(1, '#aaa', 3, '#ccc')), /linear-gradient\(90deg, #aaa 0\.0% 75\.0%, #ccc 75\.0% 100\.0%\)/);
  // two keys sharing a signature → solid band, no band gradient (90deg)
  assert.doesNotMatch(html(two(2, '#aaa', 2, '#aaa')), /linear-gradient\(90deg/);
});
test('--ticks adds crop marks in the margins (none over the cards)', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const withTicks = buildHtml(pages, { cols: 2, rows: 4, ticks: true });
  const without = buildHtml(pages, { cols: 2, rows: 4 });
  assert.doesNotMatch(without, /class="cm /);
  // (cols+1)*2 vertical + (rows+1)*2 horizontal = 6 + 10 = 16 ticks per page
  const perPage = (2 + 1) * 2 + (4 + 1) * 2;
  assert.equal((withTicks.match(/class="cm /g) || []).length, pages.length * perPage);
});
test('a card carrying a qr svg renders it on the front', () => {
  const c = { ...card, qr: '<svg id="qr-test"></svg>' };
  const html = buildHtml(paginate([c], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' }), { cols: 2, rows: 4 });
  assert.match(html, /class="qr"><svg id="qr-test">/);
});
test('--reinsert rotates only the back page 180°', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' }); // [front, back]
  const on = buildHtml(pages, { cols: 2, rows: 4, reinsert: true });
  assert.doesNotMatch(buildHtml(pages, { cols: 2, rows: 4 }), /rotate\(180deg\)/);
  assert.equal((on.match(/rotate\(180deg\)/g) || []).length, 1); // back only, not the front
});
test('offset translates the back page by the given inches', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4, offsetX: 0.05, offsetY: -0.02 });
  assert.match(html, /transform:translate\(0\.05in, -0\.02in\)/);
});
test('fixed card size centers the block (3.5x2.5 → 0.75/0.5 margins)', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4 });
  assert.match(html, /left:0\.75in;top:0\.5in;width:7in;height:10in/);
  assert.match(html, /grid-template-columns:repeat\(2,3\.5in\)/);
});
test('outlines: dashed cell borders on by default, gone with outlines:false', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  assert.match(buildHtml(pages, { cols: 2, rows: 4 }), /dashed/);
  assert.doesNotMatch(buildHtml(pages, { cols: 2, rows: 4, outlines: false }), /dashed/);
});
test('calibration page: red front + blue back, 4 corner targets each, offset applied to back', () => {
  const html = buildCalibrationHtml({ cols: 2, rows: 4, reinsert: true, offsetX: 0.04, offsetY: 0.01 });
  assert.match(html, /#d00/); // red (front)
  assert.match(html, /#00d/); // blue (back)
  assert.equal((html.match(/class="tgt"/g) || []).length, 8); // 4 corners × 2 sides
  assert.match(html, /transform:translate\(0\.04in, 0\.01in\) rotate\(180deg\)/); // back transform
});
test('bw mode replaces band colors with gray', () => {
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4, bw: true });
  assert.doesNotMatch(html, /#2f6fed/);
  assert.match(html, /data-abc=/);
});
