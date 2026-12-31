import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve as absolute } from 'node:path';

import { checklist, problemsIn, renderPage, type Build } from './page.js';

export const MAX_BUILDS = 8;

function validate(input: unknown): Build[] {
  const list = Array.isArray(input) ? input : [input];
  if (!list.length || list.length > MAX_BUILDS) throw new Error(`Give 1 to ${MAX_BUILDS} builds.`);
  for (const b of list) {
    if (!b || typeof b.title !== 'string' || typeof b.summary !== 'string' || !Array.isArray(b.ids) || !b.ids.length) {
      throw new Error('Each build needs {"title": "...", "summary": "...", "ids": ["..."]}.');
    }
  }
  return list as Build[];
}

/** Checks every build, then writes one page. Throws with the problems if any build breaks a rule. */
export function save(input: unknown, heading?: string, out?: string): { file: string; checklists: string[] } {
  const builds = validate(input);
  const problems = problemsIn(builds);
  if (problems.length) throw new Error(`Nothing written. Fix these first:\n- ${problems.join('\n- ')}`);
  const file = absolute(out ?? join(tmpdir(), 'slate-truck', `builds-${Date.now()}.html`));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderPage(builds, heading));
  return { file, checklists: builds.map(checklist) };
}
