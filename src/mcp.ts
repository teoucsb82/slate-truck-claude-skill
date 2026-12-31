// The same tools as the CLI, over MCP (stdio), for clients that don't run skills.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { check, colors, info, item, packs, search } from './catalog.js';
import { MAX_BUILDS, save } from './save.js';

const server = new McpServer({ name: 'slate-truck', version: '0.1.0' }, {
  instructions: 'Offline catalog of Slate Auto truck options. To design a truck: pick a color with slate_colors (use near for a color seen in a photo), find parts with slate_search, then call slate_render with every build. It checks Slate\'s rules, writes a preview page and returns a checklist. Use only ids these tools return. Unofficial; prices date from the capture shown by slate_info.',
});

const reply = (run: () => unknown) => {
  try {
    const value = run();
    return { content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value) }] };
  } catch (error) {
    return { content: [{ type: 'text' as const, text: error instanceof Error ? error.message : String(error) }], isError: true };
  }
};
const readOnly = { readOnlyHint: true, openWorldHint: false };
const max = z.number().positive().optional().describe('Highest price in dollars');
const limit = z.number().int().min(1).max(100).optional();
const ids = z.array(z.string()).min(1).max(60);

server.registerTool('slate_info', { description: 'Catalog date, counts and the sections of Slate\'s editor.', inputSchema: {}, annotations: readOnly }, async () => reply(info));
server.registerTool('slate_search', {
  description: 'Find parts by everyday words, such as "camper shell", "lift", "ladder rack" or "surfboard".',
  inputSchema: { query: z.string().optional(), where: z.string().optional().describe('Editor section, e.g. "Lighting"'), body: z.enum(['truck', 'squareback', 'fastback']).optional(), max, limit },
  annotations: readOnly,
}, async (args) => reply(() => search(args)));
server.registerTool('slate_colors', {
  description: 'Find wrap and decal colors. Pass near with a hex color to rank by closest match.',
  inputSchema: {
    near: z.string().optional().describe('e.g. "#2f5f94"'), family: z.string().optional().describe('e.g. "green"'), name: z.string().optional(),
    product: z.string().optional().describe('Default "Full Wrap". Also "Upper Partial Wrap", "Lower Partial Wrap", "Roof Partial Wrap", "Shoulder Decals", "Wheel Decals"'),
    finish: z.string().optional().describe('gloss, satin or matte'), max, limit,
  },
  annotations: readOnly,
}, async (args) => reply(() => colors(args)));
server.registerTool('slate_item', { description: 'Price, editor location, needs and conflicts for option ids.', inputSchema: { ids }, annotations: readOnly }, async (args) => reply(() => args.ids.map(item)));
server.registerTool('slate_packs', { description: 'Slate\'s own starter packs. Pass a slug to see every part in one.', inputSchema: { query: z.string().optional() }, annotations: readOnly }, async (args) => reply(() => packs(args.query)));
server.registerTool('slate_check', { description: 'Check one build against Slate\'s rules and total it.', inputSchema: { ids }, annotations: readOnly }, async (args) => reply(() => check(args.ids)));
server.registerTool('slate_render', {
  description: 'Check builds, write an HTML preview page with a drawing and checklist for each, and return the file path and checklists. Writes nothing if a build breaks a rule.',
  inputSchema: {
    heading: z.string().max(100).optional(),
    builds: z.array(z.object({ title: z.string().max(60), summary: z.string().max(300), ids })).min(1).max(MAX_BUILDS),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
}, async (args) => reply(() => {
  const { file, checklists } = save(args.builds, args.heading);
  return `${checklists.join('\n\n')}\n\nPreview: ${file}`;
}));

await server.connect(new StdioServerTransport());
