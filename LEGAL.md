# Legal

This is an unofficial fan project. It is not affiliated with or endorsed by Slate Auto. "Slate" is used only to name the vehicle this tool is for.

## What's in this repo

- Facts about Slate's catalog: names, SKUs, prices, colors and compatibility rules.
- Original drawings. There are no Slate photos, renders, logos or product descriptions.

## Slate's terms

[Slate's website terms](https://www.slate.auto/en/terms) restrict automated access, copying, and links to pages other than the homepage, unless Slate gives permission.

The maintainer reports having written approval from Slate for collecting and publishing the catalog data and for linking to the editor.

**Approval reference:** TODO before publishing. Add the date, the Slate contact, and where the approval is kept.

If the approval is withdrawn or turns out to be narrower, stop running `scripts/collect.ts` and remove `skills/slate-truck/data/`.

## How the data is collected

`scripts/collect.ts` is the only code that contacts slate.auto. The maintainer runs it by hand. It makes one request for one page, sends nothing else, and stops if Slate refuses. The skill itself works offline.
