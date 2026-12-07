/**
 * JSON-LD validator, mirrored from @kt/seo-kit (packages/seo-kit/src/validate.ts). Same issue
 * ids in both. Only change here: dangling references carry `ref`, so the check can drop refs
 * defined on another audited page (the home page Organization, for example).
 */
import type { Level } from "../types.js";
import { ruleFor, TIER_C_TYPES } from "./jsonld-rules.js";

export interface LdIssue {
  id: string;
  level: Level;
  message: string;
  type?: string;
  path?: string;
  ref?: string;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isRefOnly = (v: Obj) => typeof v["@id"] === "string" && Object.keys(v).length === 1;

const URL_KEYS = new Set(["url", "item", "logo", "image", "thumbnailUrl", "contentUrl", "embedUrl", "sameAs", "mainEntityOfPage", "@id"]);
const DATE_KEYS = new Set(["datePublished", "dateModified", "dateCreated", "uploadDate", "startDate", "endDate", "datePosted", "validThrough", "priceValidUntil"]);
const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/** Top-level nodes of whatever was emitted: a node, a node with @context, a @graph, or an array of those. */
export function topNodes(data: unknown): Obj[] {
  if (Array.isArray(data)) return data.flatMap(topNodes);
  if (!isObj(data)) return [];
  if (Array.isArray(data["@graph"])) return (data["@graph"] as unknown[]).filter(isObj);
  return [data];
}

export function typesOf(n: Obj): string[] {
  const t = n["@type"];
  return Array.isArray(t) ? t.map(String) : typeof t === "string" ? [t] : [];
}

/** Every node with an @id anywhere in the data, keyed by id (the most complete one wins). */
export function indexIds(nodes: Obj[]): Map<string, Obj> {
  const idx = new Map<string, Obj>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!isObj(v)) return;
    const id = v["@id"];
    if (typeof id === "string" && !isRefOnly(v)) {
      const prev = idx.get(id);
      if (!prev || Object.keys(v).length > Object.keys(prev).length) idx.set(id, v);
    }
    Object.values(v).forEach(walk);
  };
  nodes.forEach(walk);
  return idx;
}

const present = (v: unknown) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);

/** True when the dotted path is present on the node (all array elements, refs resolved). */
export function hasPath(node: Obj, path: string, idx: Map<string, Obj> = new Map()): boolean {
  return path.split("|").some((alt) => walkPath(node, alt.split("."), idx));
}

function walkPath(value: unknown, keys: string[], idx: Map<string, Obj>): boolean {
  if (keys.length === 0) return present(value);
  if (Array.isArray(value)) return value.length > 0 && value.every((v) => walkPath(v, keys, idx));
  if (!isObj(value)) return false;
  const node = isRefOnly(value) ? idx.get(value["@id"] as string) : value;
  if (!node) return keys.length === 0;
  return walkPath(node[keys[0]!], keys.slice(1), idx);
}

function checkValues(n: Obj, type: string, out: LdIssue[]) {
  const visit = (v: unknown, key: string, path: string) => {
    if (Array.isArray(v)) return v.forEach((x, i) => visit(x, key, `${path}[${i}]`));
    if (isObj(v)) {
      for (const [k, x] of Object.entries(v)) if (k !== "@context") visit(x, k, path ? `${path}.${k}` : k);
      return;
    }
    if (typeof v !== "string") return;
    if (URL_KEYS.has(key) && !/^https?:\/\//.test(v) && !(key === "@id" && v.startsWith("_:"))) {
      out.push({ id: "jsonld-relative-url", level: "warn", type, path, message: `${type}.${path} is not an absolute URL ("${v}")` });
    }
    if (DATE_KEYS.has(key) && !ISO.test(v)) {
      out.push({ id: "jsonld-bad-date", level: "warn", type, path, message: `${type}.${path} is not an ISO 8601 date ("${v}")` });
    }
  };
  visit(n, "", "");
}

/** Validate one emitted JSON-LD block (or several). */
export function validateJsonLd(data: unknown): LdIssue[] {
  const out: LdIssue[] = [];
  const blocks = Array.isArray(data) ? data : [data];
  for (const b of blocks) {
    if (isObj(b) && b["@context"] !== undefined && !/^https?:\/\/schema\.org\/?$/.test(String(b["@context"]))) {
      out.push({ id: "jsonld-bad-context", level: "error", message: `@context is "${String(b["@context"])}", expected https://schema.org` });
    }
    if (isObj(b) && b["@context"] === undefined) {
      out.push({ id: "jsonld-bad-context", level: "error", message: "@context is missing" });
    }
  }
  const nodes = topNodes(data);
  const idx = indexIds(nodes);

  const orgs = nodes.filter((n) => typesOf(n).some((t) => t === "Organization"));
  const orgIds = new Set(orgs.map((o) => o["@id"] ?? JSON.stringify(o)));
  if (orgIds.size > 1) {
    out.push({ id: "jsonld-duplicate-organization", level: "warn", message: `${orgIds.size} different Organization nodes on one page; give the site one Organization with a stable @id` });
  }

  for (const n of nodes) {
    const types = typesOf(n);
    if (types.length === 0) {
      if (!isRefOnly(n)) out.push({ id: "jsonld-no-type", level: "error", message: "A JSON-LD node has no @type" });
      continue;
    }
    const type = types[0]!;
    for (const t of types) {
      if (TIER_C_TYPES[t]) out.push({ id: "jsonld-deprecated-type", level: "warn", type: t, message: `${t}: ${TIER_C_TYPES[t]}` });
    }
    if (types.includes("FAQPage")) {
      out.push({ id: "jsonld-faq-no-rich-result", level: "info", type: "FAQPage", message: "FAQPage has no Google rich result since 2026-05-07; keep it for entity and AI use only" });
    }
    const pa = n["potentialAction"];
    if (types.includes("WebSite") && JSON.stringify(pa ?? "").includes("SearchAction")) {
      out.push({ id: "jsonld-searchaction", level: "info", type, message: "WebSite SearchAction earns nothing since the sitelinks search box went away (2024-11)" });
    }
    const rule = types.map(ruleFor).find(Boolean);
    if (rule) {
      for (const p of rule.required) {
        if (!hasPath(n, p, idx)) out.push({ id: "jsonld-required-missing", level: "error", type, path: p, message: `${type} is missing required ${p}` });
      }
      for (const p of rule.recommended) {
        if (!hasPath(n, p, idx)) out.push({ id: "jsonld-recommended-missing", level: "info", type, path: p, message: `${type} has no recommended ${p}` });
      }
    }
    if (types.includes("BreadcrumbList")) out.push(...breadcrumbIssues(n));
    checkValues(n, type, out);
  }

  // References that point at nothing in this page's data.
  const walkRefs = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walkRefs);
    if (!isObj(v)) return;
    if (isRefOnly(v) && !idx.has(v["@id"] as string)) {
      out.push({ id: "jsonld-dangling-ref", level: "warn", ref: v["@id"] as string, message: `@id ${String(v["@id"])} is referenced but not defined on the page` });
    }
    Object.values(v).forEach(walkRefs);
  };
  nodes.forEach((n) => Object.values(n).forEach(walkRefs));
  return out;
}

/** Positions 1..n in order; every crumb but the last links somewhere. */
export function breadcrumbIssues(n: Obj): LdIssue[] {
  const out: LdIssue[] = [];
  const items = Array.isArray(n["itemListElement"]) ? (n["itemListElement"] as Obj[]) : [];
  items.forEach((it, i) => {
    if (Number(it["position"]) !== i + 1) {
      out.push({ id: "jsonld-breadcrumb-position", level: "error", type: "BreadcrumbList", message: `Breadcrumb ${i + 1} has position ${String(it["position"])}, expected ${i + 1}` });
    }
    const item = it["item"];
    const href = isObj(item) ? item["@id"] : item;
    if (i < items.length - 1 && !present(href)) {
      out.push({ id: "jsonld-breadcrumb-no-item", level: "error", type: "BreadcrumbList", message: `Breadcrumb ${i + 1} (${String(it["name"])}) has no item URL; only the last crumb may omit it` });
    }
  });
  return out;
}

export const errorsOf = (issues: LdIssue[]) => issues.filter((i) => i.level === "error");
