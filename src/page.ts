// Turns builds into a checklist and a single self-contained HTML page.

import { catalog, categoryOf, check, dollars, find, nameOf, paint, stockParts } from './catalog.js';
import { drawTruck } from './preview.js';

export interface Build { title: string; summary: string; ids: string[] }

const STORE = 'https://www.slate.auto/en/store?catalog=accessories';
// Order of tabs in Slate's editor, so the list reads top to bottom as you click through.
const TABS = ['Style', 'Wraps', 'Decal', 'Lighting', 'Roof Racks', 'Utility', 'Appearance', 'Wheels & Suspension', 'Off-Vehicle', 'Audio', 'Tech', 'Slatelets'];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function resolve(build: Build) {
  const picked = [...new Set(build.ids)];
  // The body is step one even when it's the stock truck.
  const ids = [...stockParts(picked).filter((id) => categoryOf(id) === 'body_type'), ...picked];
  const steps = ids.map((id) => {
    const { product, option } = find(id)!;
    const where = product.where[0] ?? 'Not shown in the editor; may be added automatically';
    return { id, name: nameOf(id), where, tab: where.split(' › ')[1] ?? '', price: option.price, link: product.url, hex: paint(option)?.hex ?? null };
  });
  const order = (tab: string) => (TABS.includes(tab) ? TABS.indexOf(tab) : TABS.length);
  steps.sort((a, b) => Number(b.where.startsWith('Exterior')) - Number(a.where.startsWith('Exterior')) || order(a.tab) - order(b.tab));
  return { ...build, ids, steps, total: steps.reduce((sum, s) => sum + (s.price ?? 0), 0), unpriced: steps.filter((s) => s.price === null).map((s) => s.name) };
}

/** Problems across all builds; nothing should be rendered until this is empty. */
export const problemsIn = (builds: Build[]) => builds.flatMap((b) => check(b.ids).problems.map((p) => `${b.title}: ${p}`));

export function checklist(build: Build): string {
  const r = resolve(build);
  return [
    `${r.title}: ${dollars(r.total)}`,
    ...r.steps.map((s, i) => `${i + 1}. ${s.where}: ${s.name}, ${dollars(s.price)}`),
    ...(r.unpriced.length ? [`Not in the total (Slate lists no price yet): ${r.unpriced.join(', ')}`] : []),
  ].join('\n');
}

function card(build: Build, index: number): string {
  const r = resolve(build);
  const art = drawTruck(r.ids, String(index));
  const swatches = r.steps.filter((s) => s.hex && find(s.id)!.option.color && !/^(wheel|side_step)$/.test(categoryOf(s.id)));
  return `<article>
  <div class="art" aria-label="Rough preview of ${esc(r.title)}">${art.svg}</div>
  <div class="pad">
    <h2>${esc(r.title)}</h2><p>${esc(r.summary)}</p>
    ${swatches.length ? `<ul class="chips">${swatches.map((s) => `<li><i style="background:${s.hex}"></i>${esc(/\(([^)]+)\)$/.exec(s.name)?.[1] ?? s.name)}</li>`).join('')}</ul>` : ''}
    <div class="total"><strong>${dollars(r.total)}</strong><span>before tax, fees and installation</span></div>
    ${r.unpriced.length ? `<p class="note">Not in the total, because Slate lists no price yet: ${esc(r.unpriced.join(', '))}.</p>` : ''}
    <h3>Build it in Slate's editor</h3>
    <ol>${r.steps.map((s) => `<li><label><input type="checkbox"><span><b>${esc(s.name)}</b><small>${s.link ? `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.where)}</a>` : esc(s.where)}</small></span><em>${s.price === null ? 'no price yet' : dollars(s.price)}</em></label></li>`).join('')}</ol>
    ${art.missing.length ? `<p class="note">In the list but not in the drawing: ${esc(art.missing.join(', '))}.</p>` : ''}
    ${art.guessed.length ? `<p class="note">Color is a guess, since Slate publishes no exact value: ${esc(art.guessed.join(', '))}.</p>` : ''}
    <button type="button" data-copy="${esc(checklist(build))}">Copy checklist</button>
  </div></article>`;
}

export function renderPage(builds: Build[], heading = 'Your Slate builds'): string {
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
</style></head><body><main><h1>${esc(heading)}</h1><div class="grid">${builds.map(card).join('')}</div>
<footer><p>Rough drawings for picking a direction. See the real thing in <a href="${STORE}" target="_blank" rel="noopener">Slate's editor</a>. Prices were captured on ${catalog.captured_on} and may have changed.</p><p>Unofficial fan project, not affiliated with or endorsed by Slate Auto. Use at your own risk: check every part, price and fit with Slate before you buy.</p><p>Free and open source. If it helped, <a href="https://github.com/teoucsb82/slate-truck-claude-skill" target="_blank" rel="noopener">star it on GitHub</a> so other people can find it.</p></footer></main>
<script>document.addEventListener('click',async e=>{const b=e.target.closest('[data-copy]');if(!b)return;try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='Copied'}catch{b.textContent='Copy failed'}setTimeout(()=>b.textContent='Copy checklist',1500)})</script>
</body></html>`;
}
