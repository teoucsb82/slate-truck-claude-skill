// Offline: turns the newest raw/<date>/store.html into the skill's catalog.json.
// Keeps facts only: no images, no descriptions. If a check fails, nothing is written.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { Flight, type Json } from '../src/flight.js';
import type { Catalog, CategoryRule, Option, Product } from '../src/types.js';

type Obj = { [key: string]: Json };
const OUT = 'skills/slate-truck/data/catalog.json';

const isObj = (v: Json | undefined): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const objs = (v: Json | undefined): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const text = (v: Json | undefined) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v: Json | undefined) => (typeof v === 'number' ? v : null);
const texts = (v: Json | undefined): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const unique = <T>(items: T[]) => [...new Set(items)];

const date = process.env.SNAPSHOT_DATE ?? readdirSync('raw').filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().at(-1);
if (!date) throw new Error('Nothing in raw/. Run `npm run collect` first.');

const page = new Flight(readFileSync(`raw/${date}/store.html`, 'utf8'));
const catalog = page.find('accessories', (o) => Array.isArray(o.accessories) && 'initialSelection' in o);
const props = page.find('catalogEntries', (o) => Array.isArray(o.catalogEntries) && Array.isArray(o.categories));
const config = page.find('accessoryCategoryConfig', (o) => isObj(o.accessoryCategoryConfig))?.accessoryCategoryConfig;
if (!catalog || !props || !isObj(config)) throw new Error('Slate changed the page format; the catalog was not found.');

// Slate lists some option ids twice: a retired record and its live replacement. Keep the live one.
const liveness = (r: Obj) => (r.enabled !== false ? 2 : 0) + (r.availableForSale !== false ? 2 : 0) + (num(r.priceCents) !== null ? 1 : 0);
const best = new Map<string, Obj>();
for (const r of objs(catalog.accessories)) {
  const id = text(r.id);
  const seen = id ? best.get(id) : undefined;
  if (id && (!seen || liveness(r) > liveness(seen))) best.set(id, r);
}
const records = [...best.values()];

const CHROMATIC: Record<string, number> = { red: 0, orange: 25, yellow: 50, green: 120, cyan: 185, blue: 215, purple: 275, pink: 335 };

/** True when a renderer color can't be what the film looks like, e.g. an "orange" that is pure white. */
function contradicts(rgb: number[], family: string | null): boolean {
  const expected = CHROMATIC[family?.toLowerCase() ?? ''];
  if (expected === undefined) return false;
  const [max, min] = [Math.max(...rgb), Math.min(...rgb)];
  if (max - min < 12) return true;
  const [r, g, b] = rgb;
  const hue = 60 * (max === r ? ((g - b) / (max - min) + 6) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4);
  const gap = Math.abs(hue - expected);
  return Math.min(gap, 360 - gap) > 75;
}

/**
 * Paint color: Slate's swatch if there is one, else the diffuse color its 3D renderer uses.
 * Metallic and color-shift films often put their real color elsewhere, so those are dropped.
 */
function hexOf(r: Obj): string | null {
  const family = text(r.colorFamily);
  const swatch = text(r.variantColorHex)?.toLowerCase();
  const render = /__D\((\d+):(\d+):(\d+)\)/.exec(texts(r.prcodes).join(' '))?.slice(1, 4).map(Number);
  const rgb = swatch ? [1, 3, 5].map((i) => parseInt(swatch.slice(i, i + 2), 16)) : render;
  if (!rgb || contradicts(rgb, family)) return null;
  return `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

const COVERAGE: [RegExp, string][] = [[/_full$/, 'Full wrap'], [/partial/, 'Partial wrap'], [/decal/, 'Decals only']];

function toOption(r: Obj): Option {
  const label = text(r.variantLabel);
  const category = text(r.category) ?? '';
  const [color, finish] = (label ?? '').split(' / ');
  const hex = hexOf(r);
  const painted = !!(hex || text(r.colorFamily));
  return {
    id: String(r.id),
    sku: text(r.sku),
    label: label ?? (category.startsWith('signature_design') ? COVERAGE.find(([p]) => p.test(category))?.[1] ?? 'Decals only' : null),
    category: text(r.category),
    color: painted ? text(color) : null,
    finish: (text(r.wrapFinish) ?? text(r.decalFinish) ?? text(finish))?.toLowerCase() ?? null,
    tier: text(r.wrapGroup) ?? text(r.decalGroup),
    family: text(r.colorFamily),
    hex,
    price: num(r.priceCents),
    for_sale: r.availableForSale !== false && r.enabled !== false,
    requires: texts(r.requires),
    requires_any_of: (Array.isArray(r.requiresAnyOf) ? r.requiresAnyOf : []).map((set) => (Array.isArray(set) ? texts(set) : texts([set]))),
    conflicts: texts(r.incompatibleWith),
  };
}

// Editor tabs: category id -> path and link.
const places = new Map<string, { where: string; url: string }>();
function walk(nodes: Obj[], trail: Obj[]): void {
  for (const node of nodes) {
    const path = [...trail, node];
    if (path[1] && typeof node.id === 'string') {
      places.set(node.id, {
        where: path.map((n) => n.name).join(' › '),
        url: `https://www.slate.auto/en/store?catalog=accessories&categoryId=${path[0].key}&subcategoryId=${path[1].key}`,
      });
    }
    walk(objs(node.children), path);
  }
}
walk(objs(props.categories), []);

const cards = new Map<string, Obj[]>();
for (const card of objs(props.catalogEntries)) {
  const key = isObj(card.item) ? text(card.item.key) : null;
  if (key) cards.set(key, [...(cards.get(key) ?? []), card]);
}

const byKey = new Map<string, Obj[]>();
for (const r of records) {
  const key = text(r.key) ?? String(r.id);
  byKey.set(key, [...(byKey.get(key) ?? []), r]);
}

const products: Product[] = [...byKey].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, group]) => {
  const mine = cards.get(key) ?? [];
  const head = isObj(mine[0]?.item) ? mine[0].item : group[0];
  const spots = unique(mine.flatMap((c) => texts(c.categoryIds))).map((id) => places.get(id)).filter((p) => !!p);
  return {
    key,
    name: text(head.name) ?? key,
    category: text(head.category) ?? text(group[0].category),
    body_style: text(head.bodyStyle),
    maker: text(head.makerBrand),
    difficulty: num(head.difficulty),
    visible: mine.length > 0,
    where: unique(spots.map((p) => p.where)),
    url: spots[0]?.url ?? null,
    options: group.map(toOption).sort((a, b) => (a.id < b.id ? -1 : 1)),
  };
});

const packs = new Map<string, Catalog['packs'][number]>();
for (const group of objs(isObj(props.starterPackSection) ? props.starterPackSection.groups : undefined)) {
  for (const p of objs(group.packs)) {
    const slug = String(p.slug);
    const pack = packs.get(slug) ?? { slug, name: text(p.name) ?? slug, groups: [], total: num(p.totalPriceCents), ids: texts(p.accessoryIds) };
    pack.groups.push(text(group.label) ?? '');
    packs.set(slug, pack);
  }
}

const ids = new Set(records.map((r) => String(r.id)));
const categories: Record<string, CategoryRule> = Object.fromEntries(
  Object.entries(config).filter(([, rule]) => isObj(rule)).map(([name, rule]) => {
    const r = rule as Obj;
    const not = texts(r.incompatibleWith);
    return [name, { ...(r.mode ? { mode: r.mode as 'single' | 'multi' } : {}), ...(not.length ? { incompatibleWith: not } : {}) }];
  }),
);

const withPath = products.filter((p) => p.where.length).length;
const wrapColors = byKey.get('WTFAXD001')?.length ?? 0;
const checks: [string, boolean, string][] = [
  ['1000+ options', records.length >= 1000, `${records.length}`],
  ['3 body styles', records.filter((r) => r.category === 'body_type').length === 3, ''],
  ['100+ full wrap colors', wrapColors >= 100, `${wrapColors}`],
  ['150+ products have an editor path', withPath >= 150, `${withPath} of ${products.length}`],
  ['starter pack parts all exist', packs.size > 0 && [...packs.values()].every((p) => p.ids.every((id) => ids.has(id))), `${packs.size} packs`],
];
for (const [name, ok, detail] of checks) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`);
if (checks.some(([, ok]) => !ok)) {
  console.error('Checks failed; catalog.json left unchanged.');
  process.exit(1);
}

// One option per line, so git diffs show exactly which color or price changed.
const line = (v: unknown) => JSON.stringify(v);
const body = products
  .map(({ options, ...facts }) => `${line(facts).slice(0, -1)},"options":[\n${options.map(line).join(',\n')}\n]}`)
  .join(',\n');
const next = `{"captured_on":${line(date)},"source":"https://www.slate.auto/en/store","starting":${line(texts(catalog.initialSelection))},
"categories":{\n${Object.entries(categories).sort().map(([k, v]) => `${line(k)}:${line(v)}`).join(',\n')}\n},
"packs":[\n${[...packs.values()].sort((a, b) => (a.slug < b.slug ? -1 : 1)).map(line).join(',\n')}\n],
"products":[\n${body}\n]}\n`;
JSON.parse(next); // never write a file the skill can't load
const changed = !existsSync(OUT) || readFileSync(OUT, 'utf8') !== next;
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, next);
console.log(changed ? `Wrote ${OUT} (${date}). Review it with git diff.` : 'No changes.');
