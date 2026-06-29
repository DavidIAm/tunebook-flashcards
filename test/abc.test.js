import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meterFor, firstBars, keySignature, prettyKey, buildAbc } from '../src/abc.js';

test('meterFor maps known types', () => {
  assert.equal(meterFor('reel').meter, '4/4');
  assert.equal(meterFor('hornpipe').meter, '4/4');
  assert.equal(meterFor('jig').meter, '6/8');
  assert.equal(meterFor('slip jig').meter, '9/8');
  assert.equal(meterFor('slide').meter, '12/8');
  assert.equal(meterFor('polka').meter, '2/4');
  assert.equal(meterFor('waltz').meter, '3/4');
});
test('meterFor is case/space tolerant and defaults to 4/4', () => {
  assert.equal(meterFor('  Slip Jig ').meter, '9/8');
  assert.equal(meterFor('mazurka').meter, '3/4');
  assert.equal(meterFor('whatever').meter, '4/4');
  assert.equal(meterFor('jig').unitNote, '1/8');
});

test('firstBars takes n full bars after an optional pickup, stripping repeats/line marks', () => {
  const body = '|:D2|EBBA B2 EB|B2 AB dBAG|FDAD BDAD|! FDAD dAFD:|';
  // "D2" is a pickup (kept as a lead-in, not counted), then n full bars:
  assert.equal(firstBars(body, 2), '|D2|EBBA B2 EB|B2 AB dBAG|');
  assert.equal(firstBars(body, 3), '|D2|EBBA B2 EB|B2 AB dBAG|FDAD BDAD|');
});
test('firstBars with no pickup takes the first n bars', () => {
  assert.equal(firstBars('AFD AFA|B2A AFD|d2e fed|', 2), '|AFD AFA|B2A AFD|');
});
test('firstBars handles empty/garbage', () => {
  assert.equal(firstBars('', 2), '');
  assert.equal(firstBars('|:|::|', 2), '');
});

test('keySignature: modal cousins share a signature', () => {
  for (const k of ['Edorian', 'Dmajor', 'Amixolydian', 'Bminor']) {
    assert.deepEqual(keySignature(k), { count: 2, label: '2♯' }, k);
  }
  for (const k of ['Gmajor', 'Ador', 'Eminor']) {
    assert.equal(keySignature(k).count, 1, k);
  }
  assert.equal(keySignature('Cmajor').count, 0);
  assert.equal(keySignature('Amin').count, 0);
  assert.equal(keySignature('Ddorian').count, 0);
  assert.deepEqual(keySignature('Fmajor'), { count: -1, label: '1♭' });
});
test('keySignature: null on garbage', () => {
  assert.equal(keySignature('zzz'), null);
  assert.equal(keySignature(''), null);
});
test('prettyKey shortens mode', () => {
  assert.equal(prettyKey('Edorian'), 'E dor');
  assert.equal(prettyKey('Dmajor'), 'D maj');
});

test('buildAbc synthesizes a header + first bars', () => {
  const out = buildAbc({ key: 'Edorian', type: 'reel', body: '|:D2|EBBA B2 EB|B2 AB dBAG|', bars: 2 });
  assert.match(out, /^X:1/m);
  assert.match(out, /^L:1\/8/m);
  assert.match(out, /^M:4\/4/m);
  assert.match(out, /^K:E dorian/m);
  assert.match(out, /\|D2\|EBBA B2 EB\|/);
});
