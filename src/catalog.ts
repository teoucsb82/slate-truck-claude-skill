// The catalog, search, color matching and Slate's compatibility rules. Offline.

import { existsSync, readFileSync } from 'node:fs';

import type { Catalog, Option, Product } from './types.js';

// Bundled scripts sit next to data/; from src/ the file is inside the skill folder.
const file = [new URL('../data/catalog.json', import.meta.url), new URL('../skills/slate-truck/data/catalog.json', import.meta.url)].find((u) => existsSync(u));
if (!file) throw new Error('catalog.json is missing. Reinstall the skill, or run `npm run build-data`.');
export const catalog = JSON.parse(readFileSync(file, 'utf8')) as Catalog;

export interface Found { product: Product; option: Option }
const byId = new Map<string, Found>(catalog.products.flatMap((product) => product.options.map((option) => [option.id, { product, option }] as const)));
export const find = (id: string) => byId.get(id);

export const dollars = (cents: number | null) =>
  cents === null ? 'no price listed' : (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export function nameOf(id: string): string {
  const hit = find(id);
  if (!hit) return id;
  return hit.option.label ? `${hit.product.name} (${hit.option.label})` : hit.product.name;
}
const named = (id: string) => `${nameOf(id)} [${id}]`;
export const categoryOf = (id: string) => find(id)?.option.category ?? find(id)?.product.category ?? 'unknown';

// --- Color ------------------------------------------------------------------

// Rough stand-ins for wraps Slate lists with a color family but no exact color.
const FAMILY_HEX: Record<string, string> = {
  black: '#1b1b1c', white: '#eeeeea', grey: '#7d8286', silver: '#b9bdc0', neutral: '#b5a88f', red: '#a81f23', orange: '#d9641e',
  yellow: '#e8bd1f', green: '#3f6b3c', blue: '#2f5f94', cyan: '#3fa7b0', purple: '#5a3486', pink: '#dc7fa4', rose: '#b76e79', brown: '#6b4a32',
};
const hexByColor = new Map<string, string>();
for (const { option } of byId.values()) if (option.hex && option.color && !hexByColor.has(option.color)) hexByColor.set(option.color, option.hex);

/** An option's color, and whether it is only a guess from its color family. */
export function paint(option: Option): { hex: string; approximate: boolean } | null {
  const exact = option.hex ?? (option.color ? hexByColor.get(option.color) : undefined);
  if (exact) return { hex: exact, approximate: false };
  const family = option.family ? FAMILY_HEX[option.family.toLowerCase()] : undefined;
  return family ? { hex: family, approximate: true } : null;
}

function lab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92));
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** Perceived difference (CIE76). Under 10 is close, over 25 is a different color. */
export const colorDistance = (a: string, b: string) => Math.round(Math.hypot(...lab(a).map((v, i) => v - lab(b)[i])));

// --- Search -----------------------------------------------------------------

// Everyday words for parts whose Slate names don't include them.
const ALIASES: [RegExp, string][] = [
  [/^Air-Topper/, 'camper shell topper canopy bed cap truck cap'],
  [/^Lift Kit/, 'raised lifted suspension off-road'],
  [/^Lowering Kit/, 'lowered lowrider slammed dropped suspension'],
  [/Tonneau/, 'bed cover'],
  [/Toolbox/, 'tool box work storage'],
  [/T-Rail Crossbars|Tower Rack/, 'ladder rack lumber rack bed rack work'],
  [/Roof Platform|Roof Basket|Cab Rack|Roof Rack/, 'overland cargo rack'],
  [/All-Terrain/, 'off-road mud knobby tires'],
  [/Watersports|Kayak/, 'surf surfboard board sup'],
  [/Light Bar|Light Pods|Fog Lights/, 'off-road lamp'],
  [/Rock Light/, 'underglow neon'],
  [/Running Boards|Side Step/, 'side steps'],
  [/Open Air Kit/, 'topless convertible no roof doors off'],
  [/Fender Flares/, 'wide body arches'],
  [/Squareback SUV|Fastback SUV/, 'suv wagon'],
];

const words = (query?: string) => (query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
const haystack = (p: Product) =>
  [p.name, p.category, p.maker, ...p.where, ...ALIASES.filter(([re]) => re.test(p.name)).map(([, w]) => w), ...(p.options.length < 12 ? p.options.map((o) => o.label) : [])]
    .join(' ').toLowerCase();

const priceRange = (options: Option[]) => {
  const prices = options.map((o) => o.price).filter((p): p is number => p !== null);
  if (!prices.length) return 'no price listed';
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  return low === high ? dollars(low) : `${dollars(low)} to ${dollars(high)}`;
};

export interface SearchArgs { query?: string; where?: string; body?: string; max?: number; limit?: number }

export function search({ query, where, body, max, limit = 30 }: SearchArgs) {
  const hits = catalog.products.filter((p) => {
    const live = p.options.filter((o) => o.for_sale);
    return p.visible && live.length
      && words(query).every((w) => haystack(p).includes(w))
      && words(where).every((w) => p.where.join(' ').toLowerCase().includes(w))
      && (!body || !p.body_style || p.body_style === 'all forms' || p.body_style === body)
      && (max === undefined || live.some((o) => o.price !== null && o.price <= max * 100));
  });
  return {
    matched: hits.length,
    products: hits.slice(0, limit).map((p) => {
      const live = p.options.filter((o) => o.for_sale);
      return {
        name: p.name, where: p.where[0], price: priceRange(live),
        ...(p.body_style && p.body_style !== 'all forms' ? { only_for: p.body_style } : {}),
        ...(live.length > 12
          ? { options: `${live.length} colors; use colors with product "${p.name}"` }
          : { options: live.map((o) => `${o.id}${o.label ? ` = ${o.label}` : ''}${live.length > 1 ? `, ${dollars(o.price)}` : ''}`) }),
      };
    }),
  };
}

export interface ColorArgs { near?: string; family?: string; name?: string; product?: string; finish?: string; max?: number; limit?: number }

export function colors({ near, family, name, product = 'Full Wrap', finish, max, limit = 12 }: ColorArgs) {
  if (near && !/^#[0-9a-f]{6}$/i.test(near)) throw new Error(`"${near}" is not a color like #2f5f94.`);
  const has = (value: string | null | undefined, part?: string) => !part || (value ?? '').toLowerCase().includes(part.toLowerCase());
  const hits = catalog.products.filter((p) => p.visible && has(p.name, product)).flatMap((p) => p.options
    .filter((o) => o.for_sale && o.color && has(o.family, family) && has(o.color, name) && has(o.finish, finish) && (max === undefined || (o.price !== null && o.price <= max * 100)))
    .map((o) => {
      const color = paint(o);
      return {
        id: o.id, color: o.color, finish: o.finish, hex: color?.hex, ...(color?.approximate ? { hex_is_a_guess: true } : {}),
        price: dollars(o.price), product: p.name, ...(near && color ? { distance: colorDistance(near, color.hex) } : {}),
      };
    }));
  if (near) hits.sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));
  return { matched: hits.length, colors: hits.slice(0, limit) };
}

export function item(id: string) {
  const hit = find(id);
  if (!hit) return { id, error: 'not in catalog' };
  const { product: p, option: o } = hit;
  return {
    id, name: nameOf(id), where: p.where[0], price: dollars(o.price), sku: o.sku, for_sale: o.for_sale, hex: paint(o)?.hex, body_style: p.body_style,
    maker: p.maker, install_difficulty_1_to_5: p.difficulty, link: p.url,
    needs: o.requires_any_of.length ? [] : requirementGroups(o).map((g) => g.map(named).join(' OR ')), needs_one_set: o.requires_any_of.map((s) => s.map(named).join(' + ')), conflicts_with: o.conflicts.filter(find).map(named),
  };
}

export function packs(query?: string) {
  const exact = catalog.packs.find((p) => p.slug === query);
  if (exact) return { ...exact, total: dollars(exact.total), ids: exact.ids.map(named) };
  return catalog.packs
    .filter((p) => words(query).every((w) => [p.name, p.slug, ...p.groups].join(' ').toLowerCase().includes(w)))
    .map((p) => ({ slug: p.slug, name: p.name, groups: p.groups.join(', '), total: dollars(p.total) }));
}

export const info = () => ({
  captured_on: catalog.captured_on, products: catalog.products.filter((p) => p.visible).length, options: byId.size, starter_packs: catalog.packs.length,
  sections: [...new Set(catalog.products.flatMap((p) => p.where))].sort(),
});

// --- Rules ------------------------------------------------------------------

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const i of items) groups.set(key(i), [...(groups.get(key(i)) ?? []), i]);
  return groups;
}

/** Slate lists every acceptable part flat; parts in the same category are alternatives. */
export const requirementGroups = (option: Option) => [...groupBy(option.requires, categoryOf).values()];

/** Stock body, wheels and tires that stay because nothing picked replaces them. */
export function stockParts(ids: string[]): string[] {
  const taken = new Set(ids.map(categoryOf));
  return catalog.starting.filter((id) => find(id) && !ids.includes(id) && !taken.has(categoryOf(id)));
}

const FULL = /^(wrap|signature_design_full)$/;

/** Every reason Slate's editor would reject or change this build. Empty means it's valid. */
export function check(input: string[]) {
  const ids = [...new Set(input)];
  const known = ids.filter(find);
  const all = [...known, ...stockParts(known)];
  const problems = ids.filter((id) => !find(id)).map((id) => `${id} is not in the catalog`);

  for (const id of known) {
    const { option } = find(id)!;
    // Stock wheels and tires aren't sold separately, but Slate's own packs list them.
    if (!option.for_sale && !catalog.starting.includes(id)) problems.push(`${named(id)} is not for sale`);
    // When Slate gives whole sets to choose from, `requires` is only their union, not a rule.
    if (!option.requires_any_of.length) {
      for (const group of requirementGroups(option)) {
        if (!group.some((r) => all.includes(r))) problems.push(`${named(id)} needs ${group.map(named).join(' OR ')}`);
      }
    } else if (!option.requires_any_of.some((set) => set.every((r) => all.includes(r)))) {
      problems.push(`${named(id)} needs one full set: ${option.requires_any_of.map((set) => set.map(named).join(' + ')).join(' OR ')}`);
    }
    for (const other of option.conflicts.filter((c) => all.includes(c))) problems.push(`${named(id)} can't be combined with ${named(other)}`);
  }

  const groups = groupBy(known, categoryOf);
  for (const [category, members] of groups) {
    const rule = catalog.categories[category];
    if (rule?.mode === 'single' && members.length > 1) problems.push(`pick only one: ${members.map(named).join(', ')}`);
    for (const other of rule?.incompatibleWith ?? []) {
      if (groups.has(other)) problems.push(`${members.map(named).join(', ')} can't be combined with ${groups.get(other)!.map(named).join(', ')}`);
    }
  }
  const full = known.filter((id) => FULL.test(categoryOf(id)));
  if (full.length > 1 && !problems.some((p) => full.every((id) => p.includes(id)))) problems.push(`pick only one full wrap: ${full.map(named).join(', ')}`);

  return {
    ok: !problems.length,
    problems: [...new Set(problems)],
    total: dollars(all.reduce((sum, id) => sum + (find(id)!.option.price ?? 0), 0)),
    unpriced: known.filter((id) => find(id)!.option.price === null).map(nameOf),
  };
}
