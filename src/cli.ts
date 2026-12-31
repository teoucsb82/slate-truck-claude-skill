import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { check, colors, info, item, packs, search } from './catalog.js';
import { save } from './save.js';

const HELP = `slate <command>
  info                                  catalog date, counts and editor sections
  search [words] [--where "Lighting"] [--body truck|squareback|fastback] [--max 300]
  colors [--near "#2f5f94"] [--family blue] [--name sky] [--product "Full Wrap"] [--finish satin] [--max 600]
  item <id...>                          price, location, needs and conflicts
  packs [words | slug]                  Slate's own starter packs
  check <id...>                         rule problems and total
  render <builds.json | -> [--title "..."] [--out page.html] [--open]
All commands take --limit where a list is returned.`;

const { values: v, positionals: [command, ...rest] } = parseArgs({
  allowPositionals: true,
  options: {
    where: { type: 'string' }, body: { type: 'string' }, max: { type: 'string' }, limit: { type: 'string' }, near: { type: 'string' },
    family: { type: 'string' }, name: { type: 'string' }, product: { type: 'string' }, finish: { type: 'string' },
    title: { type: 'string' }, out: { type: 'string' }, open: { type: 'boolean' },
  },
});
const number = (value?: string) => {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`"${value}" is not a number.`);
  return n;
};
const print = (value: unknown) => console.log(JSON.stringify(value, null, 1));

try {
  const range = { max: number(v.max), limit: number(v.limit) };
  if (command === 'info') print(info());
  else if (command === 'search') print(search({ query: rest.join(' '), where: v.where, body: v.body, ...range }));
  else if (command === 'colors') print(colors({ near: v.near, family: v.family, name: v.name, product: v.product, finish: v.finish, ...range }));
  else if (command === 'item' && rest.length) print(rest.map(item));
  else if (command === 'packs') print(packs(rest.join(' ') || undefined));
  else if (command === 'check' && rest.length) print(check(rest));
  else if (command === 'render' && rest[0]) {
    const { file, checklists } = save(JSON.parse(readFileSync(rest[0] === '-' ? 0 : rest[0], 'utf8')), v.title, v.out);
    console.log(`${checklists.join('\n\n')}\n\nPreview: ${file}`);
    if (v.open) {
      const [opener, args] = process.platform === 'darwin' ? ['open', [file]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', file]] : ['xdg-open', [file]];
      spawn(opener as string, args as string[], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
    }
  } else {
    console.log(HELP);
    if (command) process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
