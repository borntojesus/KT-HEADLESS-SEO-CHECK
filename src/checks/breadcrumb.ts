import { parse, type HTMLElement } from "node-html-parser";
import type { Check, Context } from "../context.js";
import { bodyText } from "../fetch.js";
import { extractJsonLd } from "../jsonld.js";
import { topNodes, typesOf } from "../rules/jsonld-validate.js";
import type { Issue } from "../types.js";

function issue(id: string, level: Issue["level"], url: string, message: string, detail?: unknown): Issue {
  return { check: "breadcrumb", id, level, url, message, detail };
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** The visible breadcrumb trail: an element labelled or classed "breadcrumb", or microdata BreadcrumbList. */
export function findVisibleBreadcrumb(root: HTMLElement): HTMLElement | null {
  for (const el of root.querySelectorAll("nav, ol, ul, div")) {
    const label = `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("class") ?? ""} ${el.getAttribute("id") ?? ""}`;
    if (/breadcrumb/i.test(label) || /BreadcrumbList/.test(el.getAttribute("itemtype") ?? "")) return el;
  }
  return null;
}

/** Crumb names of the visible trail: list items when there are any, else links. */
export function visibleCrumbs(el: HTMLElement): string[] {
  const items = el.querySelectorAll("li");
  const parts = (items.length > 0 ? items : el.querySelectorAll("a")).map((n) => norm(n.text)).filter(Boolean);
  return parts;
}

type Obj = Record<string, unknown>;

/**
 * Breadcrumbs: a visible trail should come with BreadcrumbList JSON-LD, the JSON-LD names
 * should match what the visitor sees, and the markup should describe a visible trail.
 */
export const breadcrumb: Check = async (ctx: Context) => {
  const out: Issue[] = [];
  await Promise.all(
    ctx.pages.map(async (page) => {
      const chain = await ctx.fetcher.chain(page.url);
      if (chain.status !== 200 || chain.error) return;
      const res = chain.final;
      if (!/html/i.test(res.headers["content-type"] ?? "html")) return;
      const root = parse(bodyText(res));
      const visible = findVisibleBreadcrumb(root);
      const lists = topNodes(extractJsonLd(root).blocks).filter((n) => typesOf(n).includes("BreadcrumbList"));

      if (visible && lists.length === 0) {
        out.push(issue("breadcrumb-jsonld-missing", "warn", page.url, "A visible breadcrumb trail without BreadcrumbList JSON-LD"));
        return;
      }
      if (!visible && lists.length > 0) {
        out.push(issue("breadcrumb-not-visible", "info", page.url, "BreadcrumbList JSON-LD with no visible breadcrumb trail in the raw HTML; markup should describe what the visitor sees"));
        return;
      }
      if (!visible) return;

      const seen = visibleCrumbs(visible);
      const joined = seen.join(" | ");
      for (const list of lists) {
        const items = Array.isArray(list["itemListElement"]) ? (list["itemListElement"] as Obj[]) : [];
        const names = items.map((it) => norm(String(it["name"] ?? (it["item"] as Obj | undefined)?.["name"] ?? "")));
        const missing = names.filter((n) => n && !seen.includes(n) && !joined.includes(n));
        if (missing.length > 0) {
          out.push(
            issue("breadcrumb-name-mismatch", "warn", page.url, `BreadcrumbList names not in the visible trail: ${missing.join(", ")}`, { jsonld: names, visible: seen }),
          );
        }
      }
    }),
  );
  return out;
};
