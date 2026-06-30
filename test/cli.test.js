import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, parseLen } from '../src/cli.js';

test('defaults', () => {
  const o = parseArgs(['skylos']);
  assert.equal(o.memberRef, 'skylos');
  assert.deepEqual([o.cols, o.rows], [2, 4]);
  assert.deepEqual([o.barsMin, o.barsMax], [2, 3]);
  assert.equal(o.keys, 2);
  assert.equal(o.flip, 'long');
  assert.equal(o.layout, 'duplex');
  assert.equal(o.bw, false);
  assert.equal(o.out, 'tunebook-flashcards.pdf');
});
test('overrides', () => {
  const o = parseArgs(['91008', '--grid', '3x4', '--flip', 'short', '--layout', 'foldover', '--bw', '--out', 'x.pdf', '--chrome', '/c']);
  assert.deepEqual([o.cols, o.rows], [3, 4]);
  assert.equal(o.flip, 'short');
  assert.equal(o.layout, 'foldover');
  assert.equal(o.bw, true);
  assert.equal(o.out, 'x.pdf');
  assert.equal(o.chrome, '/c');
});
test('--limit parses to a number', () => {
  assert.equal(parseArgs(['skylos']).limit, undefined);
  assert.equal(parseArgs(['skylos', '--limit', '8']).limit, 8);
});
test('--ticks is an opt-in flag', () => {
  assert.equal(parseArgs(['skylos']).ticks, false);
  assert.equal(parseArgs(['skylos', '--ticks']).ticks, true);
});
test('--card defaults to 3.5x2.5 and parses', () => {
  assert.deepEqual([parseArgs(['skylos']).cardW, parseArgs(['skylos']).cardH], [3.5, 2.5]);
  const o = parseArgs(['skylos', '--card', '3x2']);
  assert.deepEqual([o.cardW, o.cardH], [3, 2]);
});
test('parseLen: bare = mm, suffixes convert to inches', () => {
  assert.ok(Math.abs(parseLen('25.4') - 1) < 1e-9);   // 25.4mm = 1in
  assert.ok(Math.abs(parseLen('1in') - 1) < 1e-9);
  assert.ok(Math.abs(parseLen('72pt') - 1) < 1e-9);
  assert.equal(parseLen('-2mm') < 0, true);
});
test('--offset-x/-y parse to inches; --calibrate is opt-in', () => {
  const o = parseArgs(['skylos', '--offset-x', '2mm', '--offset-y', '-1mm']);
  assert.ok(Math.abs(o.offsetX - 2 / 25.4) < 1e-9);
  assert.ok(Math.abs(o.offsetY + 1 / 25.4) < 1e-9);
  assert.equal(parseArgs(['skylos']).calibrate, false);
  assert.equal(parseArgs(['--calibrate']).calibrate, true); // no member needed
});
test('--reinsert is an opt-in flag', () => {
  assert.equal(parseArgs(['skylos']).reinsert, false);
  assert.equal(parseArgs(['skylos', '--reinsert']).reinsert, true);
});
test('outlines default on, --no-outlines turns them off', () => {
  assert.equal(parseArgs(['skylos']).outlines, true);
  assert.equal(parseArgs(['skylos', '--no-outlines']).outlines, false);
});
test('throws without a member', () => {
  assert.throws(() => parseArgs([]), /member/i);
});
