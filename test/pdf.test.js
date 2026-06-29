import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, rmSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChrome, toPdf } from '../src/pdf.js';
import { buildHtml } from '../src/render.js';
import { paginate } from '../src/layout.js';

function depsReady() {
  try { findChrome(); } catch { return false; }
  return existsSync(new URL('../node_modules/puppeteer-core/package.json', import.meta.url));
}

test('findChrome returns a path or throws clearly', () => {
  try { assert.ok(typeof findChrome() === 'string'); }
  catch (e) { assert.match(e.message, /chrome/i); }
});

test('toPdf writes a non-empty PDF (skips without Chrome + puppeteer-core)', { skip: !depsReady() }, async () => {
  const card = { name: 'Test', type: 'reel', aliases: [],
    meter: { label: '4/4', color: '#2f6fed' },
    keys: [{ key: 'Dmajor', label: 'D maj', abc: 'X:1\nL:1/8\nM:4/4\nK:D major\n|DEFG ABcd|', signature: { count: 2, label: '2♯', color: '#3b82f6' } }] };
  const pages = paginate([card], { cols: 2, rows: 4, layout: 'duplex', flip: 'long' });
  const html = buildHtml(pages, { cols: 2, rows: 4, bw: false });
  const dir = mkdtempSync(join(tmpdir(), 'tbf-pdf-'));
  const out = join(dir, 'out.pdf');
  await toPdf(html, out, {});
  assert.ok(existsSync(out) && statSync(out).size > 1000);
  rmSync(dir, { recursive: true, force: true });
});
