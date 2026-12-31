// Draws a build as a side-view SVG. Original artwork, no Slate images. Anything it
// can't show is returned in `missing`, so the page can say so instead of implying it.

import { categoryOf, find, nameOf, paint } from './catalog.js';

const DARK = '#26292c';
const BARE = '#8d9398'; // Slate's unpainted grey composite

const CAB = 'M120 442 L120 324 Q120 303 141 299 L372 283 L450 173 Q459 160 477 160';
const BODIES = {
  truck: `${CAB} L668 160 Q685 160 687 176 L696 284 L1064 284 Q1080 284 1080 300 L1080 442 Z`,
  squareback: `${CAB} L1024 160 Q1044 160 1049 177 L1077 296 L1080 442 Z`,
  fastback: `${CAB} L800 160 Q838 160 872 180 L1058 285 Q1078 296 1079 316 L1080 442 Z`,
} as const;
const REAR_GLASS = {
  truck: '',
  squareback: 'M708 278 L702 184 L1006 184 Q1020 184 1024 196 L1043 278 Z',
  fastback: 'M708 278 L702 184 L798 184 Q828 184 856 200 L990 278 Z',
} as const;
const ROOF_END = { truck: 664, squareback: 1018, fastback: 806 } as const;
type Body = keyof typeof BODIES;

const wheel = (cx: number, w: { big: boolean; face: string; ring: string | null; alloy: boolean; tread: boolean }) => {
  const r = w.big ? 62 : 52;
  const spokes = Array.from({ length: w.alloy ? 6 : 8 }, (_, i) => {
    const turn = `rotate(${(360 / (w.alloy ? 6 : 8)) * i} ${cx} 458)`;
    return w.alloy
      ? `<path transform="${turn}" d="M${cx - 7} ${458 - r + 8} L${cx + 7} ${458 - r + 8} L${cx + 17} 436 L${cx - 17} 436 Z" fill="#15171a" opacity=".78"/>`
      : `<circle transform="${turn}" cx="${cx}" cy="${458 - r + 17}" r="6.5" fill="#15171a" opacity=".8"/>`;
  }).join('');
  return `<circle cx="${cx}" cy="458" r="82" fill="#17191b"/>${w.tread ? `<circle cx="${cx}" cy="458" r="80" fill="none" stroke="#3a3f43" stroke-width="7" stroke-dasharray="11 8"/>` : ''}
    <circle cx="${cx}" cy="458" r="${r}" fill="${w.face}"/>${spokes}<circle cx="${cx}" cy="458" r="${r - 2}" fill="none" stroke="${w.ring ?? '#ffffff'}" stroke-opacity="${w.ring ? 1 : 0.22}" stroke-width="${w.ring ? 7 : 3}"/>
    <circle cx="${cx}" cy="458" r="15" fill="#2b2f33"/>`;
};

export function drawTruck(ids: string[], uid: string): { svg: string; missing: string[]; guessed: string[] } {
  let body: Body = 'truck';
  let [full, upper, lower, roof]: (string | null)[] = [null, null, null, null];
  let gloss = false;
  let lift = 0;
  const w = { big: false, face: '#5d6266', ring: null as string | null, alloy: false, tread: false };
  const under: string[] = [];
  const decals: string[] = [];
  const top: string[] = [];
  const parts: string[] = [];
  const missing: string[] = [];
  const guessed: string[] = [];

  for (const id of ids) if (id === 'TB009-SUV') body = 'squareback'; else if (id === 'TB009-Fastback') body = 'fastback';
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
      if (option.finish?.includes('gloss')) gloss = true;
      return color!.hex;
    };

    if (category === 'body_type' || /^STOCK_/.test(id)) continue;
    else if (category === 'wrap' && color) full = usePaint();
    else if (category === 'partial_wrap_upper' && color) upper = usePaint();
    else if (category === 'partial_wrap_lower' && color) lower = usePaint();
    else if (category === 'partial_wrap_roof' && color) roof = usePaint();
    else if (/wheel_sticker$/.test(category) && color) w.face = usePaint();
    else if (name.includes('Wheel Face Decals') && color) w.face = usePaint();
    else if (name === 'Outer Ring Decals' && color) w.ring = usePaint();
    else if (name === 'Shoulder Decals' && color) decals.push(`<path d="M120 318 L1080 302 L1080 316 L120 332 Z" fill="${usePaint()}"/>`);
    else if (name === 'Rocker Decals' && color) decals.push(`<rect x="404" y="396" width="378" height="16" fill="${usePaint()}"/>`);
    else if (name.startsWith('Surf Break') && color) decals.push(`<path d="M120 372 C230 330 330 396 450 366 S650 328 770 366 S980 398 1080 350 L1080 372 C980 420 880 356 770 388 S560 420 450 388 S230 354 120 394 Z" fill="${usePaint()}"/>`);
    else if (category === 'wheel') {
      w.alloy = true;
      w.big = /20/.test(name);
      w.face = /BRONZE/.test(id) ? '#8c6d47' : '#c5cacd';
    } else if (category === 'tire') w.tread = /All-Terrain/.test(name);
    else if (category === 'suspension') lift = id === 'W007' ? -20 : 16;
    else if (category === 'rock_lights') under.push('<ellipse cx="600" cy="512" rx="430" ry="34" fill="#ff9a3d" opacity=".5"/>');
    else if (category === 'side_step') parts.push(`<rect x="404" y="444" width="378" height="13" rx="5" fill="${DARK}"/>`);
    else if (category === 'front_bumper') parts.push(`<path d="M94 378 L176 378 L186 446 L112 446 Q94 440 94 424 Z" fill="${DARK}"/><rect x="100" y="428" width="24" height="14" rx="3" fill="#d9542b"/>`);
    else if (category === 'rear_bumper') parts.push(`<path d="M1106 382 L1026 382 L1016 446 L1090 446 Q1106 440 1106 424 Z" fill="${DARK}"/>`);
    else if (category === 'fender_flares') parts.push([300, 880].map((x) => `<path d="M${x - 116} 446 L${x - 98} 364 Q${x - 93} 348 ${x - 75} 348 L${x + 75} 348 Q${x + 93} 348 ${x + 98} 364 L${x + 116} 446 L${x + 94} 446 L${x + 80} 372 L${x - 80} 372 L${x - 94} 446 Z" fill="#111315"/>`).join(''));
    else if (category === 'spare_tire_carrier') parts.push('<rect x="1084" y="300" width="34" height="136" rx="14" fill="#17191b"/>');
    else if (category === 'front_fog_lights') parts.push('<rect x="112" y="398" width="24" height="16" rx="4" fill="#ffe9a8"/>');
    else if (category === 'light_pod') parts.push('<rect x="352" y="258" width="24" height="22" rx="5" fill="#1a1c1e"/><rect x="352" y="262" width="9" height="14" rx="2" fill="#ffb347"/>');
    else if (category === 'light_bar') top.push('<rect x="470" y="142" width="46" height="15" rx="4" fill="#1a1c1e"/><rect x="470" y="145" width="9" height="9" rx="2" fill="#fff4cf"/>');
    else if (/^roof_rack_(partial|full)$/.test(category) && !/Snowsports/.test(name)) top.push(`<path d="M490 146 H${end - 12} M512 146 V160 M${end - 34} 146 V160" stroke="${DARK}" stroke-width="9" stroke-linecap="round" fill="none"/>`);
    else if (/Basket|Platform/.test(name)) top.push(`<path d="M496 122 H${end - 18} V142 H496 Z M560 122 V142 M620 122 V142" fill="none" stroke="${DARK}" stroke-width="7"/>`);
    else if (/Watersports|Kayak/.test(name)) top.push('<path d="M420 128 Q570 100 742 128 Q570 146 420 128 Z" fill="#efe6cf" stroke="#26292c" stroke-opacity=".35" stroke-width="2"/>');
    else if (/Air-Carrier/.test(name)) top.push(`<rect x="496" y="96" width="${Math.min(end - 514, 250)}" height="46" rx="18" fill="#3a4045"/>`);
    else if (/^Air-Topper/.test(name)) parts.push('<path d="M700 283 L696 186 Q696 170 712 170 L1036 170 Q1054 170 1058 186 L1074 283 Z" fill="#34393d"/><path d="M730 262 L728 198 L1018 198 L1032 262 Z" fill="#101619" opacity=".75"/>');
    else if (/Tonneau|SOLIS/.test(name)) parts.push('<rect x="700" y="274" width="374" height="13" rx="4" fill="#1d2022"/>');
    else if (/Toolbox/.test(name)) parts.push('<rect x="704" y="246" width="104" height="40" rx="5" fill="#4a5055"/><path d="M704 260 H808" stroke="#25282b" stroke-width="3"/>');
    else if (/Tower Rack/.test(name)) parts.push(`<path d="${name.includes('Single') ? 'M1036 284 V170 M1012 170 H1060' : 'M734 284 V170 M1036 284 V170 M712 170 H1062'}" stroke="${DARK}" stroke-width="11" stroke-linecap="round" fill="none"/>`);
    else if (/T-Rail Crossbars/.test(name)) parts.push(`<path d="M770 282 V262 M1000 282 V262 M752 262 H788 M982 262 H1018" stroke="${DARK}" stroke-width="10" stroke-linecap="round" fill="none"/>`);
    else missing.push(nameOf(id));
  }

  const base = full ?? BARE;
  const shape = BODIES[body];
  const seam = body === 'truck' ? '<path d="M696 284 V420" stroke="#000" stroke-opacity=".38" stroke-width="4"/>' : '';
  const svg = `<svg viewBox="70 70 1070 500" role="img" xmlns="http://www.w3.org/2000/svg">
  <defs><clipPath id="b${uid}"><path d="${shape}"/></clipPath>
  <linearGradient id="s${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${gloss ? 0.3 : 0.14}"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>
  <linearGradient id="g${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4c5c66"/><stop offset=".5" stop-color="#1a2226"/><stop offset="1" stop-color="#0f1517"/></linearGradient></defs>
  <ellipse cx="600" cy="540" rx="520" ry="17" fill="#000" opacity=".2"/>${under.join('')}
  <g transform="translate(0 ${lift})">
    ${top.join('')}
    <g clip-path="url(#b${uid})">
      <path d="${shape}" fill="${lower ?? base}"/><rect x="100" y="120" width="1000" height="222" fill="${upper ?? base}"/>
      ${roof ? `<rect x="100" y="120" width="1000" height="62" fill="${roof}"/>` : ''}
      ${decals.join('')}
      <rect x="100" y="150" width="1000" height="300" fill="url(#s${uid})"/>
      ${gloss ? '<path d="M120 306 L372 290 L1080 290 L1080 297 L372 298 L120 315 Z" fill="#fff" opacity=".34"/>' : ''}
      <path d="M120 344 H1080" stroke="#000" stroke-opacity=".16" stroke-width="3"/>
      <rect x="100" y="418" width="1000" height="30" fill="#202326"/>
    </g>
    <path d="M416 278 L482 189 Q487 184 495 184 L650 184 Q660 184 661 194 L668 278 Z" fill="url(#g${uid})"/>
    ${REAR_GLASS[body] ? `<path d="${REAR_GLASS[body]}" fill="url(#g${uid})"/>` : ''}
    <path d="M406 288 V418 M682 288 V418" stroke="#000" stroke-opacity=".32" stroke-width="3" fill="none"/>${seam}
    <rect x="618" y="304" width="42" height="9" rx="4" fill="#16181a" opacity=".85"/>
    <path d="M396 280 L396 254 Q396 248 403 248 L426 248 L418 280 Z" fill="#1b1e20"/>
    <rect x="121" y="326" width="22" height="32" rx="3" fill="#f7f1dc"/><rect x="1058" y="318" width="22" height="46" rx="3" fill="#b3202a"/>
    <path d="M102 392 L170 392 L178 446 L116 446 Q102 440 102 428 Z M1098 392 L1030 392 L1022 446 L1084 446 Q1098 440 1098 428 Z" fill="#33383b"/>
    ${[300, 880].map((x) => `<path d="M${x - 106} 448 L${x - 90} 376 Q${x - 85} 362 ${x - 70} 362 L${x + 70} 362 Q${x + 85} 362 ${x + 90} 376 L${x + 106} 448 Z" fill="#191b1d"/>`).join('')}
    ${parts.join('')}
  </g>
  ${wheel(300, w)}${wheel(880, w)}
</svg>`;
  return { svg, missing, guessed };
}
