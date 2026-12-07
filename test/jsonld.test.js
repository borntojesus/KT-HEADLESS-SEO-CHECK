import { test } from "node:test";
import assert from "node:assert/strict";
import { jsonld } from "../dist/checks/jsonld.js";
import { breadcrumb } from "../dist/checks/breadcrumb.js";
import { validateJsonLd } from "../dist/rules/jsonld-validate.js";
import { TYPE_RULES, ruleFor } from "../dist/rules/jsonld-rules.js";
import { startServer, makeCtx, ids } from "./helpers/fixture-server-a.js";

const ld = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const page = (head, body = "<h1>x</h1>") => `<html><head>${head}</head><body>${body}</body></html>`;
const ctxGraph = (...nodes) => ({ "@context": "https://schema.org", "@graph": nodes });

test("rule table: unique ids, FAQ dead, Business subtypes map to local-business", () => {
  assert.equal(new Set(TYPE_RULES.map((r) => r.id)).size, TYPE_RULES.length);
  assert.equal(TYPE_RULES.find((r) => r.id === "faq").google, "dead");
  assert.equal(ruleFor("FurnitureBusiness")?.id, "local-business");
  assert.equal(ruleFor("Thing"), undefined);
});

test("validator: required, dates, urls, Tier C, FAQ info only", () => {
  const issues = validateJsonLd(
    ctxGraph(
      { "@type": "Product", name: "x" },
      { "@type": "Article", headline: "h", datePublished: "7 Dec 2026", image: "/a.png" },
      { "@type": "HowTo", name: "h" },
      { "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "q", acceptedAnswer: { "@type": "Answer", text: "a" } }] },
    ),
  );
  const got = new Set(issues.map((i) => i.id));
  for (const id of ["jsonld-required-missing", "jsonld-bad-date", "jsonld-relative-url", "jsonld-deprecated-type", "jsonld-faq-no-rich-result"]) {
    assert.ok(got.has(id), id);
  }
  const faq = issues.filter((i) => i.type === "FAQPage");
  assert.ok(faq.every((i) => i.level !== "error" && i.level !== "warn"), "FAQ never warns or errors when complete");
});

test("jsonld check: missing, invalid, valid, home entities, cross-page refs", async () => {
  const s = await startServer((b) => ({
    "/": page(ld(ctxGraph({ "@type": "Organization", "@id": `${b}/#org`, name: "A", url: `${b}/` }))),
    "/none": page(""),
    "/broken": page(`<script type="application/ld+json">{"@type": "Thing",}</script>`),
    "/ok": page(ld(ctxGraph({ "@type": "Article", headline: "h", publisher: { "@id": `${b}/#org` } }))),
    "/dangling": page(ld(ctxGraph({ "@type": "Article", headline: "h", publisher: { "@id": `${b}/#nobody` } }))),
    "/faq": page(ld(ctxGraph({ "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "q", acceptedAnswer: { "@type": "Answer", text: "a" } }] }))),
  }));
  try {
    const issues = await jsonld(makeCtx(s.base, ["/", "/none", "/broken", "/ok", "/dangling", "/faq"]));
    const at = (p, lv) => ids(issues.filter((i) => i.url === s.base + p && (!lv || lv.includes(i.level))));
    assert.deepEqual(at("/none"), ["jsonld-missing"]);
    assert.deepEqual(at("/broken"), ["jsonld-invalid-json"]);
    assert.deepEqual(at("/ok", ["error", "warn"]), [], "a ref defined on the home page is fine");
    assert.deepEqual(at("/dangling", ["error", "warn"]), ["jsonld-dangling-ref"]);
    assert.deepEqual(at("/faq", ["error", "warn"]), []);
    assert.ok(at("/faq").includes("jsonld-faq-no-rich-result"));
    assert.deepEqual(at("/", ["info"]).filter((i) => i === "jsonld-home-entities"), ["jsonld-home-entities"], "home has no WebSite");
    assert.equal(issues.every((i) => i.check === "jsonld"), true);
  } finally {
    await s.close();
  }
});

test("breadcrumb check: missing markup, not visible, name mismatch, match", async () => {
  const trail = (...names) =>
    `<nav aria-label="Breadcrumb"><ol>${names.map((n) => `<li><a href="/${n}">${n}</a></li>`).join("")}</ol></nav>`;
  const list = (b, ...names) =>
    ld(ctxGraph({ "@type": "BreadcrumbList", itemListElement: names.map((n, i) => ({ "@type": "ListItem", position: i + 1, name: n, item: `${b}/${n}` })) }));
  const s = await startServer((b) => ({
    "/no-markup": page("", trail("Home", "Docs")),
    "/hidden": page(list(b, "Home", "Docs")),
    "/mismatch": page(list(b, "Home", "Guides"), trail("Home", "Docs")),
    "/match": page(list(b, "Home", "Docs"), trail("Home", "Docs")),
    "/class": page(list(b, "Home"), `<div class="breadcrumbs"><a href="/">Home</a></div>`),
    "/plain": page(""),
  }));
  try {
    const issues = await breadcrumb(makeCtx(s.base, ["/no-markup", "/hidden", "/mismatch", "/match", "/class", "/plain"]));
    const at = (p) => ids(issues.filter((i) => i.url === s.base + p));
    assert.deepEqual(at("/no-markup"), ["breadcrumb-jsonld-missing"]);
    assert.deepEqual(at("/hidden"), ["breadcrumb-not-visible"]);
    assert.deepEqual(at("/mismatch"), ["breadcrumb-name-mismatch"]);
    assert.deepEqual(at("/match"), []);
    assert.deepEqual(at("/class"), []);
    assert.deepEqual(at("/plain"), []);
  } finally {
    await s.close();
  }
});
