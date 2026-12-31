import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Flight, flightBytes, parseRows } from '../src/flight.js';

// Next.js splits the stream across several push() calls, often mid-row.
function pageWith(stream: string): string {
  const cut = Math.floor(stream.length / 2);
  return [stream.slice(0, cut), stream.slice(cut)]
    .map((chunk) => `<script>self.__next_f.push(${JSON.stringify([1, chunk])})</script>`)
    .join('\n');
}

const text = 'Full Wrap® — Café Crème';
const stream =
  `1:T${Buffer.byteLength(text).toString(16)},${text}` +
  '2:{"name":"Full Wrap","description":"$1","priceCents":"$undefined","code":"$$ABC","lazy":"$L9"}\n' +
  '3:I["123",["static/chunk.js"],"Store"]\n' +
  '4:["$","div",null,{"children":"$2:name","items":[{"key":"WTFAXD001"},{"key":"TB009"}]}]\n';

test('text rows are measured in UTF-8 bytes, so multibyte text does not shift later rows', () => {
  assert.ok(Buffer.byteLength(text) > text.length);
  const rows = parseRows(flightBytes(pageWith(stream)));

  assert.equal(rows.get('1')?.body, text);
  assert.equal(rows.get('2')?.tag, '');
  assert.equal(rows.get('3')?.tag, 'I');
  assert.equal(rows.size, 4);
});

test('references are inlined, $undefined becomes null, $$ is unescaped, other $ forms stay', () => {
  const flight = new Flight(pageWith(stream));

  assert.deepEqual(flight.value('2'), {
    name: 'Full Wrap',
    description: text,
    priceCents: null,
    code: '$ABC',
    lazy: '$L9',
  });
});

test('path references walk into the referenced row', () => {
  const element = new Flight(pageWith(stream)).value('4') as unknown[];
  assert.equal((element[3] as { children: string }).children, 'Full Wrap');
});

test('find and findAll locate objects by key anywhere in the model rows', () => {
  const flight = new Flight(pageWith(stream));

  assert.equal(flight.find('description')?.name, 'Full Wrap');
  assert.deepEqual(flight.findAll('key').map((item) => item.key), ['WTFAXD001', 'TB009']);
  assert.equal(flight.find('name', (item) => item.name === 'Nope'), undefined);
});

test('ignores HTML without flight chunks', () => {
  assert.equal(new Flight('<html><body>nothing</body></html>').rows.size, 0);
});
