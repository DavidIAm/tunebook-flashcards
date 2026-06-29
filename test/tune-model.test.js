import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCard } from '../src/tune-model.js';

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url)));
const opts = { keys: 2, barsMin: 2, barsMax: 3 };

test('buildCard: dedupes aliases, caps keys, ranks by frequency', () => {
  const c = buildCard(fx('cooleys'), opts);
  assert.equal(c.name, "Cooley's");
  assert.deepEqual(c.aliases, ["Joe Cooley's", 'The Tulla']); // name removed
  assert.deepEqual(c.meter, { label: '4/4', color: '#2f6fed' });
  assert.equal(c.keys.length, 2);
  assert.equal(c.keys[0].label, 'E dor');          // Edorian has 2 settings → first
  assert.equal(c.keys[0].signature.count, 2);
  assert.equal(c.keys[1].label, 'A dor');
});
test('buildCard: single key uses barsMax', () => {
  const c = buildCard(fx('single-key'), opts);
  assert.equal(c.keys.length, 1);
  assert.equal((c.keys[0].abc.match(/\|/g) || []).length, 4); // 3 bars → 4 pipes
});
test('buildCard: no settings → empty keys', () => {
  assert.deepEqual(buildCard(fx('no-abc'), opts).keys, []);
});
