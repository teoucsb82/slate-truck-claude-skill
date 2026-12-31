import { test } from 'node:test';
import assert from 'node:assert/strict';

import { catalog, check, colorDistance, colors, find, search } from '../src/catalog.js';
import { checklist, renderPage, resolve } from '../src/page.js';
import { drawTruck } from '../src/preview.js';
import { save } from '../src/save.js';

const LA = { title: 'La <Trokita>', summary: 's', ids: ['EA003_GL_DARK_YELLOW', 'W012', 'WADWSD059-087', 'ACCTB015', 'ACCEU024'] };

test("pack totals match Slate's, apart from the decal Slate leaves out of Purple Reign", () => {
  const off = catalog.packs.filter((p) => p.ids.reduce((sum, id) => sum + (find(id)!.option.price ?? 0), 0) !== p.total);
  assert.deepEqual(off.map((p) => p.slug), ['purple-reign']);
});

test("Slate's own starter packs pass the rules check", () => {
  const failing = catalog.packs.map((p) => [p.slug, check(p.ids).problems] as const).filter(([, problems]) => problems.length);
  assert.deepEqual(failing, []);
});

test('rule problems are caught', () => {
  const problems = (...ids: string[]) => check(ids).problems.join('\n');
  assert.match(problems('ACCMEU002', 'TB009-SUV'), /can't be combined/);
  assert.match(problems('W012', '20_ALL_TERRAIN'), /can't be combined/);
  assert.match(problems('EA012'), /needs Rear Bumper Upgrade/);
  assert.match(problems('EA003_GL_RED', 'EA003_GL_BLUE'), /pick only one/);
  assert.match(problems('EA003_GL_RED', 'EA003_GL_WHITE_ROOF'), /can't be combined/);
  assert.match(problems('NOPE'), /not in the catalog/);
});

test('everyday words find parts Slate names differently', () => {
  const names = (query: string) => search({ query }).products.map((p) => p.name).join();
  assert.match(names('camper shell'), /Air-Topper/);
  assert.match(names('lifted'), /Lift Kit/);
  assert.match(names('surfboard'), /Watersports/);
});

test('near ranks by closeness and rejects bad input', () => {
  const ranked = colors({ near: '#1f6f4a', limit: 5 }).colors;
  assert.equal(ranked[0].color, 'Topanga Green');
  assert.ok(ranked.every((c, i) => !i || c.distance! >= ranked[i - 1].distance!));
  assert.equal(colorDistance('#123456', '#123456'), 0);
  assert.throws(() => colors({ near: 'green' }), /not a color/);
});

test('a build gets its body, total and unpriced parts', () => {
  const r = resolve(LA);
  assert.equal(r.steps[0].id, 'TB009');
  assert.equal(r.total, 2_495_000 + 49_999 + 7_999 + 12_499 + 24_999);
  assert.deepEqual(r.unpriced, ['Lowering Kit']);
  assert.match(checklist(LA), /Not in the total.*Lowering Kit/);
});

test('the page escapes text and the drawing admits what it leaves out', () => {
  assert.ok(!renderPage([LA]).includes('<Trokita>'));
  assert.ok(drawTruck(['TB009', 'ACCEA009-SQU'], 'x').missing.includes('Squircle Grille Plate'));
  assert.ok(drawTruck(LA.ids, 'x').svg.includes(find('EA003_GL_DARK_YELLOW')!.option.hex!));
});

test('nothing is written when a build breaks a rule', () => {
  assert.throws(() => save([{ title: 't', summary: 's', ids: ['EA012'] }]), /Nothing written/);
});
