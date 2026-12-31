// Maintainer only. Saves one page, Slate's store page, to raw/<date>/store.html.
// This is the only code here that contacts slate.auto. Read LEGAL.md first.

import { mkdirSync, writeFileSync } from 'node:fs';

const date = process.env.SNAPSHOT_DATE ?? new Date().toLocaleDateString('en-CA');
const response = await fetch('https://www.slate.auto/en/store?catalog=accessories');
if (!response.ok || response.headers.get('x-vercel-mitigated')) {
  throw new Error(`Stopping: Slate returned ${response.status}. Do not retry around a block.`);
}
mkdirSync(`raw/${date}`, { recursive: true });
writeFileSync(`raw/${date}/store.html`, await response.text());
console.log(`Saved raw/${date}/store.html. Next: npm run build-data`);
