import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qrSvg } from '../src/qr.js';

// `qrcode` is an optional dependency. This passes whether or not it's installed:
// null when absent (graceful skip), an <svg> string when present.
test('qrSvg returns null or an svg string, never throws', async () => {
  const r = await qrSvg('https://thesession.org/tunes/1');
  assert.ok(r === null || /^<svg/.test(r), `unexpected qr result: ${r}`);
});
test('qrSvg returns null for an empty url', async () => {
  assert.equal(await qrSvg(''), null);
});
