// Shape of skills/slate-truck/data/catalog.json, written by scripts/build-data.ts.
// Prices are integer US cents. null means Slate shows no price.

export interface Option {
  id: string;
  sku: string | null;
  label: string | null;
  /** Can differ from the product's, e.g. a signature design's partial wrap. */
  category: string | null;
  color: string | null;
  finish: string | null;
  tier: string | null;
  family: string | null;
  hex: string | null;
  price: number | null;
  for_sale: boolean;
  /** Grouped by the required option's category: a build needs one from each group. */
  requires: string[];
  /** Any one of these sets, in full. */
  requires_any_of: string[][];
  conflicts: string[];
}

export interface Product {
  key: string;
  name: string;
  category: string | null;
  body_style: string | null;
  maker: string | null;
  difficulty: number | null;
  /** Has a card in Slate's editor. Stock parts and retired items do not. */
  visible: boolean;
  /** "Exterior › Lighting › Fog Lights", one per place it appears. */
  where: string[];
  url: string | null;
  options: Option[];
}

export interface CategoryRule {
  mode?: 'single' | 'multi';
  incompatibleWith?: string[];
}

export interface Pack {
  slug: string;
  name: string;
  groups: string[];
  total: number | null;
  ids: string[];
}

export interface Catalog {
  captured_on: string;
  source: string;
  starting: string[];
  categories: Record<string, CategoryRule>;
  packs: Pack[];
  products: Product[];
}
