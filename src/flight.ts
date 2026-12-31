// Parses the React Server Components "flight" payload that the Next.js App
// Router inlines into server-rendered HTML as
// <script>self.__next_f.push([1,"…"])</script> chunks.
//
// Joined together, the chunks form a stream of rows `<hex id>:<row>`:
//   T<hex length>,<text>  a text row. The length counts UTF-8 BYTES, so the
//                         stream is walked as bytes, never as JS characters.
//   <Tag><data>\n         a tagged row (I module, H hint, E error, …), skipped.
//   <json>\n              a model row: props, arrays, objects.
// Model values point at other rows with "$<hex id>" strings, optionally with a
// ":key:key" path. resolve() inlines those so callers see plain JSON.

const PUSH = /self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g;

// Row tags followed by `<hex length>,` and a fixed number of bytes: text and
// the typed-array tags React Flight can emit.
const LENGTH_PREFIXED_TAGS = new Set(['T', 'A', 'O', 'o', 'U', 'S', 's', 'L', 'l', 'G', 'g', 'M', 'm', 'V']);

const COLON = 0x3a;
const COMMA = 0x2c;
const NEWLINE = 0x0a;

export interface FlightRow {
  id: string;
  /** '' for a model (JSON) row, otherwise the row tag, e.g. 'T' or 'I'. */
  tag: string;
  body: string;
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const isHexDigit = (byte: number) =>
  (byte >= 0x30 && byte <= 0x39) || (byte >= 0x41 && byte <= 0x46) || (byte >= 0x61 && byte <= 0x66);

const isTag = (byte: number) => (byte >= 0x41 && byte <= 0x5a) || byte === 0x23; // A-Z or '#'

/** Joins every flight chunk in the HTML into one byte stream. */
export function flightBytes(html: string): Buffer {
  const parts: Buffer[] = [];
  for (const match of html.matchAll(PUSH)) {
    const [kind, data] = JSON.parse(match[1]) as [number, unknown];
    if (typeof data !== 'string') continue;
    if (kind === 1) parts.push(Buffer.from(data, 'utf8'));
    else if (kind === 3) parts.push(Buffer.from(data, 'base64'));
  }
  return Buffer.concat(parts);
}

export function parseRows(bytes: Buffer): Map<string, FlightRow> {
  const rows = new Map<string, FlightRow>();
  let cursor = 0;

  while (cursor < bytes.length) {
    const colon = bytes.indexOf(COLON, cursor);
    if (colon === -1) break;
    const id = bytes.toString('latin1', cursor, colon).trim();
    const start = colon + 1;
    const first = bytes[start];

    if (LENGTH_PREFIXED_TAGS.has(String.fromCharCode(first))) {
      let end = start + 1;
      while (end < bytes.length && isHexDigit(bytes[end])) end++;
      if (end > start + 1 && bytes[end] === COMMA) {
        const length = parseInt(bytes.toString('latin1', start + 1, end), 16);
        const bodyStart = end + 1;
        rows.set(id, { id, tag: String.fromCharCode(first), body: bytes.toString('utf8', bodyStart, bodyStart + length) });
        cursor = bodyStart + length;
        continue;
      }
    }

    const newline = bytes.indexOf(NEWLINE, start);
    const stop = newline === -1 ? bytes.length : newline;
    const tagged = isTag(first);
    rows.set(id, {
      id,
      tag: tagged ? String.fromCharCode(first) : '',
      body: bytes.toString('utf8', tagged ? start + 1 : start, stop),
    });
    cursor = stop + 1;
  }

  return rows;
}

export class Flight {
  readonly rows: Map<string, FlightRow>;
  private readonly values = new Map<string, Json | undefined>();

  constructor(html: string) {
    this.rows = parseRows(flightBytes(html));
  }

  /** A row's value with every reference inlined; undefined for tagged rows. */
  value(id: string): Json | undefined {
    if (this.values.has(id)) return this.values.get(id);
    const row = this.rows.get(id);
    if (!row) return undefined;

    if (row.tag === 'T') {
      this.values.set(id, row.body);
      return row.body;
    }
    if (row.tag !== '') return undefined;

    this.values.set(id, null); // guards against a reference cycle
    const resolved = this.resolve(JSON.parse(row.body) as Json);
    this.values.set(id, resolved);
    return resolved;
  }

  resolve(value: Json): Json {
    if (typeof value === 'string') return this.resolveString(value);
    if (Array.isArray(value)) return value.map((item) => this.resolve(item));
    if (value && typeof value === 'object') {
      const out: { [key: string]: Json } = {};
      for (const [key, item] of Object.entries(value)) out[key] = this.resolve(item);
      return out;
    }
    return value;
  }

  /**
   * Every object in the model rows that has `key`, resolved, filtered by
   * `accept`. Only rows whose raw text mentions the key are parsed.
   */
  findAll(key: string, accept: (object: { [key: string]: Json }) => boolean = () => true): { [key: string]: Json }[] {
    const found: { [key: string]: Json }[] = [];
    const needle = JSON.stringify(key);
    for (const row of this.rows.values()) {
      if (row.tag !== '' || !row.body.includes(needle)) continue;
      for (const hit of objectsWithKey(JSON.parse(row.body) as Json, key)) {
        const resolved = this.resolve(hit) as { [key: string]: Json };
        if (accept(resolved)) found.push(resolved);
      }
    }
    return found;
  }

  find(key: string, accept?: (object: { [key: string]: Json }) => boolean): { [key: string]: Json } | undefined {
    return this.findAll(key, accept)[0];
  }

  private resolveString(value: string): Json {
    if (!value.startsWith('$')) return value;
    if (value === '$undefined') return null;
    if (value.startsWith('$$')) return value.slice(1);

    const reference = /^\$([0-9a-f]+)((?::[^:]+)*)$/.exec(value);
    if (!reference || !this.rows.has(reference[1])) return value; // $L lazy, $S symbol, $D date, …

    let target = this.value(reference[1]);
    for (const segment of reference[2].split(':').slice(1)) {
      target = target && typeof target === 'object' ? (target as { [key: string]: Json })[segment] : undefined;
    }
    return target ?? null;
  }
}

export type { Json };

function* objectsWithKey(value: Json, key: string): Generator<{ [key: string]: Json }> {
  if (Array.isArray(value)) {
    for (const item of value) yield* objectsWithKey(item, key);
  } else if (value && typeof value === 'object') {
    if (Object.hasOwn(value, key)) yield value;
    for (const item of Object.values(value)) yield* objectsWithKey(item, key);
  }
}
