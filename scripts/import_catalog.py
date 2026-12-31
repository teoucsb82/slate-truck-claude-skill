#!/usr/bin/env python3
"""Turn a saved copy of Slate's store page into data/catalog.json. Makes no network requests.

Usage: python3 scripts/import_catalog.py store.html YYYY-MM-DD

Keeps facts only (names, SKUs, prices, colors, compatibility). Drops images and marketing copy.
"""
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "catalog.json"
MIN_ITEMS = 1000  # a much smaller result means the page format changed


def clean(value):
    return None if value in ("$undefined", "") else value


def page_data(html):
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)', html, re.S)
    return "".join(json.loads(f'"{c}"') for c in chunks)


def color(rec):
    """Return (hex, source). 'render' colors come from the 3D paint settings, so they are approximate."""
    if clean(rec.get("variantColorHex")):
        return rec["variantColorHex"].lower(), "swatch"
    m = re.search(r"__D\((\d+):(\d+):(\d+)\)", " ".join(rec.get("prcodes") or []))
    return ("#%02x%02x%02x" % tuple(map(int, m.groups())), "render") if m else (None, None)


def item(rec):
    hex_, source = color(rec)
    out = {
        "id": clean(rec.get("id")) or clean(rec.get("configuratorId")),
        "sku": clean(rec.get("sku")),
        "name": clean(rec.get("name")),
        "variant": clean(rec.get("variantLabel")),
        "group": clean(rec.get("accessoryGroup")),
        "category": clean(rec.get("category")),
        "price_cents": clean(rec.get("priceCents")),
        "sellable": rec.get("isSellable") is True,
        "enabled": rec.get("enabled") is True,
        "body_style": clean(rec.get("bodyStyle")),
        "finish": clean(rec.get("wrapFinishLabel")) or clean(rec.get("decalFinish")),
        "color_family": clean(rec.get("colorFamilyLabel")),
        "color_hex": hex_,
        "color_source": source,
        "maker": clean(rec.get("makerBrand")),
        "difficulty": clean(rec.get("difficulty")),
        "incompatible_with": sorted(clean(rec.get("incompatibleWith")) or []),
        "requires": sorted(clean(rec.get("requires")) or []),
        "requires_any_of": clean(rec.get("requiresAnyOf")) or [],
    }
    return {k: v for k, v in out.items() if v is not None and v != []}


def main(src, date):
    text = page_data(Path(src).read_text(encoding="utf-8"))
    dec = json.JSONDecoder()
    items = {}
    for m in re.finditer(r'\{"giftProductSkus"', text):
        rec = dec.raw_decode(text, m.start())[0]
        i = item(rec)
        k = (i.get("id") or "", i.get("sku") or "")
        # The page repeats items in a second, thinner form without "id". Prefer the full one.
        if k not in items or clean(rec.get("id")):
            items[k] = i
    if len(items) < MIN_ITEMS:
        sys.exit(f"Only {len(items)} items found. Page format probably changed; catalog not written.")

    key = '"starterPackSection":'
    section = dec.raw_decode(text, text.index(key) + len(key))[0]
    packs = {}
    for group in section["groups"]:
        for p in group["packs"]:
            pack = packs.setdefault(p["slug"], {
                "slug": p["slug"], "name": p["name"], "groups": [], "item_ids": p["accessoryIds"],
                "custom_wrap": clean(p.get("customWrapConfig")),
                "custom_wrap_finish": clean(p.get("customWrapFinish")),
            })
            pack["groups"].append(group["label"].strip())

    rows = [items[k] for k in sorted(items)]
    plist = [{k: v for k, v in packs[s].items() if v is not None} for s in sorted(packs)]
    line = lambda o: "    " + json.dumps(o, ensure_ascii=False)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(
        '{\n  "schema_version": 1,\n'
        f'  "captured_on": "{date}",\n  "source": "https://www.slate.auto/en/store",\n  "currency": "USD",\n'
        '  "items": [\n' + ",\n".join(map(line, rows)) + '\n  ],\n'
        '  "starter_packs": [\n' + ",\n".join(map(line, plist)) + "\n  ]\n}\n", encoding="utf-8")
    print(f"{len(rows)} items, {len(plist)} starter packs -> {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
