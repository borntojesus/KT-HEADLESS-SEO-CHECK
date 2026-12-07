import type { HTMLElement } from "node-html-parser";

export interface LdBlocks {
  /** Parsed blocks, in document order. */
  blocks: unknown[];
  /** One entry per block that is not valid JSON. */
  invalid: { index: number; error: string; sample: string }[];
}

/** Every `<script type="application/ld+json">` on the page, parsed. */
export function extractJsonLd(root: HTMLElement): LdBlocks {
  const out: LdBlocks = { blocks: [], invalid: [] };
  root.querySelectorAll("script").forEach((s, i) => {
    const type = (s.getAttribute("type") ?? "").trim().toLowerCase();
    if (type !== "application/ld+json") return;
    const text = s.rawText.trim();
    try {
      out.blocks.push(JSON.parse(text));
    } catch (e) {
      out.invalid.push({ index: i, error: (e as Error).message, sample: text.slice(0, 120) });
    }
  });
  return out;
}
