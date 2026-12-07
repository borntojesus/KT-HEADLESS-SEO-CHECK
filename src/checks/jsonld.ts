import { parse } from "node-html-parser";
import type { Check, Context } from "../context.js";
import { bodyText } from "../fetch.js";
import { extractJsonLd } from "../jsonld.js";
import { indexIds, topNodes, typesOf, validateJsonLd } from "../rules/jsonld-validate.js";
import type { Issue } from "../types.js";

function issue(id: string, level: Issue["level"], url: string, message: string, detail?: unknown): Issue {
  return { check: "jsonld", id, level, url, message, detail };
}

const isHome = (url: string) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, "") === "";
  } catch {
    return false;
  }
};

/**
 * Structured data per page: present, parseable, valid for its type against the rule table
 * (required and recommended properties, absolute URLs, ISO dates, Tier C types, references).
 * FAQPage only ever gets an info note: it has no rich result since 2026-05-07.
 */
export const jsonld: Check = async (ctx: Context) => {
  const out: Issue[] = [];
  const definedIds = new Set<string>();
  const dangling: { url: string; ref: string; message: string }[] = [];

  await Promise.all(
    ctx.pages.map(async (page) => {
      const chain = await ctx.fetcher.chain(page.url);
      if (chain.status !== 200 || chain.error) return;
      const res = chain.final;
      if (!/html/i.test(res.headers["content-type"] ?? "html")) return;
      const { blocks, invalid } = extractJsonLd(parse(bodyText(res)));

      for (const bad of invalid) {
        out.push(issue("jsonld-invalid-json", "error", page.url, `JSON-LD block ${bad.index + 1} is not valid JSON: ${bad.error}`, bad));
      }
      if (blocks.length === 0) {
        if (invalid.length === 0) out.push(issue("jsonld-missing", "warn", page.url, "No JSON-LD on the page (raw HTML, without JS)"));
        return;
      }

      const nodes = topNodes(blocks);
      for (const id of indexIds(nodes).keys()) definedIds.add(id);
      for (const i of validateJsonLd(blocks)) {
        if (i.id === "jsonld-dangling-ref" && i.ref) {
          dangling.push({ url: page.url, ref: i.ref, message: i.message });
          continue;
        }
        out.push(issue(i.id, i.level, page.url, i.message, i.type || i.path ? { type: i.type, path: i.path } : undefined));
      }

      if (isHome(page.url)) {
        const types = new Set(nodes.flatMap(typesOf));
        const hasOrg = [...types].some((t) => t === "Organization" || t === "Person" || /Business$|Organization$/.test(t));
        if (!hasOrg || !types.has("WebSite")) {
          const missing = [!hasOrg && "Organization", !types.has("WebSite") && "WebSite"].filter(Boolean).join(" and ");
          out.push(issue("jsonld-home-entities", "info", page.url, `The home page has no ${missing} node; define the site entities once there with stable @id`));
        }
      }
    }),
  );

  // A reference is fine when any audited page defines it (site entities usually live on the home page).
  for (const d of dangling) {
    if (!definedIds.has(d.ref)) out.push(issue("jsonld-dangling-ref", "warn", d.url, d.message, { ref: d.ref }));
  }
  return out;
};
