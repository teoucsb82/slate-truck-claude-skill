import{createRequire}from'node:module';const require=createRequire(import.meta.url);

// src/cli.ts
import { spawn } from "node:child_process";
import { readFileSync as readFileSync2 } from "node:fs";
import { parseArgs } from "node:util";

// src/catalog.ts
import { existsSync, readFileSync } from "node:fs";
var file = [new URL("../data/catalog.json", import.meta.url), new URL("../skills/slate-truck/data/catalog.json", import.meta.url)].find((u) => existsSync(u));
if (!file) throw new Error("catalog.json is missing. Reinstall the skill, or run `npm run build-data`.");
var catalog = JSON.parse(readFileSync(file, "utf8"));
var byId = new Map(catalog.products.flatMap((product) => product.options.map((option) => [option.id, { product, option }])));
var find = (id) => byId.get(id);
var dollars = (cents) => cents === null ? "no price listed" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
function nameOf(id) {
  const hit = find(id);
  if (!hit) return id;
  return hit.option.label ? `${hit.product.name} (${hit.option.label})` : hit.product.name;
}
var named = (id) => `${nameOf(id)} [${id}]`;
var categoryOf = (id) => find(id)?.option.category ?? find(id)?.product.category ?? "unknown";
var FAMILY_HEX = {
  black: "#1b1b1c",
  white: "#eeeeea",
  grey: "#7d8286",
  silver: "#b9bdc0",
  neutral: "#b5a88f",
  red: "#a81f23",
  orange: "#d9641e",
  yellow: "#e8bd1f",
  green: "#3f6b3c",
  blue: "#2f5f94",
  cyan: "#3fa7b0",
  purple: "#5a3486",
  pink: "#dc7fa4",
  rose: "#b76e79",
  brown: "#6b4a32"
};
var hexByColor = /* @__PURE__ */ new Map();
for (const { option } of byId.values()) if (option.hex && option.color && !hexByColor.has(option.color)) hexByColor.set(option.color, option.hex);
function paint(option) {
  const exact = option.hex ?? (option.color ? hexByColor.get(option.color) : void 0);
  if (exact) return { hex: exact, approximate: false };
  const family = option.family ? FAMILY_HEX[option.family.toLowerCase()] : void 0;
  return family ? { hex: family, approximate: true } : null;
}
function lab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92);
  const f = (t) => t > 8856e-6 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
var colorDistance = (a, b) => Math.round(Math.hypot(...lab(a).map((v2, i) => v2 - lab(b)[i])));
var ALIASES = [
  [/^Air-Topper/, "camper shell topper canopy bed cap truck cap"],
  [/^Lift Kit/, "raised lifted suspension off-road"],
  [/^Lowering Kit/, "lowered lowrider slammed dropped suspension"],
  [/Tonneau/, "bed cover"],
  [/Toolbox/, "tool box work storage"],
  [/T-Rail Crossbars|Tower Rack/, "ladder rack lumber rack bed rack work"],
  [/Roof Platform|Roof Basket|Cab Rack|Roof Rack/, "overland cargo rack"],
  [/All-Terrain/, "off-road mud knobby tires"],
  [/Watersports|Kayak/, "surf surfboard board sup"],
  [/Light Bar|Light Pods|Fog Lights/, "off-road lamp"],
  [/Rock Light/, "underglow neon"],
  [/Running Boards|Side Step/, "side steps"],
  [/Open Air Kit/, "topless convertible no roof doors off"],
  [/Fender Flares/, "wide body arches"],
  [/Squareback SUV|Fastback SUV/, "suv wagon"]
];
var words = (query) => (query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
var haystack = (p) => [p.name, p.category, p.maker, ...p.where, ...ALIASES.filter(([re]) => re.test(p.name)).map(([, w]) => w), ...p.options.length < 12 ? p.options.map((o) => o.label) : []].join(" ").toLowerCase();
var priceRange = (options) => {
  const prices = options.map((o) => o.price).filter((p) => p !== null);
  if (!prices.length) return "no price listed";
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  return low === high ? dollars(low) : `${dollars(low)} to ${dollars(high)}`;
};
function search({ query, where, body, max, limit = 30 }) {
  const hits = catalog.products.filter((p) => {
    const live = p.options.filter((o) => o.for_sale);
    return p.visible && live.length && words(query).every((w) => haystack(p).includes(w)) && words(where).every((w) => p.where.join(" ").toLowerCase().includes(w)) && (!body || !p.body_style || p.body_style === "all forms" || p.body_style === body) && (max === void 0 || live.some((o) => o.price !== null && o.price <= max * 100));
  });
  return {
    matched: hits.length,
    products: hits.slice(0, limit).map((p) => {
      const live = p.options.filter((o) => o.for_sale);
      return {
        name: p.name,
        where: p.where[0],
        price: priceRange(live),
        ...p.body_style && p.body_style !== "all forms" ? { only_for: p.body_style } : {},
        ...live.length > 12 ? { options: `${live.length} colors; use colors with product "${p.name}"` } : { options: live.map((o) => `${o.id}${o.label ? ` = ${o.label}` : ""}${live.length > 1 ? `, ${dollars(o.price)}` : ""}`) }
      };
    })
  };
}
function colors({ near, family, name, product = "Full Wrap", finish, max, limit = 12 }) {
  if (near && !/^#[0-9a-f]{6}$/i.test(near)) throw new Error(`"${near}" is not a color like #2f5f94.`);
  const has = (value, part) => !part || (value ?? "").toLowerCase().includes(part.toLowerCase());
  const hits = catalog.products.filter((p) => p.visible && has(p.name, product)).flatMap((p) => p.options.filter((o) => o.for_sale && o.color && has(o.family, family) && has(o.color, name) && has(o.finish, finish) && (max === void 0 || o.price !== null && o.price <= max * 100)).map((o) => {
    const color = paint(o);
    return {
      id: o.id,
      color: o.color,
      finish: o.finish,
      hex: color?.hex,
      ...color?.approximate ? { hex_is_a_guess: true } : {},
      price: dollars(o.price),
      product: p.name,
      ...near && color ? { distance: colorDistance(near, color.hex) } : {}
    };
  }));
  if (near) hits.sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));
  return { matched: hits.length, colors: hits.slice(0, limit) };
}
function item(id) {
  const hit = find(id);
  if (!hit) return { id, error: "not in catalog" };
  const { product: p, option: o } = hit;
  return {
    id,
    name: nameOf(id),
    where: p.where[0],
    price: dollars(o.price),
    sku: o.sku,
    for_sale: o.for_sale,
    hex: paint(o)?.hex,
    body_style: p.body_style,
    maker: p.maker,
    install_difficulty_1_to_5: p.difficulty,
    link: p.url,
    needs: o.requires_any_of.length ? [] : requirementGroups(o).map((g) => g.map(named).join(" OR ")),
    needs_one_set: o.requires_any_of.map((s) => s.map(named).join(" + ")),
    conflicts_with: o.conflicts.filter(find).map(named)
  };
}
function packs(query) {
  const exact = catalog.packs.find((p) => p.slug === query);
  if (exact) return { ...exact, total: dollars(exact.total), ids: exact.ids.map(named) };
  return catalog.packs.filter((p) => words(query).every((w) => [p.name, p.slug, ...p.groups].join(" ").toLowerCase().includes(w))).map((p) => ({ slug: p.slug, name: p.name, groups: p.groups.join(", "), total: dollars(p.total) }));
}
var info = () => ({
  captured_on: catalog.captured_on,
  products: catalog.products.filter((p) => p.visible).length,
  options: byId.size,
  starter_packs: catalog.packs.length,
  sections: [...new Set(catalog.products.flatMap((p) => p.where))].sort()
});
function groupBy(items, key) {
  const groups = /* @__PURE__ */ new Map();
  for (const i of items) groups.set(key(i), [...groups.get(key(i)) ?? [], i]);
  return groups;
}
var requirementGroups = (option) => [...groupBy(option.requires, categoryOf).values()];
function stockParts(ids) {
  const taken = new Set(ids.map(categoryOf));
  return catalog.starting.filter((id) => find(id) && !ids.includes(id) && !taken.has(categoryOf(id)));
}
var FULL = /^(wrap|signature_design_full)$/;
function check(input) {
  const ids = [...new Set(input)];
  const known = ids.filter(find);
  const all = [...known, ...stockParts(known)];
  const problems = ids.filter((id) => !find(id)).map((id) => `${id} is not in the catalog`);
  for (const id of known) {
    const { option } = find(id);
    if (!option.for_sale && !catalog.starting.includes(id)) problems.push(`${named(id)} is not for sale`);
    if (!option.requires_any_of.length) {
      for (const group of requirementGroups(option)) {
        if (!group.some((r) => all.includes(r))) problems.push(`${named(id)} needs ${group.map(named).join(" OR ")}`);
      }
    } else if (!option.requires_any_of.some((set) => set.every((r) => all.includes(r)))) {
      problems.push(`${named(id)} needs one full set: ${option.requires_any_of.map((set) => set.map(named).join(" + ")).join(" OR ")}`);
    }
    for (const other of option.conflicts.filter((c) => all.includes(c))) problems.push(`${named(id)} can't be combined with ${named(other)}`);
  }
  const groups = groupBy(known, categoryOf);
  for (const [category, members] of groups) {
    const rule = catalog.categories[category];
    if (rule?.mode === "single" && members.length > 1) problems.push(`pick only one: ${members.map(named).join(", ")}`);
    for (const other of rule?.incompatibleWith ?? []) {
      if (groups.has(other)) problems.push(`${members.map(named).join(", ")} can't be combined with ${groups.get(other).map(named).join(", ")}`);
    }
  }
  const full = known.filter((id) => FULL.test(categoryOf(id)));
  if (full.length > 1 && !problems.some((p) => full.every((id) => p.includes(id)))) problems.push(`pick only one full wrap: ${full.map(named).join(", ")}`);
  return {
    ok: !problems.length,
    problems: [...new Set(problems)],
    total: dollars(all.reduce((sum, id) => sum + (find(id).option.price ?? 0), 0)),
    unpriced: known.filter((id) => find(id).option.price === null).map(nameOf)
  };
}

// src/save.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve as absolute } from "node:path";

// src/preview.ts
var DARK = "#26292c";
var BARE = "#8d9398";
var CAB = "M120 442 L120 324 Q120 303 141 299 L372 283 L450 173 Q459 160 477 160";
var BODIES = {
  truck: `${CAB} L668 160 Q685 160 687 176 L696 284 L1064 284 Q1080 284 1080 300 L1080 442 Z`,
  squareback: `${CAB} L1024 160 Q1044 160 1049 177 L1077 296 L1080 442 Z`,
  fastback: `${CAB} L800 160 Q838 160 872 180 L1058 285 Q1078 296 1079 316 L1080 442 Z`
};
var REAR_GLASS = {
  truck: "",
  squareback: "M708 278 L702 184 L1006 184 Q1020 184 1024 196 L1043 278 Z",
  fastback: "M708 278 L702 184 L798 184 Q828 184 856 200 L990 278 Z"
};
var ROOF_END = { truck: 664, squareback: 1018, fastback: 806 };
var wheel = (cx, w) => {
  const r = w.big ? 62 : 52;
  const spokes = Array.from({ length: w.alloy ? 6 : 8 }, (_, i) => {
    const turn = `rotate(${360 / (w.alloy ? 6 : 8) * i} ${cx} 458)`;
    return w.alloy ? `<path transform="${turn}" d="M${cx - 7} ${458 - r + 8} L${cx + 7} ${458 - r + 8} L${cx + 17} 436 L${cx - 17} 436 Z" fill="#15171a" opacity=".78"/>` : `<circle transform="${turn}" cx="${cx}" cy="${458 - r + 17}" r="6.5" fill="#15171a" opacity=".8"/>`;
  }).join("");
  return `<circle cx="${cx}" cy="458" r="82" fill="#17191b"/>${w.tread ? `<circle cx="${cx}" cy="458" r="80" fill="none" stroke="#3a3f43" stroke-width="7" stroke-dasharray="11 8"/>` : ""}
    <circle cx="${cx}" cy="458" r="${r}" fill="${w.face}"/>${spokes}<circle cx="${cx}" cy="458" r="${r - 2}" fill="none" stroke="${w.ring ?? "#ffffff"}" stroke-opacity="${w.ring ? 1 : 0.22}" stroke-width="${w.ring ? 7 : 3}"/>
    <circle cx="${cx}" cy="458" r="15" fill="#2b2f33"/>`;
};
function drawTruck(ids, uid) {
  let body = "truck";
  let [full, upper, lower, roof] = [null, null, null, null];
  let gloss = false;
  let lift = 0;
  const w = { big: false, face: "#5d6266", ring: null, alloy: false, tread: false };
  const under = [];
  const decals = [];
  const top = [];
  const parts = [];
  const missing = [];
  const guessed = [];
  for (const id of ids) if (id === "TB009-SUV") body = "squareback";
  else if (id === "TB009-Fastback") body = "fastback";
  const end = ROOF_END[body];
  for (const id of ids) {
    const hit = find(id);
    if (!hit) continue;
    const { product, option } = hit;
    const category = categoryOf(id);
    const name = product.name;
    const color = paint(option);
    const usePaint = () => {
      if (color?.approximate) guessed.push(nameOf(id));
      if (option.finish?.includes("gloss")) gloss = true;
      return color.hex;
    };
    if (category === "body_type" || /^STOCK_/.test(id)) continue;
    else if (category === "wrap" && color) full = usePaint();
    else if (category === "partial_wrap_upper" && color) upper = usePaint();
    else if (category === "partial_wrap_lower" && color) lower = usePaint();
    else if (category === "partial_wrap_roof" && color) roof = usePaint();
    else if (/wheel_sticker$/.test(category) && color) w.face = usePaint();
    else if (name.includes("Wheel Face Decals") && color) w.face = usePaint();
    else if (name === "Outer Ring Decals" && color) w.ring = usePaint();
    else if (name === "Shoulder Decals" && color) decals.push(`<path d="M120 318 L1080 302 L1080 316 L120 332 Z" fill="${usePaint()}"/>`);
    else if (name === "Rocker Decals" && color) decals.push(`<rect x="404" y="396" width="378" height="16" fill="${usePaint()}"/>`);
    else if (name.startsWith("Surf Break") && color) decals.push(`<path d="M120 372 C230 330 330 396 450 366 S650 328 770 366 S980 398 1080 350 L1080 372 C980 420 880 356 770 388 S560 420 450 388 S230 354 120 394 Z" fill="${usePaint()}"/>`);
    else if (category === "wheel") {
      w.alloy = true;
      w.big = /20/.test(name);
      w.face = /BRONZE/.test(id) ? "#8c6d47" : "#c5cacd";
    } else if (category === "tire") w.tread = /All-Terrain/.test(name);
    else if (category === "suspension") lift = id === "W007" ? -20 : 16;
    else if (category === "rock_lights") under.push('<ellipse cx="600" cy="512" rx="430" ry="34" fill="#ff9a3d" opacity=".5"/>');
    else if (category === "side_step") parts.push(`<rect x="404" y="444" width="378" height="13" rx="5" fill="${DARK}"/>`);
    else if (category === "front_bumper") parts.push(`<path d="M94 378 L176 378 L186 446 L112 446 Q94 440 94 424 Z" fill="${DARK}"/><rect x="100" y="428" width="24" height="14" rx="3" fill="#d9542b"/>`);
    else if (category === "rear_bumper") parts.push(`<path d="M1106 382 L1026 382 L1016 446 L1090 446 Q1106 440 1106 424 Z" fill="${DARK}"/>`);
    else if (category === "fender_flares") parts.push([300, 880].map((x) => `<path d="M${x - 116} 446 L${x - 98} 364 Q${x - 93} 348 ${x - 75} 348 L${x + 75} 348 Q${x + 93} 348 ${x + 98} 364 L${x + 116} 446 L${x + 94} 446 L${x + 80} 372 L${x - 80} 372 L${x - 94} 446 Z" fill="#111315"/>`).join(""));
    else if (category === "spare_tire_carrier") parts.push('<rect x="1084" y="300" width="34" height="136" rx="14" fill="#17191b"/>');
    else if (category === "front_fog_lights") parts.push('<rect x="112" y="398" width="24" height="16" rx="4" fill="#ffe9a8"/>');
    else if (category === "light_pod") parts.push('<rect x="352" y="258" width="24" height="22" rx="5" fill="#1a1c1e"/><rect x="352" y="262" width="9" height="14" rx="2" fill="#ffb347"/>');
    else if (category === "light_bar") top.push('<rect x="470" y="142" width="46" height="15" rx="4" fill="#1a1c1e"/><rect x="470" y="145" width="9" height="9" rx="2" fill="#fff4cf"/>');
    else if (/^roof_rack_(partial|full)$/.test(category) && !/Snowsports/.test(name)) top.push(`<path d="M490 146 H${end - 12} M512 146 V160 M${end - 34} 146 V160" stroke="${DARK}" stroke-width="9" stroke-linecap="round" fill="none"/>`);
    else if (/Basket|Platform/.test(name)) top.push(`<path d="M496 122 H${end - 18} V142 H496 Z M560 122 V142 M620 122 V142" fill="none" stroke="${DARK}" stroke-width="7"/>`);
    else if (/Watersports|Kayak/.test(name)) top.push('<path d="M420 128 Q570 100 742 128 Q570 146 420 128 Z" fill="#efe6cf" stroke="#26292c" stroke-opacity=".35" stroke-width="2"/>');
    else if (/Air-Carrier/.test(name)) top.push(`<rect x="496" y="96" width="${Math.min(end - 514, 250)}" height="46" rx="18" fill="#3a4045"/>`);
    else if (/^Air-Topper/.test(name)) parts.push('<path d="M700 283 L696 186 Q696 170 712 170 L1036 170 Q1054 170 1058 186 L1074 283 Z" fill="#34393d"/><path d="M730 262 L728 198 L1018 198 L1032 262 Z" fill="#101619" opacity=".75"/>');
    else if (/Tonneau|SOLIS/.test(name)) parts.push('<rect x="700" y="274" width="374" height="13" rx="4" fill="#1d2022"/>');
    else if (/Toolbox/.test(name)) parts.push('<rect x="704" y="246" width="104" height="40" rx="5" fill="#4a5055"/><path d="M704 260 H808" stroke="#25282b" stroke-width="3"/>');
    else if (/Tower Rack/.test(name)) parts.push(`<path d="${name.includes("Single") ? "M1036 284 V170 M1012 170 H1060" : "M734 284 V170 M1036 284 V170 M712 170 H1062"}" stroke="${DARK}" stroke-width="11" stroke-linecap="round" fill="none"/>`);
    else if (/T-Rail Crossbars/.test(name)) parts.push(`<path d="M770 282 V262 M1000 282 V262 M752 262 H788 M982 262 H1018" stroke="${DARK}" stroke-width="10" stroke-linecap="round" fill="none"/>`);
    else missing.push(nameOf(id));
  }
  const base = full ?? BARE;
  const shape = BODIES[body];
  const seam = body === "truck" ? '<path d="M696 284 V420" stroke="#000" stroke-opacity=".38" stroke-width="4"/>' : "";
  const svg = `<svg viewBox="70 70 1070 500" role="img" xmlns="http://www.w3.org/2000/svg">
  <defs><clipPath id="b${uid}"><path d="${shape}"/></clipPath>
  <linearGradient id="s${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${gloss ? 0.3 : 0.14}"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>
  <linearGradient id="g${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4c5c66"/><stop offset=".5" stop-color="#1a2226"/><stop offset="1" stop-color="#0f1517"/></linearGradient></defs>
  <ellipse cx="600" cy="540" rx="520" ry="17" fill="#000" opacity=".2"/>${under.join("")}
  <g transform="translate(0 ${lift})">
    ${top.join("")}
    <g clip-path="url(#b${uid})">
      <path d="${shape}" fill="${lower ?? base}"/><rect x="100" y="120" width="1000" height="222" fill="${upper ?? base}"/>
      ${roof ? `<rect x="100" y="120" width="1000" height="62" fill="${roof}"/>` : ""}
      ${decals.join("")}
      <rect x="100" y="150" width="1000" height="300" fill="url(#s${uid})"/>
      ${gloss ? '<path d="M120 306 L372 290 L1080 290 L1080 297 L372 298 L120 315 Z" fill="#fff" opacity=".34"/>' : ""}
      <path d="M120 344 H1080" stroke="#000" stroke-opacity=".16" stroke-width="3"/>
      <rect x="100" y="418" width="1000" height="30" fill="#202326"/>
    </g>
    <path d="M416 278 L482 189 Q487 184 495 184 L650 184 Q660 184 661 194 L668 278 Z" fill="url(#g${uid})"/>
    ${REAR_GLASS[body] ? `<path d="${REAR_GLASS[body]}" fill="url(#g${uid})"/>` : ""}
    <path d="M406 288 V418 M682 288 V418" stroke="#000" stroke-opacity=".32" stroke-width="3" fill="none"/>${seam}
    <rect x="618" y="304" width="42" height="9" rx="4" fill="#16181a" opacity=".85"/>
    <path d="M396 280 L396 254 Q396 248 403 248 L426 248 L418 280 Z" fill="#1b1e20"/>
    <rect x="121" y="326" width="22" height="32" rx="3" fill="#f7f1dc"/><rect x="1058" y="318" width="22" height="46" rx="3" fill="#b3202a"/>
    <path d="M102 392 L170 392 L178 446 L116 446 Q102 440 102 428 Z M1098 392 L1030 392 L1022 446 L1084 446 Q1098 440 1098 428 Z" fill="#33383b"/>
    ${[300, 880].map((x) => `<path d="M${x - 106} 448 L${x - 90} 376 Q${x - 85} 362 ${x - 70} 362 L${x + 70} 362 Q${x + 85} 362 ${x + 90} 376 L${x + 106} 448 Z" fill="#191b1d"/>`).join("")}
    ${parts.join("")}
  </g>
  ${wheel(300, w)}${wheel(880, w)}
</svg>`;
  return { svg, missing, guessed };
}

// src/page.ts
var STORE = "https://www.slate.auto/en/store?catalog=accessories";
var TABS = ["Style", "Wraps", "Decal", "Lighting", "Roof Racks", "Utility", "Appearance", "Wheels & Suspension", "Off-Vehicle", "Audio", "Tech", "Slatelets"];
var esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function resolve(build) {
  const picked = [...new Set(build.ids)];
  const ids = [...stockParts(picked).filter((id) => categoryOf(id) === "body_type"), ...picked];
  const steps = ids.map((id) => {
    const { product, option } = find(id);
    const where = product.where[0] ?? "Not shown in the editor; may be added automatically";
    return { id, name: nameOf(id), where, tab: where.split(" \u203A ")[1] ?? "", price: option.price, link: product.url, hex: paint(option)?.hex ?? null };
  });
  const order = (tab) => TABS.includes(tab) ? TABS.indexOf(tab) : TABS.length;
  steps.sort((a, b) => Number(b.where.startsWith("Exterior")) - Number(a.where.startsWith("Exterior")) || order(a.tab) - order(b.tab));
  return { ...build, ids, steps, total: steps.reduce((sum, s) => sum + (s.price ?? 0), 0), unpriced: steps.filter((s) => s.price === null).map((s) => s.name) };
}
var problemsIn = (builds) => builds.flatMap((b) => check(b.ids).problems.map((p) => `${b.title}: ${p}`));
function checklist(build) {
  const r = resolve(build);
  return [
    `${r.title}: ${dollars(r.total)}`,
    ...r.steps.map((s, i) => `${i + 1}. ${s.where}: ${s.name}, ${dollars(s.price)}`),
    ...r.unpriced.length ? [`Not in the total (Slate lists no price yet): ${r.unpriced.join(", ")}`] : []
  ].join("\n");
}
function card(build, index) {
  const r = resolve(build);
  const art = drawTruck(r.ids, String(index));
  const swatches = r.steps.filter((s) => s.hex && find(s.id).option.color && !/^(wheel|side_step)$/.test(categoryOf(s.id)));
  return `<article>
  <div class="art" aria-label="Rough preview of ${esc(r.title)}">${art.svg}</div>
  <div class="pad">
    <h2>${esc(r.title)}</h2><p>${esc(r.summary)}</p>
    ${swatches.length ? `<ul class="chips">${swatches.map((s) => `<li><i style="background:${s.hex}"></i>${esc(/\(([^)]+)\)$/.exec(s.name)?.[1] ?? s.name)}</li>`).join("")}</ul>` : ""}
    <div class="total"><strong>${dollars(r.total)}</strong><span>before tax, fees and installation</span></div>
    ${r.unpriced.length ? `<p class="note">Not in the total, because Slate lists no price yet: ${esc(r.unpriced.join(", "))}.</p>` : ""}
    <h3>Build it in Slate's editor</h3>
    <ol>${r.steps.map((s) => `<li><label><input type="checkbox"><span><b>${esc(s.name)}</b><small>${s.link ? `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.where)}</a>` : esc(s.where)}</small></span><em>${s.price === null ? "no price yet" : dollars(s.price)}</em></label></li>`).join("")}</ol>
    ${art.missing.length ? `<p class="note">In the list but not in the drawing: ${esc(art.missing.join(", "))}.</p>` : ""}
    ${art.guessed.length ? `<p class="note">Color is a guess, since Slate publishes no exact value: ${esc(art.guessed.join(", "))}.</p>` : ""}
    <button type="button" data-copy="${esc(checklist(build))}">Copy checklist</button>
  </div></article>`;
}
function renderPage(builds, heading = "Your Slate builds") {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title>
<style>
:root{--bg:#f3f1ec;--card:#fff;--ink:#1d1f21;--dim:#62676b;--line:#dedbd3;--art:#e4e0d6;--link:#a43d12}
@media (prefers-color-scheme:dark){:root{--bg:#161819;--card:#1f2224;--ink:#eeece7;--dim:#a2a7aa;--line:#34383b;--art:#596066;--link:#f39a6c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:1280px;margin:auto;padding:32px 16px}h1{font-size:28px;line-height:1.2;margin:0 0 24px}
.grid{display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr))}.grid:has(>:only-child){max-width:760px}
article{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}.art{background:var(--art)}.art svg{display:block;width:100%;height:auto}
.pad{padding:20px}h2{margin:0 0 4px;font-size:22px}h3{margin:20px 0 4px;font-size:16px}p{margin:0 0 12px}
.chips{display:flex;flex-wrap:wrap;gap:6px 16px;list-style:none;padding:0;margin:0 0 12px;font-size:14px}.chips i{display:inline-block;width:14px;height:14px;border-radius:50%;border:1px solid var(--dim);margin-right:6px;vertical-align:-2px}
.total{display:flex;flex-wrap:wrap;gap:0 10px;align-items:baseline}.total strong{font-size:24px;font-variant-numeric:tabular-nums}.total span,.note,small{color:var(--dim);font-size:14px}
ol{list-style:none;margin:0 0 16px;padding:0}li label{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid var(--line);cursor:pointer}
label>span{flex:1;min-width:0}b{font-weight:600}small{display:block}em{font-style:normal;font-variant-numeric:tabular-nums;white-space:nowrap}
input{width:18px;height:18px;margin:3px 0 0;flex:none}label:has(:checked) b{text-decoration:line-through;opacity:.6}a{color:var(--link)}
button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid var(--dim);background:none;color:inherit;cursor:pointer}footer{margin-top:32px;color:var(--dim);font-size:14px}
</style></head><body><main><h1>${esc(heading)}</h1><div class="grid">${builds.map(card).join("")}</div>
<footer><p>Rough drawings for picking a direction. See the real thing in <a href="${STORE}" target="_blank" rel="noopener">Slate's editor</a>. Prices were captured on ${catalog.captured_on} and may have changed.</p><p>Unofficial fan project, not affiliated with or endorsed by Slate Auto. Use at your own risk: check every part, price and fit with Slate before you buy.</p><p>Free and open source. If it helped, <a href="https://github.com/teoucsb82/slate-truck-claude-skill" target="_blank" rel="noopener">star it on GitHub</a> so other people can find it.</p></footer></main>
<script>document.addEventListener('click',async e=>{const b=e.target.closest('[data-copy]');if(!b)return;try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='Copied'}catch{b.textContent='Copy failed'}setTimeout(()=>b.textContent='Copy checklist',1500)})</script>
</body></html>`;
}

// src/save.ts
var MAX_BUILDS = 8;
function validate(input) {
  const list = Array.isArray(input) ? input : [input];
  if (!list.length || list.length > MAX_BUILDS) throw new Error(`Give 1 to ${MAX_BUILDS} builds.`);
  for (const b of list) {
    if (!b || typeof b.title !== "string" || typeof b.summary !== "string" || !Array.isArray(b.ids) || !b.ids.length) {
      throw new Error('Each build needs {"title": "...", "summary": "...", "ids": ["..."]}.');
    }
  }
  return list;
}
function save(input, heading, out) {
  const builds = validate(input);
  const problems = problemsIn(builds);
  if (problems.length) throw new Error(`Nothing written. Fix these first:
- ${problems.join("\n- ")}`);
  const file2 = absolute(out ?? join(tmpdir(), "slate-truck", `builds-${Date.now()}.html`));
  mkdirSync(dirname(file2), { recursive: true });
  writeFileSync(file2, renderPage(builds, heading));
  return { file: file2, checklists: builds.map(checklist) };
}

// src/cli.ts
var HELP = `slate <command>
  info                                  catalog date, counts and editor sections
  search [words] [--where "Lighting"] [--body truck|squareback|fastback] [--max 300]
  colors [--near "#2f5f94"] [--family blue] [--name sky] [--product "Full Wrap"] [--finish satin] [--max 600]
  item <id...>                          price, location, needs and conflicts
  packs [words | slug]                  Slate's own starter packs
  check <id...>                         rule problems and total
  render <builds.json | -> [--title "..."] [--out page.html] [--open]
All commands take --limit where a list is returned.`;
var { values: v, positionals: [command, ...rest] } = parseArgs({
  allowPositionals: true,
  options: {
    where: { type: "string" },
    body: { type: "string" },
    max: { type: "string" },
    limit: { type: "string" },
    near: { type: "string" },
    family: { type: "string" },
    name: { type: "string" },
    product: { type: "string" },
    finish: { type: "string" },
    title: { type: "string" },
    out: { type: "string" },
    open: { type: "boolean" }
  }
});
var number = (value) => {
  if (value === void 0) return void 0;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`"${value}" is not a number.`);
  return n;
};
var print = (value) => console.log(JSON.stringify(value, null, 1));
try {
  const range = { max: number(v.max), limit: number(v.limit) };
  if (command === "info") print(info());
  else if (command === "search") print(search({ query: rest.join(" "), where: v.where, body: v.body, ...range }));
  else if (command === "colors") print(colors({ near: v.near, family: v.family, name: v.name, product: v.product, finish: v.finish, ...range }));
  else if (command === "item" && rest.length) print(rest.map(item));
  else if (command === "packs") print(packs(rest.join(" ") || void 0));
  else if (command === "check" && rest.length) print(check(rest));
  else if (command === "render" && rest[0]) {
    const { file: file2, checklists } = save(JSON.parse(readFileSync2(rest[0] === "-" ? 0 : rest[0], "utf8")), v.title, v.out);
    console.log(`${checklists.join("\n\n")}

Preview: ${file2}`);
    if (v.open) {
      const [opener, args] = process.platform === "darwin" ? ["open", [file2]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", file2]] : ["xdg-open", [file2]];
      spawn(opener, args, { detached: true, stdio: "ignore" }).on("error", () => {
      }).unref();
    }
  } else {
    console.log(HELP);
    if (command) process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
