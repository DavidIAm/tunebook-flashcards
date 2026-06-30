import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../src/cli.js';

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
test('--margin defaults to 0.5in and parses a number', () => {
  assert.equal(parseArgs(['skylos']).margin, 0.5);
  assert.equal(parseArgs(['skylos', '--margin', '0.35']).margin, 0.35);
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
