# Slate truck Claude skill

Design a [Slate truck](https://www.slate.auto) by telling Claude what you want. Paste a photo of a truck you like, or name a vibe. You get a drawing, real prices, and a checklist for building it in Slate's online editor.

It's free and open source. It runs inside the AI you already use: Claude Code, Codex, Gemini CLI, Cursor, GitHub Copilot and others.

![Four Slate truck designs: a lowered yellow pickup, a lifted green pickup with a camper shell, a purple fastback, and a red and cream pickup with a surfboard](docs/images/share.png)

> [!WARNING]
> **Use this at your own risk.** This is an unofficial fan project, not affiliated with or endorsed by Slate Auto. Prices, parts and compatibility can be wrong or out of date, and the drawings are rough. Check everything with Slate before you spend money. I'm not liable for what you order or install.

## Things you can say

- "Build me a Slate that looks like this" (with a photo of a lifted green F-150 and camper shell)
- "I want a Prince inspired purple truck. Show me 4 options."
- "Retro California, featuring red, under $27k"
- "Will the lowering kit work with all-terrain tires?"

## Get started

You need [Node.js](https://nodejs.org) 18.3 or later. In **Claude Code**, run these two lines in a terminal:

```
claude plugin marketplace add teoucsb82/slate-truck-claude-skill
claude plugin install slate-truck@slate-truck-claude-skill
```

Restart Claude, then describe your truck.

<details>
<summary>Codex, Gemini, Cursor, Copilot and others</summary>

| Your AI | Run this in a terminal |
|---|---|
| ChatGPT Codex | `npx skills add teoucsb82/slate-truck-claude-skill --skill slate-truck -g -a codex` |
| Gemini CLI | `npx skills add teoucsb82/slate-truck-claude-skill --skill slate-truck -g -a gemini-cli` |
| Cursor | `npx skills add teoucsb82/slate-truck-claude-skill --skill slate-truck -g -a cursor` |
| GitHub Copilot | `npx skills add teoucsb82/slate-truck-claude-skill --skill slate-truck -g -a github-copilot` |
| Something else | `npx skills add teoucsb82/slate-truck-claude-skill` |

`npx skills` is Vercel's tool. It needs a newer Node (22.20 or later) and [sends anonymous usage data](https://github.com/vercel-labs/skills#telemetry). I've only used this skill in Claude Code, so [tell me](https://github.com/teoucsb82/slate-truck-claude-skill/issues/new/choose) if another one breaks.

</details>

<details>
<summary>As an MCP server</summary>

For apps that use MCP servers instead of skills. You need one or the other, not both.

```
git clone https://github.com/teoucsb82/slate-truck-claude-skill
claude mcp add -s user slate-truck -- node "$PWD/slate-truck-claude-skill/skills/slate-truck/scripts/mcp.mjs"
```

In other apps, use `node` as the command and the full path to `mcp.mjs` as the argument.

</details>

## What it knows

- More than 1,400 options: wraps, decals, wheels, lighting, racks, camper shells, interior parts and all three body styles
- What each part needs and what it conflicts with, so it catches builds Slate's editor would reject
- Slate's own starter packs

The catalog comes with the skill and works offline. Every preview shows the date its prices were captured.

## What it can't do

- Load your build into Slate's editor. The checklist links to the right tab for each part, and you add them yourself.
- Draw everything. The preview is a side view, so printed graphics, grille plates and interior parts are listed but not drawn.
- Price parts Slate hasn't priced, such as the lift kit. Those are named and left out of the total.

## Help out

- **[Star this repo](https://github.com/teoucsb82/slate-truck-claude-skill).** It's free, and it's how other people find it.
- **Slate added a color or changed a price?** [Open an issue](https://github.com/teoucsb82/slate-truck-claude-skill/issues/new/choose).
- **Want to build on it?** Go ahead. It's MIT licensed, so fork it, change it, or use it in your own project.

<details>
<summary>Updating the catalog</summary>

Read [LEGAL.md](LEGAL.md) first. Then:

```
npm install
npm run collect
npm run build-data
npm test
git diff skills/slate-truck/data
```

Each option is on its own line, so the diff shows every new color and price change. `build-data` won't write anything if the page looks wrong. After changing `src/`, run `npm run build` too.

</details>

[MIT license](LICENSE) for the code and drawings, with no warranty. Slate's names and trademarks belong to Slate Auto. [Where the data comes from](LEGAL.md).
