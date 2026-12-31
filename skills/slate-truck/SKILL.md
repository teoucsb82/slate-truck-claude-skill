---
name: slate-truck
description: Use when someone wants to design, customize, price or compare a Slate truck or Slate SUV (Slate Auto's electric pickup) - "build me a Slate that looks like this" with a photo of another vehicle, a vibe such as "Prince inspired purple" or "retro California", "show me 4 options", or questions about Slate wraps, colors, lift kits, camper shells, accessories, prices or what fits together.
---

# Slate truck designer

Turn a photo, vibe or budget into builds someone can recreate in Slate's online editor. The catalog is local, so names, prices and ids come from the tool and never from memory.

Run commands with `node "<this skill's folder>/scripts/cli.mjs"`, written as `slate` below. If the `slate_*` MCP tools are available, they do the same things.

## Steps

1. **Read the request.** For a photo, write down the main body color as a hex value, any second color and where it sits, body shape, ride height, wheels, and each visible add-on. For a vibe, choose the color, stance and two or three parts that carry it.
2. **Find the color.** `slate colors --near "#1f6f4a"`. A distance under 10 is close, and over 25 is a different color. For two-tone, use `--product "Upper Partial Wrap"`, `"Lower Partial Wrap"` and `"Roof Partial Wrap"` in place of a full wrap.
3. **Find the parts.** `slate search camper shell`, `slate search lift`, `slate search --where "Lighting" --max 100`. Try another everyday word before deciding Slate doesn't sell something.
4. **Write the builds** to a temporary JSON file:
   ```json
   [{"title": "Topanga Hauler", "summary": "One sentence on why it fits the request.", "ids": ["EA003_GL_MANTIS_GREEN", "ACCMEU002"]}]
   ```
   Leave out the stock truck, wheels and tires. For an SUV, include `TB009-SUV` (squareback) or `TB009-Fastback`.
5. **Render.** `slate render builds.json --title "Green F-150 style" --open`. It checks Slate's rules first and lists what to fix if a build breaks one. Fix the ids and run it again.

## How many builds

- They gave a number: make that many.
- They asked for "a truck" or gave a photo: make one.
- They asked for ideas or options without a number: make three.

With more than one, make them differ in color, body or price, not just one accessory.

## The reply

Keep it short, in this order:

1. The preview file path.
2. For each build: title, total, and its numbered checklist from the render output.
3. For a photo, what Slate can't match, with the closest substitute.
4. Anything the output lists as having no price yet. Say it isn't in the total.
5. The catalog date from `slate info`, since prices change.

The drawing is a rough side view. Slate has no public way to load a custom build by link, so the checklist is how it gets into their editor.

## Other questions

| Question | Command |
|---|---|
| Will these fit together? What's the total? | `slate check <id...>` |
| What does this part need? | `slate item <id...>` |
| What does Slate suggest? | `slate packs purple`, then `slate packs purple-reign` |
| How current is this? | `slate info` |
