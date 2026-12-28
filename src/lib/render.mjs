// Pure rendering functions: no Node APIs, so the exact same code runs in the
// static build and in the CMS live preview (browser).
//
// ctx = {
//   site, lang, defaultLang, ui,                       // settings + UI dictionary for ctx.lang
//   pages: Map<path, page>,                            // every page object
//   url(path, lang?) -> site-relative href              // honours language prefix + urlStyle
//   abs(href) -> absolute URL
//   tr(path, lang?) -> translation object | null
//   children(path) -> [paths] sorted
//   image(src) -> { w, h, name, ext, widths:[…] } | null
//   fileSize(href) -> bytes | null
//   docInfo(href) -> { pages, thumb } | null
// }

import { renderPerfChart, perfChartEmpty } from "./perfchart.mjs";

export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const stripTags = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const fmtSize = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1e3)) + " kB");
// Shown the Swedish way on the Swedish site and internationally (+46 ...) in every other language
export const phoneText = (ctx, v) => {
  const raw = String(v == null ? "" : v).trim();
  if (!ctx || !ctx.lang || ctx.lang === ctx.defaultLang || raw.startsWith("+") || !raw.startsWith("0")) return raw;
  return raw.replace(/^0\s*/, "+46 ").replace("-", " ");
};
export const telHref = (v) => {
  const d = String(v).replace(/[^\d+]/g, "");
  return "tel:" + (d.startsWith("+") ? d : d.startsWith("0") ? "+46" + d.slice(1) : d);
};
// ---------- edit mode (CMS visual editor only; the build never sets ctx.edit) ----------
// Every rendered block gets data-bk-i / data-bk-type on its top-level element(s) and
// every editable text gets data-bk-field, so the editor can map clicks back to the content model.
// ctx._fp is the field-path prefix while rendering blocks nested inside a "columns" block ("left.2.")
const editFld = (ctx, name, kind = "plain", ph = "") =>
  ctx.edit ? ` data-bk-field="${esc((ctx._fp || "") + name)}" data-bk-kind="${kind}"${ph ? ` data-bk-ph="${esc(ph)}"` : ""}` : "";

// Blocks with the contents of "columns" blocks spliced in (search index, description, share image)
export function flatBlocks(blocks) {
  return (blocks || []).flatMap((b) => (b && b.type === "columns" ? flatBlocks([...(b.left || []), ...(b.right || [])]) : [b]));
}
const VOID_TAGS = new Set(["img", "br", "hr", "input", "meta", "link", "source", "area", "base", "col", "embed", "param", "track", "wbr"]);
function tagTop(html, attrs) {
  let depth = 0, out = "", last = 0, m;
  const re = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g;
  while ((m = re.exec(html))) {
    const [full, close, name, rest, selfc] = m;
    if (close) { depth = Math.max(0, depth - 1); continue; }
    if (depth === 0) { out += html.slice(last, m.index) + `<${name}${attrs}${rest}${selfc}>`; last = m.index + full.length; }
    if (!VOID_TAGS.has(name.toLowerCase()) && selfc !== "/") depth++;
  }
  return out + html.slice(last);
}
function blockIsEmpty(b) {
  switch (b.type) {
    case "image": return !b.src;
    case "cards": return !(b.items || []).length;
    case "video": return !b.id;
    case "table": return !(b.rows || []).some((r) => r.some(Boolean));
    case "datasheet": return !((b.groups || []).length || (b.intro || []).some(Boolean));
    case "chips": case "list": return !(b.items || []).some(Boolean);
    case "cta": return !b.title;
    case "stat": return !b.value;
    case "sizeselect": return !(b.sizes || []).length;
    case "carousel": return !(b.items || []).some((x) => x && x.src);
    case "compare": return !b.src || !b.src2;
    case "perfchart": return perfChartEmpty(b);
    case "finder": return !(b.groups || []).some((g) => g && g.title);
    case "modules": return !(b.items || []).length;
    case "related": return !(b.items || []).some((it) => it && it.href);
    case "rangechart": return !(b.items || []).some((it) => it && it.label);
    case "html": return !(b.html || "").trim();
    case "columns": return !((b.left || []).length || (b.right || []).length);
    case "heading": case "text": return false;
    default: return false;
  }
}

const ICON = {
  swap: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chevronDown: '<svg viewBox="0 0 24 12" width="26" height="13" aria-hidden="true"><path d="M2 2l10 8 10-8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chevron: '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  pdf: '<svg viewBox="0 0 32 40" width="32" height="40" aria-hidden="true"><path d="M2 2h20l8 8v28H2z" fill="#fff" stroke="#c9c3bb" stroke-width="1.5"/><path d="M22 2v8h8" fill="#f4f2ef" stroke="#c9c3bb" stroke-width="1.5"/><rect x="2" y="20" width="22" height="11" rx="1.5" fill="#d93025"/><text x="13" y="28.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" font-weight="700" fill="#fff">PDF</text></svg>',
  eye: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 20h16"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  hand: '<svg viewBox="0 0 24 24" width="30" height="30" fill="#fff" stroke="#231f20" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15V4a2 2 0 1 1 4 0v6"/><path d="M14 10V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M18 11v-1a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/></svg>',
  van: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 16.5V7.5h11v9M13.5 10.5h4.2l3.3 3.4v2.6M2.5 16.5h2M8 16.5h8"/><circle cx="6" cy="17" r="1.8"/><circle cx="17.5" cy="17" r="1.8"/></svg>',
  warehouse: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 4l9 6.5V20H3z"/><path d="M7 20v-7.5h10V20M7 15.2h10M7 17.6h10"/></svg>',
  info: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  external: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6l6 6-6 6"/></svg>',
  mail: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  layers: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12.5l9 5 9-5M3 17l9 5 9-5"/></svg>',
  rig: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2.5" y="17" width="14" height="4" rx="2"/><path d="M5 17v-4.5h7V17M16 3v14M14 6.5h4M14 11h4M12 12.5l4-5"/></svg>',
  silo: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6.5 8.5 12 3.5l5.5 5v6.5h-11zM6.5 11.8h11"/><path d="M6.5 15 10 19.5h4l3.5-4.5M10 19.5v2.3h4v-2.3M7.3 17.3 5.8 22M16.7 17.3 18.2 22"/></svg>',
  boxes: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="7.5" y="3.5" width="9" height="8" rx="1"/><rect x="2.5" y="12.5" width="9" height="8" rx="1"/><rect x="12.5" y="12.5" width="9" height="8" rx="1"/><path d="M10 7.5h4M5 16.5h4M15 16.5h4"/></svg>',
  bucket: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3.8" y="7" width="16.4" height="2" rx=".6"/><path d="M5 9l1.5 11.2h11L19 9M5.7 13.3h12.6"/><path d="M5.4 7C5.9 4 8.5 2.6 12 2.6s6.1 1.4 6.6 4.4"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>'
};

// ---------- languages ----------
export const htmlLang = (ctx, code) => (ctx.site.languages && ctx.site.languages[code] && ctx.site.languages[code].htmlLang) || code;
export const flagSrc = (code) => `/assets/flags/${code}.svg`;

// ---------- links ----------
// Authored links are default-language paths ("/produkter/marini"). In another
// language they point at that language's page when it exists, else fall back.
export function localizeHref(ctx, href) {
  if (!href || !href.startsWith("/") || href.startsWith("//") || href.startsWith("/assets/")) return href;
  let p = href, tail = "";
  const m = href.match(/^([^?#]*)([?#].*)?$/);
  if (m) { p = m[1]; tail = m[2] || ""; }
  try { p = decodeURIComponent(p); } catch { /* keep */ }
  p = p.replace(/\/+$/, "") || "/";
  if (ctx.hidden && ctx.hidden(p, ctx.lang) && ctx.visibleAncestor) return ctx.url(ctx.visibleAncestor(p, ctx.lang), ctx.lang) + tail;
  const lang = ctx.tr(p, ctx.lang) ? ctx.lang : ctx.defaultLang;
  return ctx.url(p, lang) + tail;
}
// Marker for outbound links: an arrow icon (CSS .ext::after) plus a hidden label for screen readers
const extLabel = (ctx) => `<span class="sr-only"> (${esc(ctx.ui.external_link || "extern länk")})</span>`;
export function localizeHtml(ctx, html) {
  return String(html || "").replace(/href="(\/[^"]*)"/g, (m, h) => `href="${esc(localizeHref(ctx, h.replace(/&amp;/g, "&")))}"`)
    .replace(/<a\s([^>]*?)href="(https?:\/\/[^"]+)"([^>]*)>([\s\S]*?)<\/a>/g, (m, pre, h, post, inner) => {
      if (isOwn(ctx, h)) return m;
      let attrs = `${pre}href="${h}"${post}`;
      if (!/\brel=/.test(attrs)) attrs += ' rel="noopener"';
      if (/<img\b/i.test(inner)) return `<a ${attrs.trim()}>${inner}</a>`; // image links get no icon
      attrs = /\bclass="/.test(attrs) ? attrs.replace(/\bclass="/, 'class="ext ') : attrs + ' class="ext"';
      return `<a ${attrs.trim()}>${inner}${extLabel(ctx)}</a>`;
    });
}
function isOwn(ctx, h) {
  try { return new URL(h).origin === new URL(ctx.site.origin).origin; } catch { return false; }
}

// ---------- images ----------
export function imgTag(ctx, src, alt, o = {}) {
  const info = ctx.image(src);
  const cls = o.cls ? ` class="${esc(o.cls)}"` : "";
  const loading = o.eager ? ` loading="eager" fetchpriority="high"` : ` loading="lazy" decoding="async"`;
  if (!info) return `<img src="${esc(src)}" alt="${esc(alt || "")}"${cls}${loading}>`;
  const dims = info.w && info.h ? ` width="${info.w}" height="${info.h}"` : "";
  if (info.ext === "svg" || info.ext === "gif" || !info.widths || !info.widths.length) {
    return `<img src="${esc(src)}" alt="${esc(alt || "")}"${dims}${cls}${loading}>`;
  }
  const srcset = info.widths.map((w) => `/assets/img/${info.name}-${w}.webp ${w}w`).join(", ");
  const i800 = info.widths.findIndex((w) => w >= 800);
  const fallback = `/assets/img/${info.name}-${info.widths[i800 >= 0 ? i800 : info.widths.length - 1]}.webp`;
  const sizes = o.sizes || "(min-width: 1200px) 1100px, 100vw";
  return `<img src="${fallback}" srcset="${srcset}" sizes="${esc(sizes)}" alt="${esc(alt || "")}"${dims}${cls}${loading}>`;
}

// Banner picture. When the picture is bigger than the banner it is cropped (object-fit: cover); page.hero.anchor picks which
// part stays in view: one of nine positions. Without it the picture is centred, as before.
const HERO_ANCHOR = { tl: "0% 0%", t: "50% 0%", tr: "100% 0%", l: "0% 50%", c: "50% 50%", r: "100% 50%", bl: "0% 100%", b: "50% 100%", br: "100% 100%" };
function heroImgTag(ctx, page, src) {
  const tag = imgTag(ctx, src, "", { cls: "hero__img", eager: true, sizes: "100vw" });
  const pos = page.hero && HERO_ANCHOR[page.hero.anchor];
  return pos ? tag.replace("<img ", `<img style="object-position:${pos}" `) : tag;
}

// Corner logo height by shape: every logo gets roughly the same visual weight (area), so a compact emblem is taller than a long word-mark
function crumbLogoHeight(ctx, b) {
  const i = ctx.image && ctx.image(b.src);
  const w = (i && i.w) || b.width, h = (i && i.h) || b.height;
  const ratio = w && h ? w / h : 3;
  return Math.round(Math.min(46, Math.max(20, Math.sqrt(3000 / ratio))));
}

// ---------- helpers ----------
// A page is listed (menus, cards, strips, crumbs) when it is not hidden for this language and exists in it or in the default language.
const shown = (ctx, p) => !(ctx.hidden && ctx.hidden(p, ctx.lang)) && !(ctx.pages.get(p) && ctx.pages.get(p).unlisted) && !!(ctx.tr(p, ctx.lang) || ctx.tr(p, ctx.defaultLang));
function titleOf(ctx, path) {
  const t = ctx.tr(path, ctx.lang) || ctx.tr(path, ctx.defaultLang);
  return t ? (t.h1 || t.title || path) : path;
}
const navTitleOf = (ctx, path) => {
  const t = ctx.tr(path, ctx.lang) || ctx.tr(path, ctx.defaultLang);
  return t ? (t.navTitle || t.title || t.h1 || path) : path;
};
// Legal pages are only translated where the owner has had them translated; elsewhere the visitor gets the English version (or the default language), never a broken link
// Tagline of the company: a language file may carry its own (ui.tagline), otherwise the one in site.json
const tagline = (ctx) => (ctx.ui && ctx.ui.tagline) || ctx.site.tagline;
const legalLang = (ctx, path) => (ctx.tr(path, ctx.lang) ? ctx.lang : ctx.tr(path, "en") ? "en" : ctx.defaultLang);
const legalUrl = (ctx, path) => ctx.url(path, legalLang(ctx, path));
const isUnder = (path, root) => path === root || path.startsWith(root + "/");
const ancestorsOf = (path) => {
  const out = [];
  const segs = path.split("/").filter(Boolean);
  let acc = "";
  for (let i = 0; i < segs.length - 1; i++) { acc += "/" + segs[i]; out.push(acc); }
  return out;
};

// ---------- blocks ----------
// Square pictures in a 4:3 tile leave empty bars at the sides: when every picture of the block is about square, the tiles are square too
function cardsAreSquare(ctx, b) {
  const ratios = (b.items || []).filter((it) => it && it.image).map((it) => {
    const i = ctx.image && ctx.image(it.image);
    const w = (i && i.w) || it.width, h = (i && i.h) || it.height;
    return w && h ? w / h : null;
  });
  return ratios.length > 0 && ratios.every((r) => r !== null && r >= 0.85 && r <= 1.2);
}
// Products page: a compact card with a photo (3:2), name, two lines of text, and a footer row with "Read more" at one end and the small logo of the brand at
// the other. Item fields: photo (picture), photoX / photoY (percent: the part of the picture that stays in view), photoZoom (1 = the whole frame).
// Without a photo the logo is shown large on a light surface. Set by the alignment app (tools/fx-align.mjs, tab Thumbnails).
const numOr = (v, d) => (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
// A compact wall of brand logos (home page): logo and name, linking to the brand
function renderLogoWall(ctx, b) {
  const items = (b.items || []).filter((it) => shown(ctx, it.href));
  return `<ul class="logowall">${items.map((it) => { const title = it.title || titleOf(ctx, it.href); return `<li><a class="logowall__a" href="${esc(localizeHref(ctx, it.href))}"><span class="logowall__img">${it.image ? imgTag(ctx, it.image, it.alt || title, { sizes: "180px" }) : ""}</span><span class="logowall__n">${esc(title)}</span></a></li>`; }).join("")}</ul>`;
}
// A quiet row of logos that drifts slowly (CSS); the list is repeated once so the loop is seamless, the copy is hidden from assistive tech
function renderLogoRow(ctx, b) {
  const items = (b.items || []).filter((it) => shown(ctx, it.href));
  const li = (copy) => items.map((it) => { const title = it.title || titleOf(ctx, it.href); return `<li${copy ? ' aria-hidden="true"' : ""}><a href="${esc(localizeHref(ctx, it.href))}"${copy ? ' tabindex="-1"' : ""} title="${esc(title)}">${it.image ? imgTag(ctx, it.image, copy ? "" : it.alt || title, { sizes: "160px" }).replace('loading="lazy"', 'loading="eager"') : esc(title)}</a></li>`; }).join("");
  const head = b.title ? `<div class="logorow__head"><p class="sec-kicker">${esc(b.title)}</p>${b.more ? `<a class="sec-more" href="${esc(localizeHref(ctx, b.more))}">${esc(b.moreLabel || ctx.ui.read_more || "Visa alla")}${ICON.arrow}</a>` : ""}</div>` : "";
  return `<section class="logorow">${head}<div class="logorow__vp"><ul class="logorow__track">${li(false)}${li(true)}</ul></div></section>`;
}
// "How it works": numbered steps on a dark band
function renderSteps(ctx, b) {
  return `<section class="container steps">${b.title ? `<h2 class="steps__h">${esc(b.title)}</h2>` : ""}${b.intro ? `<p class="steps__intro">${esc(b.intro)}</p>` : ""}<ol class="steps__list">${(b.items || []).map((it, i) => `<li class="steps__i"><span class="steps__n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><h3 class="steps__t">${esc(it.title)}</h3><p class="steps__d">${esc(it.text)}</p></li>`).join("")}</ol>${b.button && b.href ? `<p class="steps__cta"><a class="btn" href="${esc(localizeHref(ctx, b.href))}">${esc(b.button)}${ICON.arrow}</a></p>` : ""}</section>`;
}
function compactCard(ctx, it, idx, title, href) {
  const pg = ctx.pages && ctx.pages.get(it.href), logo = pg && pg.logo;
  const lvl = ctx._cardLevel || 3;
  const mini = logo ? imgTag(ctx, logo, "", { cls: it.logoSize === "small" ? "card__mini card__mini--s" : "card__mini", sizes: "96px" }) : "";
  const media = it.photo
    ? `<span class="card__media card__media--photo">${imgTag(ctx, it.photo, it.photoAlt || "", { cls: "card__photo", sizes: "(min-width: 1000px) 380px, (min-width: 560px) 45vw, 100vw" }).replace("<img ", `<img style="--px:${numOr(it.photoX, 50)}%;--py:${numOr(it.photoY, 50)}%;--pz:${numOr(it.photoZoom, 1)}" `)}</span>`
    : `<span class="card__media card__media--logo">${logo ? imgTag(ctx, logo, it.alt || title, { cls: "card__logo", sizes: "240px" }) : ""}</span>`;
  const text = it.text || ctx.edit ? `<p class="card__text"${editFld(ctx, `items.${idx}.text`)}>${esc(it.text || "")}</p>` : "";
  return `<li class="card card--photo"><a class="card__link" href="${esc(href)}">${media}<span class="card__body"><h${lvl} class="card__title"${editFld(ctx, `items.${idx}.title`)}>${esc(title)}</h${lvl}>${text}<span class="card__foot"><span class="card__more">${esc(ctx.ui.read_more || "Läs mer")}${ICON.arrow}</span>${mini}</span></span></a></li>`;
}
// Excavator size classes as four grey silhouettes growing left to right, the card's own class dark (it.excavator = 1..4)
const EXCAVATOR_SVG = '<path d="M5 31.5h28a3.5 3.5 0 0 1 0 7H5a3.5 3.5 0 0 1 0-7z"/><path d="M4 21h27v9H4z"/><path fill-rule="evenodd" d="M17 11h10l2 10H17zm2.2 2.2h6.1l1.1 5H19.2z"/><path d="M28.5 21.5 41 7.5l3.2 2.2-12.4 14.5z"/><path d="M41.2 7.3l3.2-.6 8.7 16.8-3 1.4z"/><path d="M49.6 23.6l4.4-1.4 3.4 6.8c-2.6 1.6-5.6 1.8-8.2.6z"/>';
function excavatorScale(n) {
  const on = Math.min(4, Math.max(1, Math.round(Number(n) || 1))) - 1, S = [0.55, 0.7, 0.85, 1], X = [0, 40, 92, 158];
  return `<span class="exc" aria-hidden="true"><svg viewBox="0 0 240 44" width="240" height="44">${S.map((sc, i) => `<g class="exc__m${i === on ? " is-on" : ""}" transform="translate(${X[i]} ${(44 - 40 * sc).toFixed(1)}) scale(${sc})">${EXCAVATOR_SVG}</g>`).join("")}<path class="exc__ground" d="M0 43.6h240"/></svg></span>`;
}
// a card fact such as "Flöde: 1.5 m³/h" is set as a readout: label left, value right (a dotted leader between, in CSS)
function statLi(x) {
  const t = String(x), i = t.indexOf(":");
  if (i < 1 || i > 28 || !t.slice(i + 1).trim()) return `<span class="card__li">${esc(t)}</span>`;
  return `<span class="card__li card__li--kv"><span class="card__k">${esc(t.slice(0, i).trim())}</span><span class="sr-only">: </span><span class="card__v">${esc(t.slice(i + 1).trim())}</span></span>`;
}

function renderCards(ctx, b) {
  if (b.style === "logos" && !ctx.edit) return renderLogoWall(ctx, b);
  if (b.style === "marquee" && !ctx.edit) return ctx._noMarquee ? "" : renderLogoRow(ctx, b); // on home the logos live in the grid beside the photo instead
  const photo = b.style === "photo" && !ctx.edit;
  const square = cardsAreSquare(ctx, b);
  const shownItems = (b.items || []).map((it, idx) => [it, idx]).filter(([it]) => shown(ctx, it.href));
  const li = ([it, idx]) => {
    const title = it.title || titleOf(ctx, it.href);
    const href = localizeHref(ctx, it.href);
    const cinfo = it.image && !ctx.edit ? ctx.image(it.image) : null;
    const cbaked = !!(cinfo && (square ? cinfo.tilesq : cinfo.tile43));
    const img = cbaked ? `<img class="card__img" src="/assets/img/${esc(cinfo.name)}-${square ? "tilesq" : "tile43"}.webp" width="640" height="${square ? 640 : 480}" alt="${esc(it.alt || title)}" loading="lazy" decoding="async">` : it.image ? imgTag(ctx, it.image, it.alt || title, { cls: "card__img", sizes: "(min-width: 1000px) 280px, (min-width: 560px) 45vw, 100vw" }) : "";
    if (it.group || photo) return compactCard(ctx, photo ? { ...it, photo: it.photo || it.image } : it, idx, title, href);
    const text = it.text || ctx.edit ? `<p class="card__text"${editFld(ctx, `items.${idx}.text`)}>${esc(it.text || "")}</p>` : "";
    const stats = (it.stats || []).length ? `<span class="card__list">${it.stats.map(statLi).join("")}</span>` : "";
    return `<li class="card"><a class="card__link" href="${esc(href)}">` +
      (img ? `<span class="card__media${cbaked ? " card__media--tile" : ""}">${img}</span>` : "") +
      `<span class="card__body"><h${ctx._cardLevel || 3} class="card__title"${editFld(ctx, `items.${idx}.title`)}>${esc(title)}</h${ctx._cardLevel || 3}>${text}${stats}${it.excavator ? excavatorScale(it.excavator) : ""}<span class="card__more">${esc(ctx.ui.read_more || "Läs mer")}${ICON.arrow}</span></span></a></li>`;
  };
  const ul = (list) => `<ul class="cards${square && !photo ? " cards--square" : ""}${photo || list.some(([it]) => it.group) ? " cards--photo" : ""}${Number(b.cols) === 3 ? " cards--c3" : ""}${b.fit ? " cards--fit3" : ""}">${list.map(li).join("")}</ul>`;
  // Items marked with a group (machines / material) are listed under a heading each; site.js adds the buttons that show or hide a group
  const groups = ["machines", "material"].filter((g) => shownItems.some(([it]) => it.group === g));
  if (ctx.edit || !groups.length) return ul(shownItems);
  const label = { machines: ctx.ui.filter_machines || "Maskiner", material: ctx.ui.filter_material || "Material" };
  const unit = (n) => `${n} ${esc(n === 1 ? ctx.ui.filter_supplier || "leverantör" : ctx.ui.filter_suppliers || "leverantörer")}`;
  const part = (g) => shownItems.filter(([it]) => it.group === g);
  const rest = shownItems.filter(([it]) => !groups.includes(it.group));
  const ICONS = { machines: [ICON.rig, ICON.silo], material: [ICON.boxes, ICON.bucket] };
  // the buttons go into the breadcrumb row (renderMain picks them up from ctx._pfilter); two pictures per button roll over on hover
  // with a single group left (a language that only has machine brands) there is nothing to filter
  if (groups.length > 1) ctx._pfilter = `<div class="pfilter" role="group" aria-label="${esc(ctx.ui.filter_show || "Visa")}">` +
    groups.map((g) => `<button class="pfilter__btn" type="button" aria-pressed="true" data-g="${g}"><span class="pfilter__ico"><span class="pfilter__roll">${ICONS[g].join("")}</span></span><span class="pfilter__txt">${esc(label[g])}</span><em>${part(g).length}</em><span class="pfilter__ck">${ICON.check}</span></button>`).join("") + "</div>";
  // search among the suppliers: the field goes into the breadcrumb row (renderMain), the line for "no match" above the groups
  ctx._psearch = `<label class="psearch">${ICON.search}<input class="psearch__input" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="${esc(ctx.ui.products_search || "Sök leverantör eller produkt")}" aria-label="${esc(ctx.ui.products_search || "Sök leverantör eller produkt")}"><button class="psearch__clear" type="button" hidden aria-label="${esc(ctx.ui.search_clear || "Rensa")}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></label>`;
  const psNone = `<p class="psearch__none" role="status" data-tpl="${esc(ctx.ui.products_search_none || "Inga leverantörer matchar “{q}”.")}" hidden></p>`;
  return psNone + groups.map((g) => `<section class="pgroup" id="${g === "machines" ? "maskiner" : "material"}" data-g="${g}"><h2 class="pgroup__h"><span class="pgroup__ico">${ICONS[g][0]}</span>${esc(label[g])}<span class="pgroup__n">${unit(part(g).length)}</span></h2>${ul(part(g))}</section>`).join("") + (rest.length ? ul(rest) : "");
}

// The Häny logo that grows a "150 years" lettering (site.js plays it once it is in view): three pictures of the same size are stacked,
// the finished logo, the lettering alone (sits under the plate and slides out to the left) and the logo without the 150 (haeny-plate).
// Without scripts, or with reduced motion, only the finished logo is shown. tools/haeny-logo-anim.mjs makes the pictures.
function renderLogo150(ctx, b) {
  const w = Math.round(Number(b.maxWidth)) || 264, sizes = `${w}px`;
  const layer = (name, cls, alt) => imgTag(ctx, `/assets/img/${name}.webp`, alt, { cls, sizes }).replace("<img ", alt ? "<img " : '<img aria-hidden="true" ');
  return `<figure class="figure${b.align === "right" ? " figure--right" : b.align === "center" ? " figure--center" : ""} logo150" style="max-width:${w}px"><span class="logo150__stage">` +
    layer("haeny-1", "logo150__final", b.alt || "HÄNY") + layer("haeny-150-years", "logo150__years", "") + layer("haeny-plate", "logo150__plate", "") +
    `<span class="logo150__shine" aria-hidden="true"></span></span></figure>`;
}

// ---------- articles, tags and FAQ ----------
// Articles are pages with template "article": page.date (YYYY-MM-DD), page.tags (slugs, names in content/tags.json), page.image, and in every language
// title / h1 / description / summary / blocks. The list (block "articles") shows them with a search field and tag chips; the chips are real links to tag
// pages (/artiklar/tagg/<tag>) and site.js turns them into an instant filter. Block fields: tag (only this tag), compact (no controls), limit, title, related.
const articleDate = (ctx, d) => { try { return new Intl.DateTimeFormat(htmlLang(ctx, ctx.lang) || ctx.lang, { day: "numeric", month: "long", year: "numeric" }).format(new Date(d)); } catch { return String(d || ""); } };
const tagName = (ctx, slug) => { const x = ctx.tags && ctx.tags[slug]; return (x && (x[ctx.lang] || x[ctx.defaultLang] || x.en)) || slug; };
const tagUrl = (ctx, slug) => localizeHref(ctx, "/artiklar/tagg/" + slug);
const textOf = (blocks) => flatBlocks(blocks || []).map((b) => [b.text, b.html, b.q, b.a, ...(Array.isArray(b.items) ? b.items.map((i) => (typeof i === "string" ? i : i && (i.q || i.a || i.html || i.text) || "")) : [])].filter(Boolean).join(" ")).join(" ").replace(/<[^>]+>/g, " ");
const readMinutes = (blocks) => Math.max(1, Math.round(textOf(blocks).split(/\s+/).filter(Boolean).length / 200) + flatBlocks(blocks || []).filter((b) => b && b.type === "widget" && b.kind !== "illu").length);
const foldText = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/æ/g, "ae").replace(/ø/g, "o");
function articleItems(ctx) {
  const out = [];
  for (const [p, pg] of ctx.pages) {
    if (pg.template !== "article" || pg.published === false || !shown(ctx, p)) continue;
    const t = ctx.tr(p, ctx.lang);
    if (!t) continue;
    out.push({ path: p, page: pg, t, tags: Array.isArray(pg.tags) ? pg.tags : [], date: pg.date || "", min: readMinutes(t.blocks) });
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
function articleCard(ctx, a, hidden) {
  const u = ctx.ui, img = a.page.image;
  const names = a.tags.map((s) => tagName(ctx, s));
  return `<li class="acard" data-tags="${esc(a.tags.join(" "))}" data-q="${esc(foldText([a.t.h1 || a.t.title, a.t.summary || a.t.description, names.join(" ")].join(" ")))}"${hidden ? " hidden" : ""}>` +
    `<a class="acard__link" href="${esc(ctx.url(a.path))}">` +
    (img ? `<span class="acard__media">${imgTag(ctx, img, "", { sizes: "(min-width: 900px) 360px, (min-width: 560px) 45vw, 100vw" })}</span>` : "") +
    `<span class="acard__body"><span class="acard__tags">${names.slice(0, 3).map((n) => `<span class="acard__tag">${esc(n)}</span>`).join("")}</span>` +
    `<h3 class="acard__title">${esc(a.t.h1 || a.t.title)}</h3><p class="acard__sum">${esc(a.t.summary || a.t.description || "")}</p>` +
    `<span class="acard__meta">${esc(articleDate(ctx, a.date))} · ${esc(fmtTpl(u.article_read || "{n} min läsning", { n: a.min }))}</span></span></a></li>`;
}
function renderArticles(ctx, b, page) {
  let items = articleItems(ctx);
  if (!items.length) return "";
  const u = ctx.ui;
  if (b.related && page) {
    items = items.filter((a) => a.path !== page.path).map((a) => ({ a, n: a.tags.filter((x) => (page.tags || []).includes(x)).length })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n || String(y.a.date).localeCompare(String(x.a.date))).map((x) => x.a);
  } else if (b.tag && b.compact) items = items.filter((a) => a.tags.includes(b.tag));
  if (b.limit) items = items.slice(0, Number(b.limit));
  if (!items.length) return "";
  const more = b.more && b.compact ? `<a class="sec-more" href="${esc(localizeHref(ctx, b.more))}">${esc(b.moreLabel || u.articles_all_link || "Visa alla")}${ICON.arrow}</a>` : "";
  const title = b.title ? `${b.kicker ? `<p class="sec-kicker">${esc(b.kicker)}</p>` : ""}<div class="sec-row"><h2 class="articles__h">${esc(b.title)}</h2>${more}</div>` : "";
  if (b.style === "list" && b.compact) return `<div class="container articles articles--list">${title}<ul class="tlist">${items.map((a) => `<li><a class="tlist__a" href="${esc(localizeHref(ctx, a.path))}"><span class="tlist__tag">${esc(tagName(ctx, a.tags[0] || ""))}</span><strong class="tlist__t">${esc(a.t.h1 || a.t.title)}</strong><span class="tlist__s">${esc(a.t.summary || a.t.description || "")}</span></a></li>`).join("")}</ul></div>`;
  if (b.compact || b.related) return `<div class="container articles articles--compact">${title}<ul class="alist">${items.map((a) => articleCard(ctx, a, false)).join("")}</ul></div>`;
  const counts = {};
  for (const a of items) for (const s of a.tags) counts[s] = (counts[s] || 0) + 1;
  const slugs = Object.keys(counts).sort((x, y) => counts[y] - counts[x] || tagName(ctx, x).localeCompare(tagName(ctx, y)));
  const active = b.tag || "";
  const chips = `<li><a class="tagchip${active ? "" : " is-on"}" href="${esc(localizeHref(ctx, "/artiklar"))}" data-tag="" aria-pressed="${active ? "false" : "true"}">${esc(u.articles_all || "Alla")}<em>${items.length}</em></a></li>` +
    slugs.map((s) => `<li${counts[s] < 2 && s !== active ? ' class="tagbar__extra"' : ""}><a class="tagchip${s === active ? " is-on" : ""}" href="${esc(tagUrl(ctx, s))}" data-tag="${esc(s)}" aria-pressed="${s === active}">${esc(tagName(ctx, s))}<em>${counts[s]}</em></a></li>`).join("");
  const n0 = active ? items.filter((a) => a.tags.includes(active)).length : items.length;
  return `<div class="container articles" data-articles data-tag="${esc(active)}" data-one="${esc(u.articles_one || "{n} artikel")}" data-many="${esc(u.articles_many || "{n} artiklar")}">` + title +
    `<div class="articles__bar"><label class="asearch">${ICON.search}<input class="asearch__input" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="${esc(u.articles_search || "Sök artiklar eller taggar")}" aria-label="${esc(u.articles_search || "Sök artiklar eller taggar")}"><button class="asearch__clear" type="button" hidden aria-label="${esc(u.search_clear || "Rensa")}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></label>` +
    `<p class="articles__count" role="status" aria-live="polite">${esc(fmtTpl(n0 === 1 ? u.articles_one || "{n} artikel" : u.articles_many || "{n} artiklar", { n: n0 }))}</p></div>` +
    `<ul class="tagbar" aria-label="${esc(u.articles_tags || "Taggar")}">${chips}${slugs.some((x) => counts[x] < 2 && x !== active) ? `<li class="tagbar__toggle"><button type="button" class="tagbar__more" aria-expanded="false" data-less="${esc(u.articles_tags_less || "Färre taggar")}">${esc(u.articles_tags_more || "Fler taggar")}</button></li>` : ""}</ul>` +
    `<ul class="alist">${items.map((a) => articleCard(ctx, a, active && !a.tags.includes(active))).join("")}</ul>` +
    `<p class="articles__none" hidden>${esc(u.articles_none || "Inga artiklar matchar.")}</p></div>`;
}
// date, reading time and tags under the title of an article
function articleMeta(ctx, page, t) {
  const u = ctx.ui, min = readMinutes(t.blocks);
  const tags = (page.tags || []).map((s) => `<a class="tagchip tagchip--s" href="${esc(tagUrl(ctx, s))}">${esc(tagName(ctx, s))}</a>`).join("");
  if (!ctx.edit) return articleToc(ctx, t);
  return `<div class="container article__meta"><span>${esc(articleDate(ctx, page.date))}</span><span>${esc(fmtTpl(u.article_read || "{n} min läsning", { n: min }))}</span>${tags ? `<span class="article__tags">${tags}</span>` : ""}</div>${articleToc(ctx, t)}`;
}
// ids for the h2 headings of an article (anchors for the table of contents); other pages keep their headings as they are
function autoAnchor(ctx, b) {
  if (!ctx._page || ctx._page.template !== "article" || (b.level || 2) !== 2 || !b.text) return "";
  return String(b.text).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}
// "In this article": a short row of jump links when the article has at least three sections
function articleToc(ctx, t) {
  const hs = flatBlocks(t.blocks || []).filter((b) => b.type === "heading" && (b.level || 2) === 2 && b.text);
  const kp = (t.keypoints || []).filter((k) => typeof k === "string" && k.trim());
  const key = kp.length ? `<aside class="akey"><p class="akey__t">${esc(ctx.ui.article_key || "I korthet")}</p><ul class="akey__l">${kp.map((k) => `<li>${esc(k)}</li>`).join("")}</ul></aside>` : "";
  if (hs.length < 3) return key ? `<div class="container">${key}</div>` : "";
  const items = hs.map((b) => { const id = b.anchor || autoAnchor(ctx, b); return id ? `<li><a href="#${esc(id)}">${esc(b.text)}</a></li>` : ""; }).join("");
  return `<div class="container">${key}<nav class="toc" aria-label="${esc(ctx.ui.article_toc || "I den här artikeln")}"><span class="toc__t">${esc(ctx.ui.article_toc || "I den här artikeln")}</span><ul>${items}</ul></nav></div>`;
}
// A small model or simulation for non-technical visitors (src/js/widgets.js builds it in the browser). Block: kind (vct, harda, injektering, atgang,
// vadarvad), title, intro. Without scripts only the title, the intro and a note are shown.
function renderWidget(ctx, b) {
  const opt = ["temp", "cement", "klass", "scene"].filter((k) => b[k] != null).map((k) => ` data-${k}="${esc(b[k])}"`).join("");
  const cta = b.cta === false ? "" : `<p class="wgt__cta"><span>${esc(ctx.ui.widget_cta || "Behöver du material, maskiner eller råd?")}</span> <a class="btn btn--sm" href="${esc(localizeHref(ctx, "/offert"))}">${esc(ctx.ui.widget_cta_btn || "Få offert")}${ICON.arrow}</a></p>`;
  return `<section class="wgt wgt--${esc(b.kind)}" data-widget="${esc(b.kind)}"${opt}>${b.title ? `<h2 class="wgt__h">${esc(b.title)}</h2>` : ""}${b.intro ? `<p class="wgt__intro">${esc(b.intro)}</p>` : ""}<div class="wgt__app"><p class="wgt__nojs">${esc(ctx.ui.widget_nojs || "Det här verktyget behöver JavaScript.")}</p></div>${cta}</section>`;
}
// History as a timeline: square nodes on a line that fills as you scroll (site.js), each step with the manufacturers it brought.
// Block: title, intro, items [{ label, title, text, brands: ["/produkter/x" or plain name], past, now }]
function renderTimeline(ctx, b) {
  const brand = (x) => {
    if (typeof x === "string" && x.startsWith("/")) {
      const pg = ctx.pages && ctx.pages.get(x), name = titleOf(ctx, x);
      if (!pg || !shown(ctx, x)) return "";
      const logo = pg.logo ? imgTag(ctx, pg.logo, name, { cls: "tline__logo", sizes: "120px" }) : `<span>${esc(name)}</span>`;
      return `<li><a href="${esc(localizeHref(ctx, x))}" title="${esc(name)}">${logo}</a></li>`;
    }
    if (x && typeof x === "object") return `<li class="tline__gone tline__gone--logo"><span title="${esc(x.name)}">${x.logo ? imgTag(ctx, x.logo, x.name, { cls: "tline__logo", sizes: "120px" }) : esc(x.name)}</span></li>`;
    return `<li class="tline__gone"><span>${esc(x)}</span></li>`;
  };
  const items = (b.items || []).map((it, i) => `<li class="tline__i${it.past ? " tline__i--past" : ""}${it.now ? " tline__i--now" : ""}" style="--i:${i}"><span class="tline__node" aria-hidden="true"></span><div class="tline__card">${it.label ? `<p class="tline__k">${esc(it.label)}</p>` : ""}<h3 class="tline__t">${esc(it.title || "")}</h3>${it.text ? `<p class="tline__x">${ctx.edit ? it.text : localizeHtml(ctx, it.text)}</p>` : ""}${(it.brands || []).length ? `<ul class="tline__brands${(it.brands || []).length > 6 ? " tline__brands--many" : ""}">${it.brands.map(brand).join("")}</ul>` : ""}</div></li>`).join("");
  return `<section class="tline">${b.kicker ? `<p class="sec-kicker">${esc(b.kicker)}</p>` : ""}${b.title ? `<h2 class="tline__h">${esc(b.title)}</h2>` : ""}${b.intro ? `<p class="tline__intro">${esc(b.intro)}</p>` : ""}<ol class="tline__list"><i class="tline__fill" aria-hidden="true"></i>${items}</ol></section>`;
}
// What we help with: a few groups as tabs (all panels show without scripts). Block: title, groups [{ title, text, items: [], links: [{ href, text }] }]
function renderExplore(ctx, b) {
  const gs = b.groups || [];
  const tabs = gs.map((g, i) => `<button type="button" class="xpl__tab${i ? "" : " is-on"}" role="tab" aria-selected="${i ? "false" : "true"}" data-i="${i}"><span class="xpl__n">${String(i + 1).padStart(2, "0")}</span>${esc(g.title)}</button>`).join("");
  const panels = gs.map((g, i) => `<div class="xpl__p${i ? "" : " is-on"}" role="tabpanel" data-i="${i}"><h3 class="xpl__pt">${esc(g.title)}</h3>${g.text ? `<p class="xpl__x">${esc(g.text)}</p>` : ""}<ul class="xpl__items">${(g.items || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${(g.links || []).length ? `<p class="xpl__links">${g.links.filter((l) => shown(ctx, l.href)).map((l) => `<a href="${esc(localizeHref(ctx, l.href))}">${esc(l.text || titleOf(ctx, l.href))}${ICON.arrow}</a>`).join("")}</p>` : ""}</div>`).join("");
  return `<section class="xpl">${b.kicker ? `<p class="sec-kicker">${esc(b.kicker)}</p>` : ""}${b.title ? `<h2 class="xpl__h">${esc(b.title)}</h2>` : ""}<div class="xpl__box"><div class="xpl__tabs" role="tablist">${tabs}</div><div class="xpl__panels">${panels}</div></div></section>`;
}
// Courses and certificates: course name and who gave it, in two columns. Block: title, intro, items [[course, issuer]]
function renderCreds(ctx, b) {
  const badge = b.badge && b.badge.src ? `<figure class="creds__badge">${imgTag(ctx, b.badge.src, b.badge.alt || "", { sizes: "96px" })}${b.badge.text ? `<figcaption>${esc(b.badge.text)}</figcaption>` : ""}</figure>` : "";
  return `<section class="creds"><div class="creds__top"><div>${b.kicker ? `<p class="sec-kicker">${esc(b.kicker)}</p>` : ""}${b.title ? `<h2 class="creds__h">${esc(b.title)}</h2>` : ""}${b.intro ? `<p class="creds__intro">${esc(b.intro)}</p>` : ""}</div>${badge}</div><ul class="creds__list">${(b.items || []).map((r) => `<li><span class="creds__c">${esc(r[0])}</span>${r[1] ? `<span class="creds__by">${esc(r[1])}</span>` : ""}</li>`).join("")}</ul></section>`;
}
// Customers we have delivered to, as a grid of names. Block: kicker, title, intro, items [names], more
function renderClients(ctx, b) {
  // logos get the same visual weight whatever their shape: equal area, so a square mark is not dwarfed by a long word mark
  const lw = (src) => { const m = ctx.image && ctx.image(src); const a = m && m.w && m.h ? m.w / m.h : 3; return Math.min(10, Math.max(4.4, Math.sqrt(13 * a))).toFixed(2); };
  const allLogos = (b.items || []).length && (b.items || []).every((x) => x && typeof x === "object" && x.logo);
  return `<section class="clients${allLogos ? " clients--logos" : ""}">${b.kicker ? `<p class="sec-kicker">${esc(b.kicker)}</p>` : ""}${b.title ? `<h2 class="clients__h">${esc(b.title)}</h2>` : ""}${b.intro ? `<p class="clients__intro">${esc(b.intro)}</p>` : ""}<ul class="clients__list">${(b.items || []).map((x, i) => { const nm = typeof x === "string" ? x : x.name, lg = typeof x === "string" ? "" : x.logo; return `<li style="--i:${i}${lg ? `;--lw:${lw(lg)}rem` : ""}"${lg ? ' class="clients__logo"' : ""}>${lg ? imgTag(ctx, lg, nm, { sizes: "200px" }) : `<span>${esc(nm)}</span>`}</li>`; }).join("")}${b.more ? `<li class="clients__more"><span>${esc(b.more)}</span></li>` : ""}</ul></section>`;
}
// Home: the manufacturers as a tight grey grid beside the intro; site.js runs one of eight looping highlight motions (data-g),
// hovering shows the manufacturer's line, clicking opens its page. Built from the home page's logo strip (cards, style marquee).
function homeLogoGrid(ctx, t) {
  const strip = flatBlocks(t.blocks || []).find((b) => b.type === "cards" && b.style === "marquee");
  if (!strip || ctx.edit) return "";
  const items = (strip.items || []).filter((it) => it.image && shown(ctx, it.href));
  if (!items.length) return "";
  // one photo per maker for the panel beside the grid (brand photo, or a chosen picture)
  const PHOTO = { "/produkter/haeny": "/assets/img/haeny-ic311-lager.webp", "/produkter/marini": "/assets/img/marini-giraffa-stenbrott.webp", "/produkter/terra-infrastructure": "/assets/img/terra-pa-plats.webp", "/produkter/reed": "/assets/img/reed-sove-maskin.webp" };
  const rows = items.map((it) => {
    const pt = ctx.tr(it.href, ctx.lang) || ctx.tr(it.href, ctx.defaultLang) || {}, name = it.title || titleOf(ctx, it.href), pg = ctx.pages.get(it.href) || {};
    const slug = it.href.split("/").pop(), photo = PHOTO[it.href] || `/assets/img/brand-photo-${slug}.webp`;
    return { it, name, pg, photo, desc: String(pt.description || pt.summary || "").replace(/\s+/g, " ").trim() };
  });
  const lis = rows.map((r, i) => `<li style="--i:${i}"><a class="lgrid__a${i ? "" : " is-hot"}" href="${esc(localizeHref(ctx, r.it.href))}" data-k="${i}" aria-label="${esc(r.name)}">${imgTag(ctx, r.pg.menuLogo || r.pg.logo || r.it.image, "", { sizes: "120px" }).replace('loading="lazy"', 'loading="eager"')}</a></li>`).join("");
  const pics = rows.map((r, i) => `<a class="lshow__pic${i ? "" : " is-on"}" data-k="${i}" href="${esc(localizeHref(ctx, r.it.href))}" tabindex="-1" aria-hidden="${i ? "true" : "false"}">${imgTag(ctx, r.photo, r.name, { sizes: "(min-width: 900px) 560px, 100vw" })}</a>`).join("");
  const caps = rows.map((r, i) => `<p class="lshow__cap${i ? "" : " is-on"}" data-k="${i}"><strong>${esc(r.name)}</strong><span>${esc(r.desc)}</span></p>`).join("");
  // the photo on the left, the logos on the right with the lit maker's name and line under them
  return `<figure class="lshow"><div class="lshow__stack">${pics}</div></figure><div class="lgrid" data-g="3"><ul class="lgrid__list">${lis}</ul><div class="lshow__caps lgrid__caps" aria-live="polite">${caps}</div></div>`;
}
function renderFaq(ctx, b) {
  const items = (b.items || []).filter((i) => i && i.q && i.a);
  if (!items.length) return "";
  return `<section class="faq">${b.title ? `<h2>${esc(b.title)}</h2>` : ""}<div class="faq__list">${items.map((i) => `<details class="faq__item"><summary>${esc(i.q)}</summary><div class="faq__a"><p>${ctx.edit ? i.a : localizeHtml(ctx, i.a)}</p></div></details>`).join("")}</div></section>`;
}

// A small map of Europe drawn by ourselves (src/data/europe-map.mjs): country shapes, the biggest cities and the pins of the block. No map service is
// used. The page holds the whole picture as one SVG (it also works without scripts); site.js adds moving, zooming and the card that opens on a pin.
// Block: center [lat, lon], span (how many degrees of longitude are in view at the start, default 28), zoomIn / zoomOut (steps from there, default 2 / 1),
// items [{ lat, lon, kind: "warehouse" | "workshop", title }].
// An isometric warehouse (2:1 view from the front corner): long wall with two roller doors, short wall with a door, flat roof. Built from numbers: s = size,
// the anchor (0, 0) is the middle of the footprint. Returns the drawing and its box (for the click area).
function isoWarehouse(s) {
  const c = 0.866, r = (n) => Math.round(n * 10) / 10;
  const vL = [-c * 27 * s, -0.5 * 27 * s], vR = [c * 18 * s, -0.5 * 18 * s], h = 13 * s;
  const cx = (vL[0] + vR[0]) / 2, cy = (vL[1] + vR[1]) / 2;
  const P = (a, b, z) => [r(a * vL[0] + b * vR[0] - cx), r(a * vL[1] + b * vR[1] - cy - z * s)];
  const path = (arr, fill, extra) => `<path d="M${arr.map((p) => p.join(" ")).join("L")}Z" fill="${fill}"${extra || ""}/>`;
  const edge = ' stroke="#fff" stroke-width="1.3" stroke-linejoin="round"';
  const left = [P(0, 0, 0), P(1, 0, 0), P(1, 0, 13), P(0, 0, 13)], right = [P(0, 0, 0), P(0, 1, 0), P(0, 1, 13), P(0, 0, 13)], roof = [P(0, 0, 13), P(1, 0, 13), P(1, 1, 13), P(0, 1, 13)];
  const roofIn = [P(0.07, 0.1, 13), P(0.93, 0.1, 13), P(0.93, 0.9, 13), P(0.07, 0.9, 13)];
  const door = (a0, a1) => [P(a0, 0, 0), P(a1, 0, 0), P(a1, 0, 9), P(a0, 0, 9)];
  const slat = (a0, a1, z) => `<path d="M${P(a0, 0, z).join(" ")}L${P(a1, 0, z).join(" ")}" stroke="#f37d03" stroke-width="${r(0.9 * s)}"/>`;
  const side = [P(0, 0.3, 0), P(0, 0.72, 0), P(0, 0.72, 7.5), P(0, 0.3, 7.5)];
  const all = [...left, ...right, ...roof];
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const box = [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) - Math.min(...xs) + 8, Math.max(...ys) - Math.min(...ys) + 12];
  const svg = `<ellipse cx="0" cy="${r(3 * s)}" rx="${r(26 * s)}" ry="${r(8 * s)}" fill="rgba(35,31,32,.22)"/>` +
    path(right, "#d96a00", edge) + path(left, "#f37d03", edge) + path(roof, "#fff1e0", edge) + path(roofIn, "#ffe0bd") +
    path(door(0.08, 0.44), "#fff") + path(door(0.56, 0.92), "#fff") + [3.5, 6.2].map((z) => slat(0.08, 0.44, z) + slat(0.56, 0.92, z)).join("") +
    path(side, "#fff1e0");
  return { svg, box };
}
const MAP_WAREHOUSE = isoWarehouse(1.35);
const MAP_VAN = '<ellipse cx="0" cy="1" rx="38" ry="3.2" fill="rgba(35,31,32,.24)"/><g class="map__vanbody"><path d="M-36 -32 Q-36 -38 -30 -38 H26 Q30.5 -38 33 -32.5 L37 -23 V-11 Q37 -9 34 -9 H-33 Q-36 -9 -36 -11 Z" fill="#f37d03"/><path d="M-36 -16 H37 V-11 Q37 -9 34 -9 H-33 Q-36 -9 -36 -11 Z" fill="#d96a00"/><path d="M12.8 -37 V-10" stroke="#c75f00" stroke-width="1"/><path d="M14.5 -34.5 H25.5 Q28 -34.5 29.5 -31 L33 -23.5 H14.5 Z" fill="#231f20"/><circle cx="23" cy="-28.2" r="4.6" fill="#ffd3a8"/><path d="M18 -29.3 Q23 -37.8 28 -29.3 Z" fill="#ffc400"/><rect x="17" y="-29.6" width="12" height="1.6" rx=".8" fill="#ffc400"/><circle cx="21.3" cy="-28" r=".75" fill="#231f20"/><circle cx="24.7" cy="-28" r=".75" fill="#231f20"/><path d="M20.5 -26 Q23 -23.6 25.5 -26" fill="none" stroke="#231f20" stroke-width="1.15" stroke-linecap="round"/><g transform="translate(-9 -27) rotate(-32) scale(.8)"><rect x="-13" y="-2.2" width="26" height="4.4" rx="2.2" fill="#fff"/><circle cx="-13" cy="0" r="6" fill="#fff"/><rect x="-21" y="-2.4" width="9" height="4.8" fill="#f37d03"/><circle cx="13" cy="0" r="4.2" fill="#fff"/><circle cx="13" cy="0" r="1.6" fill="#f37d03"/></g><rect x="34.2" y="-21" width="3" height="3.8" rx="1" fill="#ffe38a"/><rect x="-37.2" y="-21" width="1.9" height="4.2" fill="#d3262c"/></g><g class="map__vanwheels"><circle cx="-21" cy="-6.5" r="6.5" fill="#231f20"/><circle cx="-21" cy="-6.5" r="2.5" fill="#cfc8c0"/><circle cx="23" cy="-6.5" r="6.5" fill="#231f20"/><circle cx="23" cy="-6.5" r="2.5" fill="#cfc8c0"/></g>';
function renderMap(ctx, b) {
  const items = (b.items || []).filter((p) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)));
  if (!items.length) return "";
  const geo = ctx.mapGeo;
  const list = items.map((p) => `<li class="map__item map__item--${p.kind === "workshop" ? "w" : "l"}"><span class="map__ico">${p.kind === "workshop" ? ICON.van : ICON.warehouse}</span>${esc(p.title || "")}</li>`).join("");
  if (!geo) return `<figure class="map map--plain"><ul class="map__list">${list}</ul></figure>`; // the CMS preview has no map data
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const { shapes, project } = geo;
  const span = num(b.span, 28) * 10;
  const ctr = Array.isArray(b.center) && b.center.length === 2 ? project(num(b.center[1], 14.7), num(b.center[0], 58)) : project(14.7, 58);
  const cfg = { c: ctr.map((v) => Math.round(v * 10) / 10), w: span, zi: Math.round(num(b.zoomIn, 2)), zo: Math.round(num(b.zoomOut, 1)), f: shapes.frame };
  const vw = span, vh = Math.round((span * 3) / 4 * 10) / 10;
  const vb = [Math.round((ctr[0] - vw / 2) * 10) / 10, Math.round((ctr[1] - vh / 2) * 10) / 10, vw, vh].join(" ");
  const at = (x, y) => `translate(${x} ${y})`;
  const land = shapes.countries.map((c) => `<path class="map__c${c.home ? " is-home" : ""}" d="${c.d}"/>`).join("");
  const below = new Set(["Stockholm", "Göteborg", "Malmö"]);
  const cities = shapes.cities.map((c) => { const left = c.name === "København", under = below.has(c.name); return `<g class="map__city" data-s="${c.size}" transform="${at(c.x, c.y)}"><g class="map__fig"><circle r="2.6"/><text x="${under ? 0 : left ? -5 : 5}" y="${under ? 23 : 3.6}"${left ? ' text-anchor="end"' : under ? ' text-anchor="middle"' : ""}>${esc(c.name)}</text></g></g>`; }).join("");
  const pins = items.map((p, i) => [p, i]).sort((x, y) => (y[0].kind === "workshop") - (x[0].kind === "workshop")).map(([p, i]) => { const q = project(num(p.lon, 0), num(p.lat, 0)); const van = p.kind === "workshop"; return `<g class="map__pin map__pin--${van ? "w" : "l"}" transform="${at(Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10)}" data-i="${i}" data-t="${esc(p.title || "")}" tabindex="0" role="button" aria-label="${esc(p.title || "")}"><g class="map__fig"><rect class="map__hit" x="${van ? -40 : MAP_WAREHOUSE.box[0]}" y="${van ? -42 : MAP_WAREHOUSE.box[1]}" width="${van ? 80 : MAP_WAREHOUSE.box[2]}" height="${van ? 46 : MAP_WAREHOUSE.box[3]}" rx="8"/>${van ? MAP_VAN : MAP_WAREHOUSE.svg}</g></g>`; }).join("");
  const ui = ctx.ui;
  return `<figure class="map" data-map="${esc(JSON.stringify(cfg))}" data-lvl="0"><div class="map__view">` +
    `<svg class="map__svg" style="--ps:${Math.round((span / 700) * 10000) / 10000}" viewBox="${vb}" role="img" aria-label="${esc(b.alt || "")}" xmlns="http://www.w3.org/2000/svg"><rect class="map__sea" x="${shapes.frame[0] - 2000}" y="${shapes.frame[1] - 2000}" width="${shapes.frame[2] + 4000}" height="${shapes.frame[3] + 4000}"/><g class="map__land">${land}</g><g class="map__cities">${cities}</g><g class="map__pins">${pins}</g></svg>` +
    `<div class="map__pop" role="status" hidden></div>` +
    `<div class="map__zoom"><button type="button" class="map__zin" aria-label="${esc(ui.map_zoom_in || "Zooma in")}">+</button><button type="button" class="map__zout" aria-label="${esc(ui.map_zoom_out || "Zooma ut")}">\u2212</button></div></div>` +
    `<ul class="map__list">${list}</ul></figure>`;
}

// A machine picture that can turn into a live 3D model (src/js/viewer3d.js; the model file is only fetched when the visitor asks for it).
// Block: src (/assets/3d/x.bkm), poster (picture), alt, label, size (shown on the button, e.g. "1,1 MB")
const CUBE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 2.8 3.8 7.4v9.2l8.2 4.6 8.2-4.6V7.4zM3.8 7.4 12 12l8.2-4.6M12 12v9.2"/></svg>';
function renderModel3d(ctx, b) {
  if (!b.src || !b.poster) return "";
  const label = b.label || b.alt || "";
  const W = { sv: ["Visa i 3D", "Vrid, zooma och titta närmare"], es: ["Ver en 3D", "Gira, amplía y mira de cerca"], no: ["Vis i 3D", "Drei, zoom og se nærmere"] }[ctx.lang] || ["View in 3D", "Turn, zoom and take a closer look"];
  const go = W[0], note = W[1];
  return `<figure class="m3d" data-src="${esc(b.src)}" data-label="${esc(label)}"${b.yaw ? ` data-yaw="${esc(b.yaw)}"` : ""}${Array.isArray(b.variants) && b.variants.length > 1 ? ` data-variants="${esc(JSON.stringify(b.variants.map((x) => ({ name: x.name, src: x.src, yaw: x.yaw || 0 }))))}"` : ""}><div class="m3d__pic">${imgTag(ctx, b.poster, b.alt || label, { cls: "m3d__poster", sizes: "(min-width: 900px) 760px, 100vw", eager: true })}</div>` +
    `<button type="button" class="m3d__go">${CUBE}<span class="m3d__got"><strong>${esc(go)}</strong><small>${esc(note)}${b.size ? ` · ${esc(b.size)}` : ""}</small></span></button></figure>`;
}
function renderVideo(ctx, b) {
  const title = b.title || ctx.ui.video_play || "Video";
  const watch = `https://www.youtube.com/watch?v=${encodeURIComponent(b.id)}${b.start ? "&t=" + b.start + "s" : ""}`;
  const poster = ctx.ytThumb ? ctx.ytThumb(b.id) : null;
  return `<figure class="video${poster ? " video--poster" : ""}" data-yt="${esc(b.id)}"${b.start ? ` data-start="${esc(b.start)}"` : ""} data-title="${esc(title)}" data-watch="${esc(ctx.ui.video_watch || "Titta på YouTube")}">` +
    (poster ? `<img class="video__poster" src="${esc(poster)}" alt="" width="960" height="540" loading="lazy" decoding="async">` : "") +
    // like the YouTube player: title and channel at the top, the play button in the middle, the notice along the bottom
    `<button class="video__play" type="button"><span class="video__top">` +
    (b.title ? `<span class="video__title">${esc(b.title)}</span>` : "") +
    (b.channel ? `<span class="video__channel">${esc(b.channel)}</span>` : "") +
    `</span><span class="video__icon" aria-hidden="true"></span>` +
    `<span class="video__label">${esc(ctx.ui.video_play || "Spela upp video")}</span>` +
    `<span class="video__note">${esc(ctx.ui.video_notice || "")}</span></button>` +
    `<noscript><a href="${esc(watch)}" rel="noopener">${esc(ctx.ui.video_watch || "Titta på YouTube")}</a></noscript></figure>`;
}

// Data table. rows[0] is the header row (unless header:false). Optional `groups` [{text, span}] adds a banded
// header row above it (column groups such as "Hollow bar drilling"); `caption` is the table's title.
function renderTable(ctx, b) {
  const rows = b.rows || [];
  if (!rows.length) return "";
  const head = b.header !== false ? rows[0] : null;
  const body = head ? rows.slice(1) : rows;
  const off = head ? 1 : 0;
  const groups = (Array.isArray(b.groups) ? b.groups : []).filter((g) => g && Number(g.span) > 0);
  const colGroup = [];
  groups.forEach((g, gi) => { for (let k = 0; k < Number(g.span); k++) colGroup.push(gi); });
  const tone = (i) => (colGroup[i] === undefined ? "" : ` class="g${colGroup[i] % 4}${colGroup[i - 1] !== colGroup[i] ? " gs" : ""}"`);
  const grp = groups.length
    ? `<tr class="tbl__groups">${groups.map((g, gi) => `<th scope="colgroup" colspan="${Number(g.span)}" class="g${gi % 4}${gi ? " gs" : ""}">${esc(g.text || "")}</th>`).join("")}</tr>`
    : "";
  const th = head || grp
    ? `<thead>${grp}${head ? `<tr class="tbl__cols">${head.map((c, x) => `<th scope="col"${tone(x)}${editFld(ctx, `rows.0.${x}`)}>${esc(c)}</th>`).join("")}</tr>` : ""}</thead>`
    : "";
  const linkOf = (y) => (!ctx.edit && Array.isArray(b.links) && b.links[y] ? localizeHref(ctx, b.links[y]) : "");
  const tb = `<tbody>${body.map((r, y) => `<tr>${r.map((c, i) => (i === 0
    ? `<th scope="row"${editFld(ctx, `rows.${y + off}.${i}`)}>${linkOf(y) ? `<a href="${esc(linkOf(y))}">${esc(c)}</a>` : esc(c)}</th>`
    : `<td${tone(i)}${editFld(ctx, `rows.${y + off}.${i}`)}>${esc(c)}</td>`)).join("")}</tr>`).join("")}</tbody>`;
  // short numeric cells read better centred; text-heavy tables stay left-aligned
  const cells = body.flatMap((r) => r.slice(1));
  const avg = cells.length ? cells.reduce((n, c) => n + String(c).length, 0) / cells.length : 0;
  const centre = b.align === "center" || (b.align !== "left" && avg <= 16);
  const cls = ["table-wrap", groups.length ? "table-wrap--groups" : "", centre ? "table-wrap--center" : "", b.narrow ? "table-wrap--narrow" : "", b.compact ? "table-wrap--compact" : ""].filter(Boolean).join(" ");
  const nCols = Math.max(...rows.map((r) => r.length)), canCompare = !ctx.edit && b.compare !== false && body.length >= 3 && nCols >= 3;
  const cmpUi = canCompare ? " data-compare data-cmp=\"" + esc(JSON.stringify(Object.fromEntries(Object.entries(ctx.ui).filter(([k]) => k.startsWith("cmp_"))))) + "\"" : "";
  return `<div class="${cls}" tabindex="0" role="region" aria-label="${esc(b.caption || ctx.ui.table_label || "Tabell")}"${cmpUi}><table>${b.caption ? `<caption>${esc(b.caption)}</caption>` : ""}${th}${tb}</table></div>`;
}

// Technical data sheet: intro + one table per group (label | metric | imperial)
function renderDatasheet(ctx, b) {
  const groups = (b.groups || []).map((g, gi) => {
    const hasUs = g.rows.some((r) => r.us);
    const hasMetric = g.rows.some((r) => r.metric);
    const head = hasUs
      ? `<thead><tr><th scope="col"><span class="sr-only">${esc(ctx.ui.spec_property || "Egenskap")}</span></th>${hasMetric ? `<th scope="col">${esc(ctx.ui.spec_metric || "Metriskt")}</th>` : ""}${hasUs ? `<th scope="col">${esc(ctx.ui.spec_us || "Imperial")}</th>` : ""}</tr></thead>`
      : "";
    return `<div class="spec">${g.title ? `<h3 class="spec__title"${editFld(ctx, `groups.${gi}.title`)}>${esc(g.title)}</h3>` : ""}<table>${head}<tbody>${g.rows.map((r, ri) =>
      `<tr><th scope="row"${editFld(ctx, `groups.${gi}.rows.${ri}.label`)}>${esc(r.label)}</th>${hasMetric ? `<td${editFld(ctx, `groups.${gi}.rows.${ri}.${r.metric === undefined && r.value !== undefined ? "value" : "metric"}`)}>${esc(r.metric || r.value || "")}</td>` : ""}${hasUs ? `<td class="spec__us"${editFld(ctx, `groups.${gi}.rows.${ri}.us`)}>${esc(r.us || "")}</td>` : ""}</tr>`).join("")}</tbody></table></div>`;
  }).join("");
  const intro = (b.intro || []).map((p, j) => `<p${editFld(ctx, `intro.${j}`, "inline")}>${ctx.edit ? p : localizeHtml(ctx, p)}</p>`).join("");
  return `<section class="datasheet"><h2${editFld(ctx, "title")}>${esc(b.title || ctx.ui.technical_data || "Teknisk data")}</h2>` +
    (b.tagline ? `<p class="datasheet__tag"${editFld(ctx, "tagline")}>${esc(b.tagline)}</p>` : "") +
    (intro ? `<div class="datasheet__intro">${intro}</div>` : "") +
    (groups ? `<div class="spec-grid">${groups}</div>` : "") +
    (b.note ? `<p class="datasheet__note"${editFld(ctx, "note")}>${esc(b.note)}</p>` : "") +
    (b.source ? `<p class="datasheet__source"${editFld(ctx, "source")}>${esc(b.source)}</p>` : "") + `</section>`;
}

function hoursText(ctx) {
  const h = (ctx.site.contact || {}).hours;
  if (!h || !h.opens || !h.closes) return "";
  return `${ctx.ui.hours_weekdays || "Måndag-fredag"} ${h.opens}-${h.closes}`;
}

function renderContact(ctx) {
  const c = ctx.site.contact || {};
  const parts = [];
  if (c.person && c.person.name) parts.push(`<li><span class="contact__label">${esc(ctx.ui.contact_person || "Kontaktperson")}</span><span>${esc(c.person.name)}</span></li>`);
  if (c.email) parts.push(`<li><span class="contact__label">${esc(ctx.ui.contact_email || "E-post")}</span><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>`);
  for (const p of c.phones || []) parts.push(`<li><span class="contact__label">${esc(p.label || ctx.ui.contact_phone || "Telefon")}</span><a href="${esc(telHref(p.value))}">${esc(phoneText(ctx, p.value))}</a></li>`);
  if (c.address) parts.push(`<li><span class="contact__label">${esc(ctx.ui.contact_address || "Adress")}</span><span>${esc(c.address)}</span></li>`);
  const hours = hoursText(ctx);
  if (hours) parts.push(`<li><span class="contact__label">${esc(ctx.ui.contact_hours || "Kontorstid")}</span><span>${esc(hours)}</span></li>`);
  const social = (ctx.site.social || []).map((s) => `<a class="social__link ext" href="${esc(s.url)}" rel="noopener me" target="_blank">${esc(s.name)}${extLabel(ctx)}</a>`).join("");
  return `<div class="contact"><ul class="contact__list">${parts.join("")}</ul>` +
    (social ? `<p class="contact__social">${social}</p>` : "") +
    `<p class="contact__org">${esc(ctx.site.legalName || ctx.site.name)}${ctx.site.orgNumber ? ` · ${esc(ctx.ui.org_no || "Org.nr")} ${esc(ctx.site.orgNumber)}` : ""}</p></div>`;
}

function renderChips(ctx, b) {
  return `<section class="chips">${b.title ? `<h2${editFld(ctx, "title")}>${esc(b.title)}</h2>` : ""}<ul class="chips__list">${(b.items || []).map((i, j) => `<li${editFld(ctx, `items.${j}`)}>${esc(i)}</li>`).join("")}</ul></section>`;
}

// Key figure that sits at the bottom right of the text above it (consumption of a product): label, big value, unit, small note
function renderStat(ctx, b) {
  const f = (n, v, cls, tag = "span") => (v || ctx.edit ? `<${tag} class="${cls}"${editFld(ctx, n)}>${esc(v || "")}</${tag}>` : "");
  return `<aside class="stat" aria-label="${esc(b.label || "")}"><div class="stat__card">${f("label", b.label, "stat__label")}<p class="stat__main"><b class="stat__value"${editFld(ctx, "value")}>${esc(b.value || "")}</b>${f("unit", b.unit, "stat__unit")}</p>${f("meta", b.meta, "stat__meta", "p")}${f("note", b.note, "stat__note", "p")}</div></aside>`;
}

function renderCta(ctx, b) {
  const href = b.href ? localizeHref(ctx, b.href) : "";
  const label = ctx.edit ? `<span${editFld(ctx, "button")}>${esc(b.button || ctx.ui.contact_us || "Kontakta oss")}</span>` : esc(b.button || ctx.ui.contact_us || "Kontakta oss");
  return `<section class="cta"><div class="container cta__inner"><div class="cta__text"><h2${editFld(ctx, "title")}>${esc(b.title || "")}</h2>${b.text || ctx.edit ? `<p${editFld(ctx, "text")}>${esc(b.text || "")}</p>` : ""}</div>` +
    (href ? `<a class="btn btn--light" href="${esc(href)}">${label}${ICON.arrow}</a>` : "") + `</div></section>`;
}

// One document row: thumbnail, name, meta, View + Download
// the language of a brochure is shown on its own (meta line), so a tag such as "(ENG)" or "(PDF, engelska)" at the end of the name goes
const DOC_TAG = /\s*\((?:pdf,?\s*)?(?:eng|en|sv|se|de|fi|english|engelska|swedish|svenska|engelsk|svensk|inglés|ingles|sueco|englisch)\)\s*$/i;
const docName = (t) => String(t || "").replace(DOC_TAG, "").trim() || String(t || "");
const docLang = (ctx, b) => b.lang || (!/^https?:/.test(b.href || "") && ctx.docInfo && ctx.docInfo(b.href) ? ctx.docInfo(b.href).lang : null) || null;
const langName = (ctx, code) => String(code).split("+").map((c) => { try { const n = new Intl.DisplayNames([ctx.lang || "sv"], { type: "language" }).of(c); return n ? n.charAt(0).toUpperCase() + n.slice(1) : ""; } catch { return ""; } }).filter(Boolean).join(" / ");
function renderDoc(ctx, b) {
  const external = b.external || /^https?:/.test(b.href || "");
  const info = !external && ctx.docInfo ? ctx.docInfo(b.href) : null;
  const size = !external && ctx.fileSize ? ctx.fileSize(b.href) : null;
  const meta = ["PDF"];
  const lg = docLang(ctx, b); if (lg) meta.push(langName(ctx, lg));
  if (info && info.pages) meta.push(`${info.pages} ${info.pages === 1 ? ctx.ui.page_one || "sida" : ctx.ui.page_many || "sidor"}`);
  if (size) meta.push(fmtSize(size));
  const view = external ? b.href : localizeHref(ctx, b.href);
  const dl = external && b.driveId ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(b.driveId)}` : view;
  const thumb = info && info.thumb
    ? `<img src="${esc(info.thumb)}" alt="" loading="lazy" decoding="async" width="${info.thumbW || 120}" height="${info.thumbH || 160}">`
    : ICON.pdf;
  const dattr = ctx.edit && b.__i != null ? ` data-bk-i="${b.__i}" data-bk-type="button"` : "";
  return `<li class="doc"${dattr}><a class="doc__thumb" href="${esc(view)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">${thumb}</a>` +
    `<div class="doc__info"><span class="doc__name"${editFld(ctx, "text")}>${esc(ctx.edit ? b.text : docName(b.text))}</span><span class="doc__meta">${esc(meta.join(" · "))}</span></div>` +
    `<div class="doc__actions"><a class="btn btn--sm" href="${esc(view)}" target="_blank" rel="noopener">${ICON.eye}<span>${esc(ctx.ui.doc_view || "Visa")}</span><span class="sr-only"> ${esc(b.text)}</span></a>` +
    `<a class="btn btn--sm btn--ghost" href="${esc(dl)}"${external ? ' rel="noopener"' : " download"}>${ICON.down}<span>${esc(ctx.ui.download || "Ladda ner")}</span><span class="sr-only"> ${esc(b.text)}</span></a></div></li>`;
}

// Two-column section: left / right hold ordinary blocks. ratio: "60-40" (default), "40-60", "50-50", "between".
function renderColumns(ctx, b) {
  const side = (key) => (b[key] || []).map((nb, j) => {
    const prev = ctx._fp;
    ctx._fp = `${prev || ""}${key}.${j}.`;
    try { return renderBlockInner(ctx, nb); } finally { ctx._fp = prev; }
  }).join("\n");
  const ratio = ["60-40", "40-60", "50-50", "between"].includes(b.ratio) ? b.ratio : "60-40";
  return `<div class="cols cols--${ratio}${b.valign === "center" ? " cols--center" : ""}"><div class="cols__a">${side("left")}</div><div class="cols__b">${side("right")}</div></div>`;
}

const SOCIAL_ICON = {
  youtube: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="#fff" fill-rule="evenodd" d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="#fff" d="M13.5 21v-8h2.7l.5-3.2h-3.2V7.8c0-.9.4-1.6 1.7-1.6h1.6V3.4c-.3 0-1.3-.1-2.4-.1-2.5 0-4.1 1.5-4.1 4.2v2.3H7.6V13h2.7v8z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="1.9" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".7" fill="#fff"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="#fff" d="M5.2 9.4h3.1V19H5.2zM6.8 4.6a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zM10.4 9.4h3v1.3c.5-.8 1.5-1.5 3-1.5 3.1 0 3.7 2 3.7 4.700V19H17v-4.600c0-1.100 0-2.500-1.500-2.500s-1.800 1.200-1.800 2.400V19h-3.300z"/></svg>'
};
// A row of small "module" cards side by side: picture, title, short text, bullet points, link and optional brochure.
// layout "cards": picture on top, up to three per row. layout "compact": picture left, text right, two per row.
// "You might also be interested in": a slim rail of linked pages. Picture, title and brand come from the target page unless
// the item overrides them. Items marked "mutual" also show up, automatically, on the page they point to (ctx.incomingRelated).
function relatedInfo(ctx, it) {
  const ext = /^https?:/.test(it.href || "");
  if (ext) return { title: it.title || it.href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), sub: it.text || "", image: it.image || "" };
  const p = it.href.split(/[?#]/)[0];
  const segs = p.split("/").filter(Boolean);
  const brand = segs.length >= 3 ? navTitleOf(ctx, "/" + segs[0] + "/" + segs[1]) : "";
  let image = it.image || "";
  if (!image) {
    const par = "/" + segs.slice(0, -1).join("/");
    const pt = ctx.tr(par, ctx.lang) || ctx.tr(par, ctx.defaultLang);
    for (const x of flatBlocks((pt && pt.blocks) || [])) if ((x.type === "cards" || x.type === "modules") && !image) for (const c of x.items || []) if (c.image && c.href && c.href.split(/[?#]/)[0] === p) { image = c.image; break; }
  }
  if (!image) { const pg = ctx.pages.get(p); if (pg && pg.hero && pg.hero.image) image = pg.hero.image; }
  if (!image) {
    const t = ctx.tr(p, ctx.lang) || ctx.tr(p, ctx.defaultLang);
    const im = t && flatBlocks(t.blocks || []).find((x) => (x.type === "image" && x.src && !x.href) || (x.type === "carousel" && x.items && x.items[0]) || (x.type === "compare" && x.src));
    if (im) image = im.type === "carousel" ? im.items[0].src : im.src;
  }
  return { title: it.title || navTitleOf(ctx, p), sub: it.text || brand, image };
}
// "Which model for my size?": every model is a bar on a shared scale (hole size in mm). Layouts: bars (default), selector (bars plus
// a slider that marks a size and lists the models that fit) and matrix (stepped table of the size brackets each model covers).
let _rcId = 0;
function renderRangeChart(ctx, b) {
  const rows = (b.items || []).filter((it) => it && it.label && Number.isFinite(Number(it.min)) && Number.isFinite(Number(it.max)) && String(it.min) !== "" && String(it.max) !== "" && Number(it.max) >= Number(it.min))
    .map((it) => ({ ...it, min: Number(it.min), max: Number(it.max) }));
  if (!rows.length) return "";
  if (b.sort !== false) rows.sort((x, y) => x.min - y.min || x.max - y.max);
  const u = ctx.ui, unit = b.unit || "mm";
  const step = Math.max(1, Number(b.step) || 25);
  const top = Math.max(step, Math.ceil(Math.max(...rows.map((r) => r.max)) / step) * step);
  const layout = b.layout === "selector" || b.layout === "matrix" ? b.layout : "bars";
  const id = "rc" + ++_rcId;
  const pct = (v) => ((v / top) * 100).toFixed(2);
  const fmt = (r) => (r.min === r.max ? String(r.min) : r.min + "-" + r.max) + " " + unit;
  // small picture of the model (the same finished square as in the products menu: already multiplied onto the panel colour)
  const icoOf = (r) => {
    if (layout === "matrix" || !r.href || /^https?:/.test(r.href)) return "";
    const info = relatedInfo(ctx, { href: r.href });
    const im = info.image && ctx.image(info.image);
    if (!im) return "";
    return im.menu ? `<img class="rc__ico" src="/assets/img/${esc(im.name)}-menu.webp" width="30" height="30" alt="" loading="lazy" decoding="async">` : "";
  };
  const label = (r) => (r.href ? `<a class="rc__label" href="${esc(localizeHref(ctx, r.href))}">${esc(r.label)}</a>` : `<span class="rc__label">${esc(r.label)}</span>`);
  const head = `<h2 class="rc__title"${editFld(ctx, "title")}>${esc(b.title || u.rc_title || "Vilken modell passar ditt mått?")}</h2>` +
    (b.intro || ctx.edit ? `<p class="rc__intro"${editFld(ctx, "intro")}>${esc(b.intro || "")}</p>` : "");
  const foot = b.note || ctx.edit ? `<p class="rc__note"${editFld(ctx, "note")}>${esc(b.note || "")}</p>` : "";
  if (layout === "matrix") {
    const bins = []; for (let s = 0; s < top; s += step) bins.push([s, s + step]);
    const first = bins.findIndex(([s, e]) => rows.some((r) => r.max > s && r.min < e));
    const use = bins.slice(Math.max(0, first));
    const th = use.map(([s, e]) => `<th scope="col">${s}-${e}</th>`).join("");
    const body = rows.map((r) => `<tr><th scope="row">${label(r)}<span class="rc__sub">${esc(fmt(r))}</span></th>` + use.map(([s, e]) => {
      const cov = r.max > s && r.min < e;
      const full = r.min <= s && r.max >= e;
      return `<td class="${cov ? (full ? "is-full" : "is-part") : ""}"${cov ? ` aria-label="${esc(r.label)} ${s}-${e} ${esc(unit)}"` : ""}>${cov ? "<span></span>" : ""}</td>`;
    }).join("") + "</tr>").join("");
    return `<section class="rc rc--matrix">${head}<div class="rc__scroll" tabindex="0" role="region" aria-label="${esc(b.title || u.rc_title || "")}"><table class="rc__matrix"><thead><tr><th scope="col">${esc(u.rc_hole || "Hålstorlek")} (${esc(unit)})</th>${th}</tr></thead><tbody>${body}</tbody></table></div>${foot}</section>`;
  }
  const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
  const axis = ticks.map((v, i) => `<span style="left:${pct(v)}%"${i === 0 ? ' class="is-first"' : i === ticks.length - 1 ? ' class="is-last"' : ""}>${v}</span>`).join("");
  const body = rows.map((r) => {
    const w = r.max - r.min, wide = (w / top) * 100 >= 22;
    const bar = `<span class="rc__bar${wide ? "" : " rc__bar--out"}${(w / top) * 100 >= 45 ? " rc__bar--big" : ""}" style="left:${pct(r.min)}%;width:${Math.max(((w / top) * 100), 1.2).toFixed(2)}%"><span class="rc__val">${esc(fmt(r))}</span></span>`;
    return `<li class="rc__row" data-min="${r.min}" data-max="${r.max}"><span class="rc__lab">${icoOf(r)}${label(r)}</span><div class="rc__track">${bar}</div></li>`;
  }).join("");
  // the slider starts a little below the smallest model and opens on a size that fits at least one model
  const lo = Math.max(0, Math.floor((Math.min(...rows.map((r) => r.min)) - 5) / 5) * 5);
  const sstep = top > 300 ? 5 : 1;
  const mid = Math.round((rows[0].min + rows[0].max) / 2 / sstep) * sstep;
  const pick = layout === "selector"
    ? `<div class="rc__pick"><label for="${id}">${esc(u.rc_pick || "Ditt hål")}</label><output class="rc__out" for="${id}"></output><div class="rc__slider"><input id="${id}" type="range" min="${lo}" max="${top}" step="${top > 300 ? 5 : 1}" value="${mid}"><span class="rc__hand" aria-hidden="true">${ICON.hand}</span></div><p class="rc__result" aria-live="polite" data-fits="${esc(u.rc_fits || "Passar")}" data-none="${esc(u.rc_none || "Ingen modell täcker detta mått")}" data-unit="${esc(unit)}"></p></div>`
    : "";
  // masts that fit: every mast of the list, lit up by site.js for the machines that cover the chosen size (data-for = the models it takes)
  const mm = layout === "selector" && b.masts && (b.masts.items || []).length ? b.masts : null;
  const mastsHtml = mm ? `<div class="rc__masts" data-masts data-more="${esc(mm.more || "")}" data-none="${esc(mm.none || "")}" data-hint="${esc(mm.hint || "")}" data-for-label="${esc(mm.forLabel || "")}"><h3 class="rc__mtitle">${esc(mm.title || "")}</h3><p class="rc__mhint" aria-live="polite">${esc(mm.hint || "")}</p><ul class="rc__mlist">` +
    mm.items.map((m) => {
      const im = m.image && ctx.image(m.image);
      const thumb = im && im.menu ? `<img src="/assets/img/${esc(im.name)}-menu.webp" width="44" height="44" alt="" loading="lazy" decoding="async">` : m.image ? imgTag(ctx, m.image, "", { cls: "rc__mimg", sizes: "44px" }) : "";
      return `<li class="rc__mast" data-for="${esc((m.for || []).join(" "))}"><a href="${esc(localizeHref(ctx, m.href))}"><span class="rc__mthumb">${thumb}</span><span class="rc__mtxt"><b>${esc(m.title)}</b><small>${esc(m.sub || "")}</small><em class="rc__mfor"></em></span><span class="rc__mbadge">${esc(mm.fit || "")}</span></a></li>`;
    }).join("") + "</ul></div>" : "";
  return `<section class="rc rc--${layout}"${layout === "selector" ? ' data-rc="selector"' : ""} data-top="${top}" style="--top:${top};--ticks:${ticks.length - 1}">${head}${pick}<div class="rc__chart"><div class="rc__axis" aria-hidden="true"><span class="rc__unit">${esc(u.rc_hole || "Hålstorlek")} (${esc(unit)})</span><div class="rc__scale">${axis}</div></div><ol class="rc__rows">${body}</ol>${layout === "selector" ? '<span class="rc__marker" aria-hidden="true"></span>' : ""}</div>${mastsHtml}${foot}${layout === "selector" ? `<p class="rc__caution">${ICON.info}<span${editFld(ctx, "caution")}>${esc(b.caution || u.rc_caution || "")}</span></p>` : ""}</section>`;
}

const SEE_ALSO = new Set(["Se även", "See also", "Véase también", "Ver también", "Se også", "Taip pat žiūrėkite", "Skatiet arī", "Vaata ka", "См. также"]);
function renderRelated(ctx, b) {
  const extra = ctx._relExtra || [];
  ctx._relExtra = [];
  const seen = new Set();
  const items = [...(b.items || []), ...extra].filter((it) => {
    if (!it || !it.href || seen.has(it.href)) return false;
    seen.add(it.href);
    return /^https?:/.test(it.href) || (ctx.pages.has(it.href.split(/[?#]/)[0]) && shown(ctx, it.href.split(/[?#]/)[0]));
  });
  if (!items.length) return "";
  for (let i = 0; i < items.length; i++) {
    const a = items[i].href, j = items.findIndex((x, k) => k > i && a.startsWith(x.href) && /^[a-z]{1,3}$/i.test(a.slice(x.href.length)));
    if (j > i) { items.splice(i, 0, items.splice(j, 1)[0]); i++; }
  }
  const title = (b.title && !SEE_ALSO.has(b.title) ? b.title : "") || ctx.ui.related_title || "Andra tittade även på";
  const tiles = items.map((it) => {
    const ext = /^https?:/.test(it.href);
    const href = ext ? it.href : localizeHref(ctx, it.href);
    const info = relatedInfo(ctx, it);
    const img = info.image ? imgTag(ctx, info.image, "", { cls: "rel__img", sizes: "80px" }) : "";
    return `<a class="rel__item" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ""}><span class="rel__thumb">${img}</span><span class="rel__txt"><span class="rel__t">${esc(info.title)}</span>${info.sub ? `<span class="rel__s">${esc(info.sub)}</span>` : ""}</span><span class="rel__arrow">${ext ? ICON.external : ICON.arrow}</span></a>`;
  }).join("");
  return `<section class="related"><h2 class="related__title"${editFld(ctx, "title")}>${esc(title)}</h2><div class="related__rail">${tiles}</div></section>`;
}

// A short line about a page, for a card that has no text of its own: the page's description, cut at a word near 130 characters.
function shortAbout(ctx, href) {
  const t = ctx.tr(href, ctx.lang) || {};
  const s = String(t.description || t.lead || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  if (s.length <= 140) return s;
  const cut = s.slice(0, 130), sp = cut.lastIndexOf(" ");
  return (sp > 80 ? cut.slice(0, sp) : cut).replace(/[,;:.\s]+$/, "") + "…";
}
// the facts on a product card: the name of the built-in pump (ZMP …) is left out, the card is about the plant
const facts = (it) => (it.bullets || []).filter((x) => !/^ZMP\s*\d/i.test(String(x).trim()));
function renderModules(ctx, b) {
  const items = (b.items || []).filter((it) => it && !(it.href && ctx.pages && ctx.pages.has(it.href) && !shown(ctx, it.href)));
  if (!items.length) return "";
  // picture tiles that each open a product page become cards (not in the editor, not for drawings or single pictures)
  if (!ctx.edit && b.layout === "tiles" && !b.zoom && !b.narrow && items.length > 1 && items.every((it) => it.href && !/^https?:/.test(it.href) && ctx.pages.has(it.href.split(/[?#]/)[0]))) {
    return renderCards(ctx, { type: "cards", fit: Number(b.columns) === 3 || items.length === 3, items: items.map((it) => ({ href: it.href, title: it.title, image: it.image, alt: it.alt, width: it.width, height: it.height, text: it.text || (facts(it).length ? "" : shortAbout(ctx, it.href)), stats: facts(it) })) });
  }
  const layout = b.layout === "compact" ? "compact" : b.layout === "tiles" ? "tiles" : "cards";
  const cols = Math.max(1, Math.min(4, Number(b.columns) || (layout === "compact" ? 2 : Math.min(items.length, 3))));
  const lvl = ctx._cardLevel || 3;
  const more = esc(ctx.ui.read_more || "Läs mer");
  const li = items.map((it, i) => {
    const href = it.href ? (/^https?:/.test(it.href) ? it.href : localizeHref(ctx, it.href)) : "";
    const minfo = it.image && !ctx.edit && layout !== "tiles" ? ctx.image(it.image) : null;
    const mbaked = !!(minfo && minfo.tilesq) && !b.photo; // photo modules show the whole photo, not the square tile
    const img = mbaked ? `<img class="module__img" src="/assets/img/${esc(minfo.name)}-tilesq.webp" width="640" height="640" alt="${esc(it.alt || it.title || "")}" loading="lazy" decoding="async">` : it.image ? imgTag(ctx, it.image, it.alt || it.title || "", { cls: "module__img", sizes: layout === "compact" ? "180px" : layout === "tiles" ? "(min-width: 900px) 560px, 100vw" : "(min-width: 900px) 330px, 90vw" }) : "";
    const media = img ? (href ? `<a class="module__media${mbaked ? " module__media--tile" : ""}${it.fit === "contain" ? " module__media--contain" : ""}" href="${esc(href)}" tabindex="-1" aria-hidden="true">${img}</a>` : `<span class="module__media${mbaked ? " module__media--tile" : ""}${it.fit === "contain" ? " module__media--contain" : ""}">${img}</span>`) : "";
    const title = it.title ? `<h${lvl} class="module__title"${editFld(ctx, `items.${i}.title`)}>${href ? `<a href="${esc(href)}">${esc(it.title)}</a>` : esc(it.title)}</h${lvl}>` : "";
    const text = it.text || ctx.edit ? `<p class="module__text"${editFld(ctx, `items.${i}.text`)}>${esc(it.text || "")}</p>` : "";
    const bullets = (it.bullets || []).length ? `<ul class="module__list">${it.bullets.map((x) => `<li>${ctx.edit ? esc(x) : localizeHtml(ctx, x)}</li>`).join("")}</ul>` : "";
    let doc = "";
    if (it.doc && it.doc.href) {
      const ext = /^https?:/.test(it.doc.href);
      const view = ext ? it.doc.href : localizeHref(ctx, it.doc.href);
      const dl = ext && it.doc.driveId ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(it.doc.driveId)}` : view;
      doc = `<span class="module__doc"><span class="module__doc-name">${esc(it.doc.text || ctx.ui.documents || "PDF")}</span>` +
        `<a class="btn btn--sm btn--ghost" href="${esc(view)}" target="_blank" rel="noopener">${ICON.eye}<span>${esc(ctx.ui.doc_view || "Visa")}</span></a>` +
        `<a class="btn btn--sm btn--ghost" href="${esc(dl)}"${ext ? ' rel="noopener"' : " download"}>${ICON.down}<span>${esc(ctx.ui.download || "Ladda ner")}</span></a></span>`;
    }
    const isExt = /^https?:/.test(it.href || "");
    const go = href && b.more !== false
      ? (isExt
        ? `<a class="module__more" href="${esc(href)}" target="_blank" rel="noopener"><span>${it.cta ? esc(it.cta) : more}</span>${ICON.external}</a>`
        : `<a class="module__more" href="${esc(href)}"><span>${it.cta ? esc(it.cta) : more}</span>${ICON.arrow}</a>`)
      : "";
    return `<li class="module">${media}<div class="module__body">${title}${text}${bullets}${go || doc ? `<div class="module__actions">${go}${doc}</div>` : ""}</div></li>`;
  }).join("");
  return `<ul class="modules modules--${layout}${b.square ? " modules--sq" : ""}${b.narrow ? " modules--narrow" : ""}${b.zoom ? " modules--zoom" : ""}${b.photo ? " modules--photo" : ""}" style="--cols:${cols}">${li}</ul>`;
}

// ---------- Hyrespark (rental fleet) ----------
// A shop-like list of the machines that can be rented (block "rental") and one page per rental machine (block "rentitem", child pages
// /hyrespark/<id>): filters (category, maker, available only), sorting, and a request list the visitor fills like a cart and sends as one
// rental request through the quote form (/offert?hyr=<text>). A machine that cannot be rented right now stays listed, greyed out.
// Everything is in the page for search engines and without scripts (every machine then has a direct "request a rental quote" link);
// site.js adds the filters, the request list, the galleries and the picture viewer. The list lives only in this browser tab.
// The list has five looks for comparison (data-v a to e: grid, list, table, catalogue, gallery), switched in the preview pill or ?hyrv=.
const rentSlug = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const rentId = (it, i) => rentSlug(it.id || it.title || (it.href || "").split("/").pop()) || "m" + i;
const rentOut = (it) => !!(it && (it.out || it.status === "out"));
// every machine of the fleet in this language: by product page (href) and by id, with the page of its own (if there is one)
function rentalIndex(ctx) {
  const key = "_rent_" + ctx.lang;
  if (ctx[key]) return ctx[key];
  const byHref = new Map(), byId = new Map();
  for (const p of ctx.pages.keys()) {
    if (!shown(ctx, p)) continue;
    const t = ctx.tr(p, ctx.lang);
    for (const b of flatBlocks((t && t.blocks) || [])) if (b && b.type === "rental") (b.items || []).forEach((it, i) => {
      if (!it || !it.title) return;
      const id = rentId(it, i), own = p + "/" + id;
      const rec = { id, it, i, block: b, list: p, page: ctx.pages.has(own) && shown(ctx, own) ? own : "", out: rentOut(it), title: it.title };
      if (!byId.has(id)) byId.set(id, rec);
      if (it.href && !byHref.has(it.href)) byHref.set(it.href, rec);
    });
  }
  return (ctx[key] = { byHref, byId, get: (h) => byHref.get(h) });
}
const rentQuoteHref = (ctx, text) => localizeHref(ctx, "/offert") + "?hyr=" + encodeURIComponent(text);
const X_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const LIST_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l1 2h3v14H5V6h3z"/><path d="M9 11h6M9 15h4"/></svg>';
// the picture of a machine: the finished square (on white) for product pictures, the photo itself for own photos (cover)
function rentImg(ctx, it, cls, sizes, raw) {
  const image = it.image || (it.href ? relatedInfo(ctx, { href: it.href }).image : "");
  if (!image) return { html: "", src: "" };
  const info = !it.cover && !raw ? ctx.image(image) : null; // raw: the picture itself, not the finished square
  const alt = it.alt || it.title;
  if (info && info.tilesq) { const src = `/assets/img/${info.name}-tilesq.webp`; return { src, html: `<img class="${cls}" src="${esc(src)}" width="640" height="640" alt="${esc(alt)}" loading="lazy" decoding="async">` }; }
  const html = imgTag(ctx, image, alt, { cls, sizes });
  const m = /\ssrc="([^"]+)"/.exec(html);
  return { html, src: m ? m[1].replace(/&amp;/g, "&") : image };
}
// the options of one machine (tick boxes) and the add / quote buttons; shared by the cards and the machine page
function rentOpts(ctx, it, block) {
  if (rentOut(it)) return "";
  const opts = new Map(((block && block.options) || []).filter((o) => o && o.key && o.title).map((o) => [o.key, o]));
  return (it.options || []).map((k) => opts.get(k)).filter(Boolean).map((o) =>
    `<label class="rcard__opt"><input type="checkbox" data-opt="${esc(o.key)}" data-opt-name="${esc(o.title)}"><span><span class="rcard__optk">${esc(ctx.ui.rent_option || "Tillval")}:</span> ${o.href ? `<a href="${esc(localizeHref(ctx, o.href))}">${esc(o.title)}</a>` : esc(o.title)}${o.text ? `<small>${esc(o.text)}</small>` : ""}</span></label>`).join("");
}
function rentActs(ctx, it, big) {
  const T = (k, d) => esc(ctx.ui[k] || d);
  if (rentOut(it)) return `<p class="rcard__na">${T("rent_out_btn", "Kan inte hyras just nu")}</p>`;
  return `<div class="rcard__acts"><button type="button" class="btn${big ? "" : " btn--sm"} rcard__add" data-rent-add aria-pressed="false" hidden><span class="rcard__add-t">${T("rent_add", "Lägg i förfrågan")}</span><span class="rcard__add-d">${ICON.check}${T("rent_added", "I förfrågan")}</span></button>` +
    `<a class="btn${big ? "" : " btn--sm"} btn--ghost rcard__quote" href="${esc(rentQuoteHref(ctx, it.title))}">${T("rent_quote", "Begär hyrofferta")}</a></div>`;
}
// the request list (slides in from the side), the bar at the bottom and the picture viewer: once per page
function rentCart(ctx) {
  const T = (k, d) => esc(ctx.ui[k] || d);
  const lens = String(ctx.ui.rent_len_opts || "1 dag|1 vecka|2 veckor|1 månad|Längre eller vet inte än").split("|");
  return `<div class="rent__cart" data-rent-cart hidden role="dialog" aria-labelledby="rent-cart-h" tabindex="-1"><div class="rent__cart-in">` +
    `<div class="rent__cart-head"><h2 id="rent-cart-h">${T("rent_cart", "Din hyrförfrågan")}</h2><button type="button" class="icon-btn rent__x" data-rent-close aria-label="${T("rent_close", "Stäng")}">${X_ICON}</button></div>` +
    `<ul class="rent__lines"></ul><p class="rent__empty">${T("rent_cart_empty", "Inga maskiner valda än.")}</p>` +
    `<div class="rent__form"><p class="qf__f"><label for="rent-from">${T("rent_from", "Önskat startdatum")}</label><input id="rent-from" type="date" name="from"></p>` +
    `<p class="qf__f"><label for="rent-len">${T("rent_len", "Hyresperiod")}</label><select id="rent-len" name="len"><option value=""></option>${lens.map((x) => `<option>${esc(x)}</option>`).join("")}</select></p>` +
    `<p class="qf__f"><label for="rent-site">${T("rent_site", "Ort eller arbetsplats")}</label><input id="rent-site" type="text" name="site" autocomplete="address-level2"></p></div>` +
    `<a class="btn rent__send" href="${esc(localizeHref(ctx, "/offert"))}" data-rent-send>${T("rent_send", "Begär hyrofferta")}${ICON.arrow}</a>` +
    `<p class="rent__fine">${T("rent_fine", "Inget skickas förrän du skickar formuläret på nästa sida.")}</p></div></div>` +
    `<div class="rent__dock" data-rent-dock hidden><span class="rent__dock-t"><strong class="rent__badge">0</strong> <span>${T("rent_cart", "Din hyrförfrågan")}</span></span><button type="button" class="btn btn--sm" data-rent-open>${T("rent_view", "Visa förfrågan")}</button></div>` +
    `<dialog class="rent__dlg"><div class="rent__dlg-in"><button type="button" class="icon-btn rent__x" data-rent-dclose aria-label="${T("rent_close", "Stäng")}">${X_ICON}</button><div class="rent__dlg-stage"></div><div class="rent__dlg-thumbs"></div></div></dialog>`;
}
const rentRootAttrs = (ctx) => { const T = (k, d) => esc(ctx.ui[k] || d); return `data-rent-root data-about="${T("rent_about", "Hyrförfrågan:")}" data-l-from="${T("rent_from", "Önskat startdatum")}" data-l-len="${T("rent_len", "Hyresperiod")}" data-l-site="${T("rent_site", "Ort eller arbetsplats")}" data-l-remove="${T("rent_remove", "Ta bort")}"`; };
// ---------- Hyrespark, the simple look (look "m", the default): calm and easy for anyone ----------
// The list: one card per machine with a picture, the name, one plain sentence and whether it can be rented; the whole card opens the
// machine's page. No filters, sorting or request list. The machine page: the pictures, one plain sentence, at most three facts, one
// button to ask for a rental quote and the phone number; the technical details and documents are folded away underneath.
const rentPhone = (ctx) => { const p = personOf(ctx).phone; return p ? { href: telHref(p), text: phoneText(ctx, p) } : null; };
const rentPlain = (it) => it.plain || it.text || "";
function rentHelp(ctx) {
  const ph = rentPhone(ctx);
  return `<p class="rmin__help">${esc(ctx.ui.rent_help || "Osäker på vilken maskin som passar? Ring oss, så hjälper vi dig att välja.")}${ph ? ` <a href="${esc(ph.href)}">${ICON.phone}<span>${esc(ph.text)}</span></a>` : ""}</p>`;
}
function renderRentalMin(ctx, b, items) {
  const T = (k, d) => esc(ctx.ui[k] || d), lvl = ctx._cardLevel || 3, here = ctx._page ? ctx._page.path : "/hyrespark";
  const cards = items.map((it, i) => {
    const id = rentId(it, i), out = rentOut(it), own = here + "/" + id;
    const page = ctx.pages.has(own) && shown(ctx, own) ? localizeHref(ctx, own) : it.href ? localizeHref(ctx, it.href) : "";
    const im = rentImg(ctx, it, "rmin__img", "(min-width: 900px) 400px, 92vw", true);
    const inner = `<span class="rmin__pic${it.cover ? " is-cover" : ""}">${im.html}</span><span class="rmin__body"><h${lvl} class="rmin__t">${esc(it.title)}</h${lvl}>` +
      (rentPlain(it) ? `<span class="rmin__p">${esc(rentPlain(it))}</span>` : "") +
      `<span class="rcard__status rcard__status--${out ? "out" : "ok"}"><span aria-hidden="true"></span>${out ? T("rent_out", "Inte ledig just nu") : T("rent_ok", "Ledig att hyra")}</span></span>`;
    return `<li class="rmin${out ? " is-out" : ""}" id="${esc(id)}">${page ? `<a class="rmin__a" href="${esc(page)}">${inner}</a>` : `<div class="rmin__a">${inner}</div>`}</li>`;
  }).join("");
  return `<section class="rent rent--min"><ul class="rmin__grid">${cards}</ul>${rentHelp(ctx)}</section>`;
}
function renderRentItemMin(ctx, rec, parts) {
  const it = rec.it, u = ctx.ui, T = (k, d) => esc(u[k] || d), out = rec.out, ph = rentPhone(ctx);
  const facts = (it.bullets || []).slice(0, 3);
  const product = it.href && ctx.pages.has(it.href) && shown(ctx, it.href) ? localizeHref(ctx, it.href) : "";
  const side = `<div class="rmi"><p class="rcard__status rcard__status--${out ? "out" : "ok"}"><span aria-hidden="true"></span>${out ? T("rent_out", "Inte ledig just nu") : T("rent_ok", "Ledig att hyra")}</p>` +
    (rentPlain(it) ? `<p class="rmi__lead">${esc(rentPlain(it))}</p>` : "") +
    (facts.length ? `<ul class="rmi__facts">${facts.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "") +
    `<a class="btn rmi__go" href="${esc(rentQuoteHref(ctx, it.title))}">${out ? T("rent_ask_out", "Fråga när den blir ledig") : T("rent_quote", "Begär hyrofferta")}${ICON.arrow}</a>` +
    `<p class="rmi__note">${T("rent_note", "Du får pris och leveransdag, normalt inom en arbetsdag. Det kostar inget att fråga.")}</p>` +
    (ph ? `<p class="rmi__call">${T("rent_call", "Hellre prata?")} <a href="${esc(ph.href)}">${ICON.phone}<span>${esc(ph.text)}</span></a></p>` : "") + `</div>`;
  const details = (it.bullets || []).length > 3 || parts.more || product
    ? `<details class="rmi__more"><summary>${T("rent_more_info", "Teknisk information och dokument")}</summary><div class="rmi__morein">` +
      ((it.bullets || []).length ? `<ul class="rcard__specs">${it.bullets.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "") +
      (parts.more ? `<div class="rentitem__more">${parts.more}</div>` : "") +
      (product ? `<p class="rentitem__model"><a href="${esc(product)}">${esc(fmtTpl(u.rent_model || "Om modellen {name}", { name: navTitleOf(ctx, it.href) }))}${ICON.arrow}</a></p>` : "") + `</div></details>`
    : "";
  return `<section class="rentitem rentitem--min${out ? " is-out" : ""}" ${rentRootAttrs(ctx)} data-rent-simple><div class="rentitem__top" data-rent-item data-id="${esc(rec.id)}" data-name="${esc(it.title)}" data-ok="${out ? 0 : 1}">` +
    parts.gallery + side + `</div>` + details + parts.rail + rentCart(ctx) + `</section>`;
}
function renderRental(ctx, b) {
  const items = (b.items || []).filter((it) => it && it.title && !(it.href && ctx.pages && ctx.pages.has(it.href) && !shown(ctx, it.href)));
  if (!items.length) return "";
  if ((b.look || "m") === "m") return renderRentalMin(ctx, b, items);
  const u = ctx.ui, T = (k, d) => esc(u[k] || d);
  const lvl = ctx._cardLevel || 3;
  const here = ctx._page ? ctx._page.path : "/hyrespark";
  const count = (arr, k) => { const m = new Map(); for (const it of arr) if (it[k]) m.set(it[k], (m.get(it[k]) || 0) + 1); return [...m.entries()]; };
  const facet = (name, legend, entries) => entries.length < 2 ? "" : `<fieldset class="rent__fs"><legend>${esc(legend)}</legend>` +
    entries.map(([v, n]) => `<label class="rent__chk"><input type="checkbox" name="${name}" value="${esc(v)}"><span>${esc(v)}</span><span class="rent__n">${n}</span></label>`).join("") + `</fieldset>`;
  const nOk = items.filter((it) => !rentOut(it)).length;
  const filters = `<details class="rent__filters" open><summary>${T("rent_filter", "Filtrera")}</summary><div class="rent__fbody">` +
    facet("cat", u.rent_cat || "Kategori", count(items, "cat")) + facet("brand", u.rent_brand || "Tillverkare", count(items, "brand")) +
    (nOk < items.length ? `<fieldset class="rent__fs"><legend>${T("rent_avail", "Tillgänglighet")}</legend><label class="rent__chk"><input type="checkbox" name="ok" value="1"><span>${T("rent_only_ok", "Visa bara maskiner som finns att hyra")}</span><span class="rent__n">${nOk}</span></label></fieldset>` : "") +
    `<button type="button" class="linklike rent__reset" hidden>${T("rent_reset", "Rensa filter")}</button></div></details>`;
  const cards = items.map((it, i) => {
    const id = rentId(it, i), out = rentOut(it);
    const own = here + "/" + id;
    const page = ctx.pages.has(own) && shown(ctx, own) ? localizeHref(ctx, own) : it.href ? localizeHref(ctx, it.href) : "";
    const im = rentImg(ctx, it, "rcard__img", "(min-width: 900px) 300px, 90vw");
    const photos = (it.photos || []).filter((p) => p && p.src);
    const more = photos.length ? `<button type="button" class="rcard__pics" data-rent-pics hidden>${ICON.eye}<span>${esc(fmtTpl(u.rent_photos || "{n} bilder", { n: photos.length }))}</span></button>` : "";
    const media = `<div class="rcard__media${it.cover ? " rcard__media--cover" : ""}">${page ? `<a href="${esc(page)}" tabindex="-1" aria-hidden="true">${im.html}</a>` : im.html}<span class="rcard__badge">${T("rent_badge", "Hyrmaskin")}</span>${more}</div>`;
    const gallery = photos.length ? `<template class="rcard__gal">${photos.map((p) => imgTag(ctx, p.src, p.alt || it.title, { cls: "rent__dlg-img", sizes: "(min-width: 900px) 900px, 100vw" })).join("")}</template>` : "";
    return `<li class="rcard${out ? " is-out" : ""}" id="${esc(id)}" data-rent-item data-id="${esc(id)}" data-name="${esc(it.title)}" data-img="${esc(im.src)}" data-href="${esc(page)}" data-cat="${esc(it.cat || "")}" data-brand="${esc(it.brand || "")}" data-ok="${out ? 0 : 1}" data-i="${i}">` +
      media + `<div class="rcard__body"><div class="rcard__main"><p class="rcard__kicker">${esc([it.brand, it.cat].filter(Boolean).join(" · "))}</p>` +
      `<h${lvl} class="rcard__title">${page ? `<a href="${esc(page)}">${esc(it.title)}</a>` : esc(it.title)}</h${lvl}>` +
      (it.text ? `<p class="rcard__text">${esc(it.text)}</p>` : "") +
      ((it.bullets || []).length ? `<ul class="rcard__specs">${it.bullets.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "") + `</div>` +
      `<div class="rcard__side"><p class="rcard__status rcard__status--${out ? "out" : "ok"}"><span aria-hidden="true"></span>${out ? T("rent_out", "Inte tillgänglig just nu") : T("rent_ok", "Finns att hyra")}</p>` +
      rentOpts(ctx, it, b) + rentActs(ctx, it) + (page ? `<a class="rcard__link" href="${esc(page)}">${T("rent_more", "Mer om maskinen")}${ICON.arrow}</a>` : "") + `</div></div>${gallery}</li>`;
  }).join("");
  const steps = (b.steps || []).filter(Boolean);
  const stepsHtml = steps.length ? `<ol class="rent__steps">${steps.map((s, k) => `<li><span class="rent__stepn" aria-hidden="true">${k + 1}</span><span>${esc(s)}</span></li>`).join("")}</ol>` : "";
  const bar = `<div class="rent__bar"><p class="rent__count" aria-live="polite" data-one="${T("rent_count_one", "1 maskin")}" data-many="${T("rent_count", "{n} maskiner")}">${esc(fmtTpl(u.rent_count || "{n} maskiner", { n: items.length }))}</p>` +
    `<label class="rent__sort" hidden><span>${T("rent_sort", "Sortera")}</span><select><option value="">${T("rent_sort_rec", "Utvalda")}</option><option value="az">${T("rent_sort_az", "Namn A-Ö")}</option><option value="brand">${T("rent_sort_brand", "Tillverkare")}</option></select></label>` +
    `<button type="button" class="rent__open" data-rent-open hidden>${LIST_ICON}<span>${T("rent_cart", "Din hyrförfrågan")}</span><span class="rent__badge">0</span></button></div>`;
  const v = /^[a-e]$/.test(b.look || "") ? b.look : "a"; // (look m is handled by renderRentalMin)
  return `<section class="rent" data-rent data-v="${v}" ${rentRootAttrs(ctx)}>` +
    stepsHtml + `<div class="rent__layout"><aside class="rent__side">${filters}</aside><div class="rent__main">${bar}<ul class="rent__grid">${cards}</ul>` +
    `<p class="rent__none" hidden>${T("rent_none", "Inga maskiner matchar filtret.")} <button type="button" class="linklike rent__reset">${T("rent_reset", "Rensa filter")}</button></p></div></div>${rentCart(ctx)}</section>`;
}
// The page of one rental machine, like a shop's product page: its pictures (own photos of the unit first), what it is and can do,
// a box to rent it (status, options, add to the request, rental quote), the model's technical data and documents from its product
// page, and the other machines of the fleet.
function renderRentItem(ctx, b) {
  const idx = rentalIndex(ctx), rec = idx.byId.get(rentSlug(b.id || ""));
  if (!rec) return "";
  const it = rec.it, u = ctx.ui, T = (k, d) => esc(u[k] || d), out = rec.out;
  const pics = (it.photos || []).filter((p) => p && p.src);
  if (!pics.length) { const im = it.image || (it.href ? relatedInfo(ctx, { href: it.href }).image : ""); if (im) pics.push({ src: im, alt: it.alt || it.title }); }
  const im = rentImg(ctx, it, "rentitem__thumbimg", "80px");
  const stage = pics.map((p, k) => `<figure class="rentitem__pic${k ? "" : " is-on"}" data-k="${k}">${imgTag(ctx, p.src, p.alt || it.title, { cls: "rentitem__img", sizes: "(min-width: 1100px) 560px, 100vw" }).replace(k ? "" : 'loading="lazy"', k ? "" : 'loading="eager"')}${p.own ? `<figcaption class="rentitem__own">${T("rent_own_photo", "Foto av vår hyrmaskin")}</figcaption>` : ""}</figure>`).join("");
  const thumbs = pics.length > 1 ? `<div class="rentitem__thumbs" role="group" aria-label="${T("rent_photos_label", "Bilder")}">${pics.map((p, k) => `<a class="rentitem__thumb${k ? "" : " is-on"}" href="${esc(p.src)}" data-k="${k}" aria-label="${k + 1} / ${pics.length}">${imgTag(ctx, p.src, "", { sizes: "96px" }).replace("loading=\"lazy\"", "loading=\"eager\"")}</a>`).join("")}</div>` : "";
  const nav = pics.length > 1 ? `<button type="button" class="carousel__btn carousel__btn--prev rentitem__prev" aria-label="${T("carousel_prev", "Föregående")}" hidden>${ICON.prev}</button><button type="button" class="carousel__btn carousel__btn--next rentitem__next" aria-label="${T("carousel_next", "Nästa")}" hidden>${ICON.next}</button><button type="button" class="rentitem__zoom" data-rent-zoom hidden>${ICON.eye}<span>${esc(fmtTpl(u.rent_photos || "{n} bilder", { n: pics.length }))}</span></button>` : "";
  const gal = `<template class="rcard__gal">${pics.map((p) => imgTag(ctx, p.src, p.alt || it.title, { cls: "rent__dlg-img", sizes: "(min-width: 900px) 900px, 100vw" })).join("")}</template>`;
  const product = it.href && ctx.pages.has(it.href) && shown(ctx, it.href) ? localizeHref(ctx, it.href) : "";
  const listUrl = localizeHref(ctx, rec.list);
  const info = `<div class="rentitem__info"><p class="rcard__kicker">${esc([it.brand, it.cat].filter(Boolean).join(" · "))}</p>` +
    `<p class="rcard__status rcard__status--${out ? "out" : "ok"}"><span aria-hidden="true"></span>${out ? T("rent_out", "Inte tillgänglig just nu") : T("rent_ok", "Finns att hyra")}</p>` +
    (it.text ? `<p class="rentitem__lead">${esc(it.text)}</p>` : "") +
    ((it.bullets || []).length ? `<h2 class="rentitem__h">${T("rent_specs", "Det här ingår")}</h2><ul class="rcard__specs rentitem__specs">${it.bullets.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "") +
    (product ? `<p class="rentitem__model"><a href="${esc(product)}">${esc(fmtTpl(u.rent_model || "Om modellen {name}", { name: navTitleOf(ctx, it.href) }))}${ICON.arrow}</a></p>` : "") + `</div>`;
  const buy = `<aside class="rentitem__buy"><span class="rcard__badge rentitem__badge">${T("rent_badge", "Hyrmaskin")}</span>` +
    `<p class="rentitem__buyt">${esc(it.title)}</p>` +
    `<p class="rcard__status rcard__status--${out ? "out" : "ok"}"><span aria-hidden="true"></span>${out ? T("rent_out", "Inte tillgänglig just nu") : T("rent_ok", "Finns att hyra")}</p>` +
    `<p class="rentitem__price">${T(out ? "rent_price_out" : "rent_price", out ? "Fråga oss när den blir ledig igen." : "Pris efter hyresperiod och plats. Du får en offert, normalt inom en arbetsdag.")}</p>` +
    rentOpts(ctx, it, rec.block) + rentActs(ctx, it, true) +
    `<button type="button" class="linklike rentitem__view" data-rent-open hidden>${LIST_ICON}<span>${T("rent_cart", "Din hyrförfrågan")}</span> <span class="rent__badge">0</span></button>` +
    `<a class="rentitem__back" href="${esc(listUrl)}">${T("rent_all", "Alla hyrmaskiner")}</a></aside>`;
  // the model's data sheet and documents, from its product page in this language
  let more = "";
  if (it.href && ctx.pages.has(it.href)) {
    const pt = ctx.tr(it.href, ctx.lang) || ctx.tr(it.href, ctx.defaultLang);
    const fl = flatBlocks((pt && pt.blocks) || []);
    const ds = fl.find((x) => x.type === "datasheet");
    const docs = fl.filter((x) => x.type === "button" && x.kind === "download" && !x.hidden && !(ctx.lang !== ctx.defaultLang && docLang(ctx, x) === "sv"));
    if (ds) more += `<div class="rentitem__ds">${renderDatasheet(ctx, { ...ds, title: u.rent_model_data || ds.title })}</div>`;
    if (docs.length) more += `<div class="rentitem__docs"><h2 class="rentitem__h">${T("documents", "Dokument")}</h2><ul class="docs">${docs.map((d) => renderDoc(ctx, d)).join("")}</ul></div>`;
  }
  // the rest of the fleet
  const others = [...idx.byId.values()].filter((r) => r.id !== rec.id && r.list === rec.list);
  const rail = others.length ? `<section class="rentitem__others"><h2 class="rentitem__h">${T("rent_others", "Fler hyrmaskiner")}</h2><ul class="rentitem__rail">${others.map((r) => {
    const href = r.page ? localizeHref(ctx, r.page) : r.it.href ? localizeHref(ctx, r.it.href) : listUrl;
    const oi = rentImg(ctx, r.it, "rentitem__railimg", "200px", (rec.block.look || "m") === "m");
    return `<li class="${r.out ? "is-out" : ""}"><a href="${esc(href)}"><span class="rentitem__railpic${r.it.cover ? " is-cover" : ""}">${oi.html}</span><span class="rentitem__railt">${esc(r.title)}</span><span class="rcard__status rcard__status--${r.out ? "out" : "ok"}"><span aria-hidden="true"></span>${r.out ? T("rent_out", "Inte tillgänglig just nu") : T("rent_ok", "Finns att hyra")}</span></a></li>`;
  }).join("")}</ul></section>` : "";
  if ((rec.block.look || "m") === "m") return renderRentItemMin(ctx, rec, { gallery: `<div class="rentitem__gallery" data-rent-gallery><div class="rentitem__stage">${stage}${nav}</div>${thumbs}${gal}</div>`, more, rail });
  return `<section class="rentitem${out ? " is-out" : ""}" ${rentRootAttrs(ctx)}><div class="rentitem__top" data-rent-item data-id="${esc(rec.id)}" data-name="${esc(it.title)}" data-img="${esc(im.src)}" data-href="${esc(ctx._page ? localizeHref(ctx, ctx._page.path) : "")}" data-ok="${out ? 0 : 1}">` +
    `<div class="rentitem__gallery" data-rent-gallery><div class="rentitem__stage">${stage}${nav}</div>${thumbs}${gal}</div>${info}${buy}</div>` +
    (more ? `<div class="rentitem__more">${more}</div>` : "") + rail + rentCart(ctx) + `</section>`;
}

// Image carousel. Native scroll-snap: swipe, trackpad and keyboard work without JavaScript; site.js adds arrows, dots
// and the optional autoplay (never with prefers-reduced-motion, stops as soon as the visitor touches it).
// "Find the right machine": cards for the product families; choosing one shows its models, each with its brochure. Without JavaScript
// every family is listed one after the other, so nothing is hidden from a visitor or a search engine.
function renderFinder(ctx, b) {
  const groups = (b.groups || []).filter((g) => g && g.title);
  if (!groups.length) return "";
  const u = ctx.ui;
  const slug = (g, i) => "fn-" + String(g.key || g.title).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + i;
  const count = (g) => { const n = (g.items || []).length; return n ? (n === 1 ? u.finder_count_one || "1 broschyr" : String(u.finder_count_many || "{n} broschyrer").replace("{n}", String(n))) : u.finder_count_none || "På begäran"; };
  const cards = groups.map((g, i) => `<a class="finder__card" href="#${slug(g, i)}">` +
    `<span class="finder__img">${g.image ? imgTag(ctx, g.image, "", { sizes: "(min-width: 900px) 200px, 45vw" }) : ""}</span>` +
    `<span class="finder__name">${esc(g.title)}</span><span class="finder__count">${esc(count(g))}</span></a>`).join("");
  const panels = groups.map((g, i) => {
    const items = (g.items || []).filter((x) => x && x.href);
    const list = items.length
      ? `<ul class="docs finder__docs">${items.map((x) => renderDoc(ctx, { text: x.label || x.href.split("/").pop(), href: x.href, external: /^https?:/.test(x.href) })).join("")}</ul>`
      : `<p class="finder__none">${esc(u.finder_none || "Broschyr på begäran. Kontakta oss så skickar vi den.")} <a href="${esc(localizeHref(ctx, "/kontakta-oss"))}">${esc(u.contact_us || "Kontakta oss")}</a></p>`;
    return `<section class="finder__panel" id="${slug(g, i)}" aria-label="${esc(g.title)}"><h3>${esc(g.title)}</h3>${g.text ? `<p class="finder__text">${esc(g.text)}</p>` : ""}${list}</section>`;
  }).join("");
  return `<section class="finder" data-finder>${b.title ? `<h2${editFld(ctx, "title", "plain")}>${esc(b.title)}</h2>` : ""}${b.intro ? `<p class="finder__intro"${editFld(ctx, "intro")}>${esc(b.intro)}</p>` : ""}` +
    `<div class="finder__cards">${cards}</div><p class="finder__hint" hidden>${esc(b.hint || u.finder_hint || "Välj en produkttyp ovan för att se modeller och broschyrer.")}</p><div class="finder__panels">${panels}</div></section>`;
}

// Two pictures of the same thing in the same pose on top of each other, with a divider the visitor drags (before / after, outside / inside).
// The stage takes the proportions of the first picture and both are fitted inside it, so the join stays seamless at any width.
function renderCompare(ctx, b) {
  if (!b.src || !b.src2) return "";
  const info = ctx.image(b.src);
  const ratio = info && info.w && info.h ? info.w / info.h : b.width && b.height ? b.width / b.height : 1.4;
  const sizes = "(min-width: 900px) 520px, 100vw";
  const tag = (k, cls) => (b[k] ? `<span class="cmp__tag cmp__tag--${cls}">${esc(b[k])}</span>` : "");
  const label = b.ariaLabel || (ctx.ui && ctx.ui.compare_label) || "Dra reglaget för att jämföra bilderna";
  return `<figure class="cmp" data-cmp style="--ar:${ratio.toFixed(4)}"><div class="cmp__stage">` +
    imgTag(ctx, b.src2, b.alt2 || "", { cls: "cmp__img", sizes }) +
    `<div class="cmp__over">${imgTag(ctx, b.src, b.alt || "", { cls: "cmp__img", sizes })}</div>` +
    tag("label", "l") + tag("label2", "r") +
    `<span class="cmp__bar" aria-hidden="true"><span class="cmp__knob">${ICON.swap}</span></span>` +
    (ctx.edit ? "" : `<input class="cmp__range" type="range" min="0" max="100" step="0.5" value="50" aria-label="${esc(label)}">`) +
    `</div>${b.caption ? `<figcaption${editFld(ctx, "caption")}>${esc(b.caption)}</figcaption>` : ""}</figure>`;
}

function renderCarousel(ctx, items, o = {}) {
  const slides = (items || []).filter((x) => x && x.src);
  if (!slides.length) return "";
  if (slides.length === 1) return renderBlockInner(ctx, { type: "image", ...slides[0] });
  const u = ctx.ui;
  const first = ctx.image(slides[0].src);
  const ratio = first && first.w && first.h ? Math.min(2, Math.max(1, first.w / first.h)) : 4 / 3;
  const secs = Math.max(2, Math.min(20, Number(o.interval) || 5));
  const auto = o.autoplay ? ` data-autoplay="${secs * 1000}"` : "";
  const li = slides.map((s, i) => {
    const img = imgTag(ctx, s.src, s.alt || "", { cls: "carousel__img", sizes: "(min-width: 900px) 760px, 100vw" });
    const inner = s.href ? `<a href="${esc(localizeHref(ctx, s.href))}"${/^https?:/.test(s.href) ? ' rel="noopener"' : ""}>${img}</a>` : img;
    const label = String(u.carousel_slide || "Bild {n} av {total}").replace("{n}", i + 1).replace("{total}", slides.length);
    return `<li class="carousel__slide" role="group" aria-roledescription="slide" aria-label="${esc(label)}">${inner}` +
      `${s.caption ? `<span class="carousel__cap">${esc(s.caption)}</span>` : ""}</li>`;
  }).join("");
  const dots = slides.map((_, i) => `<button type="button" class="carousel__dot" aria-label="${i + 1}"${i === 0 ? ' aria-current="true"' : ""}></button>`).join("");
  return `<section class="carousel" data-carousel${auto} style="--car-ar:${ratio.toFixed(3)}" aria-roledescription="carousel" aria-label="${esc(o.label || u.carousel_label || "Bildspel")}">` +
    `<ul class="carousel__track" tabindex="0">${li}</ul>` +
    `<button type="button" class="carousel__btn carousel__btn--prev" aria-label="${esc(u.carousel_prev || "Föregående")}">${ICON.prev}</button>` +
    `<button type="button" class="carousel__btn carousel__btn--next" aria-label="${esc(u.carousel_next || "Nästa")}">${ICON.next}</button>` +
    `<div class="carousel__dots">${dots}</div></section>`;
}

// Quote request form. Works without any third party: with no endpoint configured it opens the visitor's own
// e-mail program with the filled-in text. With site.quoteForm.endpoint set, site.js posts it there instead.
function renderQuote(ctx, b = {}) {
  const u = ctx.ui, q = ctx.site.quoteForm || {}, c = ctx.site.contact || {};
  const T = (k, d) => esc(u[k] || d);
  const privacy = ctx.site.privacyPath && ctx.pages.has(ctx.site.privacyPath) ? legalUrl(ctx, ctx.site.privacyPath) : "";
  const f = (id, label, type, auto, req) =>
    `<p class="qf__f"><label for="q-${id}">${label}${req ? ` <span class="qf__req" aria-hidden="true">*</span>` : ""}</label>` +
    `<input id="q-${id}" name="${id}" type="${type}" autocomplete="${auto}"${req ? " required" : ""}></p>`;
  const langLabel = (ctx.site.languages && ctx.site.languages[ctx.lang] && ctx.site.languages[ctx.lang].label) || ctx.lang;
  const guard = {
    start: u.guard_start || "Håll nere för att verifiera", help: u.guard_help || "Håll nere knappen tills cirkeln blir grön, släpp sedan.", hold: u.guard_hold || "Håll…",
    holdHelp: u.guard_hold_help || "Fortsätt hålla, snart blir den grön.", go: u.guard_go || "Släpp nu", early: u.guard_early || "Du släppte för tidigt. Försök igen.",
    late: u.guard_late || "För sent. Försök igen, släpp när den är grön.", ok: u.guard_ok || "Verifierad", lock: u.guard_lock || "Vila en stund. Försök igen om {s} s.",
    need: u.guard_need || "En sak kvar: håll nere knappen ovan tills den blir grön och släpp.", alt: u.guard_alt || "Funkar det inte för dig? Skriv till oss på", checking: u.guard_checking || "Kontrollerar…", mail: c.email || ""
  };
  const extra = Object.entries(q.extra || {}).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join("");
  return `<section class="quote" id="offert" data-quote data-endpoint="${esc(q.endpoint || "")}" data-key="${esc(q.apiKey || "")}" data-mailto="${esc(c.email || "")}" data-docbase="/assets/docs/" data-lang-label="${esc(langLabel)}" data-hole-short="${T("quote_hole_short", "håldiameter")}" data-v-required="${T("quote_v_required", "Fyll i det här fältet.")}" data-v-email="${T("quote_v_email", "Ange en giltig e-postadress.")}" data-v-consent="${T("quote_v_consent", "Bocka i rutan för att godkänna att vi använder dina uppgifter, så kan du skicka förfrågan.")}" data-guard="${esc(JSON.stringify(guard))}" ` +
    `data-rent-subject="${T("rent_subject", "Hyrförfrågan")}" data-rent-title="${T("rent_send", "Begär hyrofferta")}" data-rent-about="${T("rent_about", "Hyrförfrågan:")}" data-subject="${T("quote_subject", "Offertförfrågan")}" data-about="${T("quote_about", "Gäller:")}" data-sending="${T("quote_sending", "Skickar…")}" data-ok="${T("quote_ok", "Tack! Vi återkommer så snart vi kan.")}" ` +
    `data-err="${T("quote_err", "Det gick inte att skicka. Ring oss eller skriv till oss direkt.")}" data-mail="${T("quote_mail", "Ditt e-postprogram öppnas med meddelandet ifyllt, tryck på Skicka där.")}">` +
    `${b.bare ? "" : `<h2>${T("quote_title", "Få offert")}</h2>`}<p class="qf__rent" hidden><span class="qf__rent-tag">${T("rent_badge", "Hyrmaskin")}</span> ${T("rent_form_note", "Det här är en hyrförfrågan. Vi återkommer med hyrespris, när maskinen är ledig och hur den kommer till er.")} <a href="${esc(localizeHref(ctx, "/hyrespark"))}">${T("rent_back", "Till hyresparken")}</a></p><p class="muted qf__intro">${esc(fmtTpl(u.quote_intro || "Berätta kort vad du behöver, så återkommer vi.", personOf(ctx)))}</p>` +
    `<form class="qf" method="post" action="${esc(q.endpoint || "#")}" novalidate>` +
    `<div class="qf__grid">${f("name", T("quote_name", "Namn"), "text", "name", true)}${f("company", T("quote_company", "Företag"), "text", "organization")}` +
    `${f("email", T("quote_email", "E-post"), "email", "email", true)}${f("phone", T("quote_phone", "Telefon"), "tel", "tel")}</div>` +
    `<p class="qf__f"><label for="q-message">${T("quote_message", "Vad behöver du hjälp med?")} <span class="qf__req" aria-hidden="true">*</span></label>` +
    `<textarea id="q-message" name="message" rows="5" required></textarea></p>` +
    `<input type="hidden" name="product" value=""><input type="hidden" name="lang" value="${esc(ctx.lang)}"><input type="hidden" name="lang_label" value="${esc(langLabel)}">` +
    `<p class="qf__trap" aria-hidden="true"><label>Website <input name="website" type="text" tabindex="-1" autocomplete="off"></label></p>` +
    `${extra}<input type="hidden" name="subject" value="${T("quote_subject", "Offertförfrågan")}">` +
    `<p class="qf__consent"><label><input type="checkbox" name="consent" required> <span>${T("quote_consent", "Jag godkänner att mina uppgifter används för att besvara min förfrågan.")}` +
    `${privacy ? ` <a href="${esc(privacy)}">${T("quote_privacy", "Läs mer i integritetspolicyn")}</a>` : ""}</span></label></p>` +
    `<p><button class="btn" type="submit">${T("quote_send", "Skicka förfrågan")}${ICON.arrow}</button></p>` +
    `<p class="qf__status" role="status" aria-live="polite"></p></form>` +
    `<div class="qf__thanks" role="status" tabindex="-1" data-pending="${esc(u.quote_pending_title || "Nästan klart: tryck på Skicka i ditt e-postprogram")}" hidden><h2>${esc(u.quote_thanks_title || "Tack, vi har fått din förfrågan")}</h2><p>${esc(fmtTpl(u.quote_thanks_text || "Du får svar normalt inom en arbetsdag.", personOf(ctx)))}</p>` +
    `<p class="qf__thanks-doc" hidden><span>${esc(u.quote_thanks_doc || "Medan du väntar kan du läsa:")}</span> <a class="btn btn--ghost btn--sm" href="#"></a></p>` +
    `<p><a class="qf__thanks-more" href="${esc(ctx.url("/produkter"))}">${esc(u.quote_thanks_more || "Se fler produkter")}</a></p></div></section>`;
}

// above 0 while the two halves of a two-column block are written: pictures there are at most 520 px wide, outside they fill the page width
let inColumn = 0;

// Very long Swedish and Norwegian compounds get an invisible hyphenation point at their joint ("injekterings-anläggningar"), so a title can
// break well on a phone also in browsers without a hyphenation dictionary. Nothing shows unless the line breaks there.
function softHyphens(html) {
  return html.replace(/(?<![&#\p{L}])\p{L}{16,}/gu, (w) => w.replace(/(ings|tions|hets|skaps|ments|rings|nings)(?=\p{L}{5,})/gu, "$1\u00ad"));
}

function renderSocial(ctx) {
  const items = (ctx.site.social || []).map((s) => {
    const key = String(s.name || "").toLowerCase();
    const icon = SOCIAL_ICON[key];
    return `<a class="social__icon social__icon--${esc(key)}" href="${esc(s.url)}" rel="noopener me" target="_blank" aria-label="${esc(s.name)}">${icon || esc(String(s.name || "").slice(0, 1))}</a>`;
  }).join("");
  return items ? `<p class="social">${items}</p>` : "";
}

// A picture with an effect:
//  overlay: "<picture>"  with  overlayArea: { x, y, w, h } (percent) + hint  = a second picture (same size, transparent where it shows nothing) that is
//     seen through a round "x-ray" lens following the pointer, as long as the pointer is over overlayArea
//  callouts: [{ x, y, lx, ly, dir: "r"|"l", text }]  = dots on the picture (x, y in percent); the pointer on a dot draws a line to (lx, ly), which
//     may lie outside the picture, and writes the text on a short rule there (as in a parts diagram)
// The first picture of the block is the ordinary one, so search engines and screen readers get it as it is.
const isFxImage = (b) => !!(b && b.type === "image" && (b.overlay || (Array.isArray(b.callouts) && b.callouts.length)));
function renderFxImage(ctx, b) {
  const info = ctx.image && ctx.image(b.src);
  const W = (info && info.w) || b.width || 1000, H = (info && info.h) || b.height || 1000;
  const base = imgTag(ctx, b.src, b.alt || "", { sizes: "(min-width: 900px) 520px, 100vw" });
  const over = b.overlay ? imgTag(ctx, b.overlay, "", { cls: "fx__over", sizes: "(min-width: 900px) 520px, 100vw" }).replace("<img ", '<img aria-hidden="true" ') : "";
  const area = b.overlay && b.overlayArea ? ["x", "y", "w", "h"].map((k) => Number(b.overlayArea[k]) || 0).join(",") : "";
  const calls = (Array.isArray(b.callouts) ? b.callouts : []).filter((c) => c && c.text);
  const px = (pct, total) => (Number(pct) / 100) * total;
  // a bracket: from (x1, y1) to (x2, y2) with a short tick at each end (tick = length in percent of the width, side = 1 or -1: which side the ticks point to).
  // The dot (x, y; by default the middle) is what the pointer touches; the bracket is then drawn from its middle out to both ends and the text appears beside it.
  const bracket = (c) => {
    const P1 = [px(c.x1, W), px(c.y1, H)], P2 = [px(c.x2, W), px(c.y2, H)], dx = P2[0] - P1[0], dy = P2[1] - P1[1], len = Math.hypot(dx, dy) || 1;
    const side = Number(c.side) === -1 ? -1 : 1, t = px(Number(c.tick) || 3, W) * side;
    const nx = dy / len, ny = -dx / len, M = [(P1[0] + P2[0]) / 2, (P1[1] + P2[1]) / 2];
    const tk = (P) => [P[0] + nx * t, P[1] + ny * t], f = (p) => p.map((v) => v.toFixed(1)).join(" ");
    const dA = `M${f(M)}L${f(P1)}L${f(tk(P1))}`, dB = `M${f(M)}L${f(P2)}L${f(tk(P2))}`, lenA = Math.ceil(len / 2 + Math.abs(t)) + 1;
    const ox = -nx * side, oy = -ny * side; // the text goes to the side the ticks do not point to
    const place = Math.abs(oy) >= Math.abs(ox) ? (oy > 0 ? "below" : "above") : ox > 0 ? "right" : "left";
    const mx = ((c.x1 + c.x2) / 2).toFixed(2), my = ((c.y1 + c.y2) / 2).toFixed(2), dotX = c.x !== undefined && c.x !== "" ? c.x : mx, dotY = c.y !== undefined && c.y !== "" ? c.y : my;
    return `<span class="fx__c fx__c--b"><button type="button" class="fx__dot" style="left:${dotX}%;top:${dotY}%" aria-label="${esc(c.text)}"></button>` +
      `<svg class="fx__line fx__line--b" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${dA}" style="--len:${lenA}"/><path d="${dB}" style="--len:${lenA}"/></svg>` +
      `<span class="fx__blabel fx__blabel--${place}" style="left:${c.lx !== undefined && c.lx !== "" ? Number(c.lx) : mx}%;top:${my}%">${esc(c.text)}</span></span>`;
  };
  const hasBracket = calls.some((c) => c.kind === "bracket");
  const dots = calls.map((c) => {
    if (c.kind === "bracket") return bracket(c);
    const x = Number(c.x), y = Number(c.y), lx = Number(c.lx), ly = Number(c.ly), len = Math.hypot(px(lx - x, W), px(ly - y, H));
    return `<span class="fx__c" data-dir="${c.dir === "l" ? "l" : "r"}"><button type="button" class="fx__dot" style="left:${x}%;top:${y}%" aria-label="${esc(c.text)}"></button>` +
      `<svg class="fx__line" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${px(x, W).toFixed(1)} ${px(y, H).toFixed(1)}L${px(lx, W).toFixed(1)} ${px(ly, H).toFixed(1)}" style="--len:${Math.ceil(len) + 1}"/></svg>` +
      (c.image
        ? `<span class="fx__label fx__card${c.v === "d" ? " is-below" : ""}${c.ih ? " fx__card--fill" : ""}${c.mirror ? " fx__card--mirror" : ""}" style="left:${lx}%;top:${ly}%;width:${Number(c.iw) || 30}%${c.ih ? `;height:${Number(c.ih)}%` : ""}"><span class="fx__cap">${esc(c.text)}</span>${imgTag(ctx, c.image, c.alt || c.text, { sizes: "(min-width: 900px) 300px, 60vw" })}</span></span>`
        : `<span class="fx__label" style="left:${lx}%;top:${ly}%">${esc(c.text)}</span></span>`);
  }).join("");
  // labels outside the picture need room above or below it (percent of the width: the picture's height is W/H of its width)
  const ys = calls.map((c) => Number(c.ly)), up = Math.max(0, -Math.min(0, ...ys, 0)), down = Math.max(0, Math.max(100, ...ys) - 100);
  const room = (n) => (n ? Math.round(((n + 4) / 100) * (H / W) * 1000) / 10 : 0);
  const style = `aspect-ratio:${W} / ${H}${hasBracket ? ";margin-bottom:1.9rem" : ""}${up ? `;margin-top:${room(up)}%` : ""}${down ? `;margin-bottom:${room(down)}%` : ""}`;
  const hint = b.hint ? `<p class="fx__hint">${ICON.eye}<span>${esc(b.hint)}</span></p>` : "";
  return `<figure class="figure figure--fx"><div class="fx" data-fx data-w="${W}"${area ? ` data-area="${area}"` : ""} style="${style}">${base}${over}${over ? '<span class="fx__lens" aria-hidden="true"></span>' : ""}${dots}</div>${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}${hint}</figure>`;
}

export function renderBlock(ctx, b) {
  const html = renderBlockInner(ctx, b);
  if (!ctx.edit || b.__i == null) return html;
  if (b.type === "button" && b.kind === "download") return html; // renderDoc tags its own <li>
  const attrs = ` data-bk-i="${b.__i}" data-bk-type="${esc(b.type)}"`;
  if (!html.trim() || blockIsEmpty(b)) return `<div class="bk-empty"${attrs}>${esc((ctx.editLabels && ctx.editLabels[b.type]) || b.type)}</div>`;
  return tagTop(html, attrs);
}

function renderBlockInner(ctx, b) {
  switch (b.type) {
    case "heading": {
      const lvl = Math.min(4, Math.max(2, b.level || 2));
      const hid = b.anchor || autoAnchor(ctx, b);
      return `${b.kicker && !ctx.edit ? `<p class="sec-kicker">${esc(b.kicker)}</p>` : ""}<h${lvl}${hid ? ` id="${esc(hid)}"` : ""}${editFld(ctx, "text", "plain", "Rubrik")}>${esc(b.text)}</h${lvl}>`;
    }
    case "text":
      return `<p${editFld(ctx, "html", "inline", "Skriv text här…")}>${ctx.edit ? b.html || "" : localizeHtml(ctx, b.html)}</p>`;
    case "list": {
      const tag = b.ordered ? "ol" : "ul";
      const list = `<${tag}>${(b.items || []).map((x, j) => `<li${editFld(ctx, `items.${j}`, "inline")}>${ctx.edit ? x : localizeHtml(ctx, x)}</li>`).join("")}</${tag}>`;
      // a list that is a closed section with a heading (the standard and optional equipment of a pump): <details>
      if (b.collapsible && b.title) return `<details class="collapse"><summary class="collapse__sum"><span class="collapse__t"${editFld(ctx, "title")}>${esc(b.title)}</span><span class="collapse__chev" aria-hidden="true">${ICON.chevron}</span></summary><div class="collapse__body">${list}</div></details>`;
      return list;
    }
    case "image": {
      if (b.anim === "haeny150" && !ctx.edit) return renderLogo150(ctx, b);
      if (isFxImage(b) && !ctx.edit) return renderFxImage(ctx, b);
      // imgWidth: a small picture (px) centred in its column while the caption keeps the full width
      // --cap: how wide the picture gets at its tallest (640 px), so the page keeps its place before the picture has loaded
      const bi = ctx.image(b.src), st = [b.imgWidth ? `max-width:${Math.round(Number(b.imgWidth))}px` : "", bi && bi.w && bi.h && bi.widths && bi.widths.length ? `--cap:${Math.round((640 * bi.w) / bi.h)}px` : ""].filter(Boolean).join(";");
      const img = imgTag(ctx, b.src, b.alt || "", { sizes: `(min-width: 900px) ${inColumn ? 520 : Math.min(1100, Math.round(Number(b.maxWidth || b.imgWidth)) || 1100)}px, 100vw` }).replace("<img ", st ? `<img style="${st}" ` : "<img ");
      const inner = b.href ? `<a href="${esc(localizeHref(ctx, b.href))}"${/^https?:/.test(b.href) ? ' target="_blank" rel="noopener"' : ""}>${img}</a>` : img;
      return `<figure class="figure${b.align === "right" ? " figure--right" : b.align === "center" ? " figure--center" : ""}${b.imgWidth ? " figure--small" : ""}"${b.maxWidth ? ` style="max-width:${Math.round(Number(b.maxWidth))}px"` : ""}>${inner}${b.caption ? `<figcaption${editFld(ctx, "caption")}>${esc(b.caption)}</figcaption>` : ""}</figure>`;
    }
    case "button": {
      const external = b.external || /^https?:/.test(b.href || "");
      if (b.kind === "download") return `<ul class="docs docs--single">${renderDoc(ctx, b)}</ul>`;
      const label = ctx.edit ? `<span${editFld(ctx, "text", "plain", "Knapptext")}>${esc(b.text)}</span>` : esc(b.text);
      return `<p class="btn-row"><a class="btn${b.full ? " btn--block" : ""}" href="${esc(external ? b.href : localizeHref(ctx, b.href))}"${external ? ' target="_blank" rel="noopener"' : ""}>${label}${external ? extLabel(ctx) : ""}${b.full ? "" : external ? ICON.external : ICON.arrow}</a></p>`;
    }
    case "cards": return renderCards(ctx, b);
    case "video": return renderVideo(ctx, b);
    case "model3d": return renderModel3d(ctx, b);
    case "map": return renderMap(ctx, b);
    case "faq": return renderFaq(ctx, b);
    case "widget": return renderWidget(ctx, b);
    case "steps": return renderSteps(ctx, b);
    case "facts": return `<div class="container facts"><ul class="facts__row">${(b.items || []).map((i) => `<li class="facts__i${/^[ds.,+%]+$/.test(String(i.value)) ? "" : " facts__i--word"}"><strong>${esc(i.value)}</strong><span>${esc(i.label)}</span></li>`).join("")}</ul></div>`;
    case "articles": return renderArticles(ctx, b, ctx._page);
    case "table": return renderTable(ctx, b);
    case "datasheet": return renderDatasheet(ctx, b);
    case "contact": return renderContact(ctx);
    case "columns": { inColumn++; try { return renderColumns(ctx, b); } finally { inColumn--; } }
    case "social": return renderSocial(ctx);
    case "quote": return renderQuote(ctx, b);
    case "carousel": return renderCarousel(ctx, b.items, b);
    case "compare": return renderCompare(ctx, b);
    case "perfchart": return renderPerfChart(ctx, b, (n) => editFld(ctx, n), (src, alt, o) => imgTag(ctx, src, alt, o));
    case "finder": return renderFinder(ctx, b);
    case "modules": return renderModules(ctx, b);
    case "rental": return renderRental(ctx, b);
    case "rentitem": return renderRentItem(ctx, b);
    case "related": return renderRelated(ctx, b);
    case "rangechart": return renderRangeChart(ctx, b);
    case "chips": return renderChips(ctx, b);
    case "cta": return renderCta(ctx, b);
    case "stat": return renderStat(ctx, b);
    case "sizeselect": {
      const sizes = (b.sizes || []).map(String);
      return `<div class="sizesel" data-sizesel="${esc(sizes.join(","))}"><span class="sizesel__label"${editFld(ctx, "label")}>${esc(b.label || "")}</span><div class="sizesel__seg" role="radiogroup" aria-label="${esc(b.label || "")}"><button type="button" role="radio" aria-checked="true" data-k="-1">${esc(b.all || "Alla")}</button>${sizes.map((x, k) => `<button type="button" role="radio" aria-checked="false" data-k="${k}">${esc(x)}${b.unit ? " " + esc(b.unit) : ""}</button>`).join("")}</div></div>`;
    }
    case "timeline": return renderTimeline(ctx, b);
    case "explore": return renderExplore(ctx, b);
    case "creds": return renderCreds(ctx, b);
    case "clients": return renderClients(ctx, b);
    case "note": return `<aside class="anote"><p class="anote__t">${esc(b.label || ctx.ui.article_note || "Visste du?")}</p><p class="anote__x">${b.html ? localizeHtml(ctx, b.html) : esc(b.text || "")}</p></aside>`;
    case "formula": return `<details class="aform"><summary><span class="aform__f" aria-hidden="true">ƒ</span><span>${esc(b.title || ctx.ui.article_formula || "Formeln, för den som vill räkna själv")}</span></summary><div class="aform__b">${(b.rows || []).map((r) => `<div class="aform__r"><span class="aform__l">${esc(r[0])}</span><code class="aform__x">${esc(r[1])}</code></div>`).join("")}${b.example ? `<p class="aform__ex">${esc(b.example)}</p>` : ""}${b.note ? `<p class="aform__n">${esc(b.note)}</p>` : ""}</div></details>`;
    case "html": return b.html || "";
    default: return "";
  }
}

// Group the flow into: normal content (inside .container.prose) and full-bleed
// sections (document band, call-to-action) so they can break out of the column.
export function renderBlocks(ctx, blocks) {
  const out = [];
  let prose = [];
  let imgRun = [];
  const flushImgs = () => {
    if (!imgRun.length) return;
    // two or more pictures in a row become a carousel (the editor keeps them as separate, directly editable blocks)
    if (imgRun.length === 1) prose.push(renderBlock(ctx, imgRun[0]));
    else if (ctx.edit) prose.push(`<div class="gallery">${imgRun.map((x) => renderBlock(ctx, x)).join("")}</div>`);
    else prose.push(renderCarousel(ctx, imgRun));
    imgRun = [];
  };
  const flushProse = () => {
    flushImgs();
    if (prose.length) out.push(`<div class="container prose">${prose.join("\n")}</div>`);
    prose = [];
  };
  const list = blocks || [];
  let seenHeading = false; // card titles are h2 until the page has had a heading of its own, then h3 (no skipped levels)
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    ctx._cardLevel = seenHeading ? 3 : 2;
    if (b.type === "heading" || b.type === "datasheet" || (b.type === "button" && b.kind === "download")) seenHeading = true;
    if (b.type === "image" && !(isFxImage(b) && !ctx.edit)) { imgRun.push(b); continue; }
    flushImgs();
    if (b.type === "button" && b.kind === "download") {
      let run = [];
      while (i < list.length && list[i].type === "button" && list[i].kind === "download") run.push(list[i++]);
      i--;
      flushProse();
      // outside Swedish a Swedish brochure is left out when the page has one in another language
      if (!ctx.edit && ctx.lang !== "sv" && run.some((d) => { const l = docLang(ctx, d); return l && l !== "sv"; })) run = run.filter((d) => docLang(ctx, d) !== "sv");
      out.push(`<section class="docbar" aria-label="${esc(ctx.ui.documents || "Dokument")}"><div class="container"><h2 class="docbar__title">${esc(ctx.ui.documents || "Dokument")}</h2><ul class="docs">${run.map((d) => renderDoc(ctx, d)).join("")}</ul></div></section>`);
      continue;
    }
    if (!ctx.edit && b.type === "button" && b.kind !== "download") {
      const run = [];
      while (i < list.length && list[i].type === "button" && list[i].kind !== "download") run.push(list[i++]);
      i--;
      prose.push(run.length === 1 ? renderBlock(ctx, run[0]) : `<p class="btn-row btn-row--group">${run.map((x) => renderBlockInner(ctx, x).replace(/^<p class="btn-row">|<\/p>$/g, "")).join("")}</p>`);
      continue;
    }
    // the 3D picture beside the text that follows it (description, key figures, short lists), like a product page in print
    if (!ctx.edit && b.type === "model3d") {
      const right = [];
      let j = i + 1;
      while (list[j] && (list[j].type === "text" || list[j].type === "list" || (list[j].type === "heading" && (list[j].level || 2) >= 3))) right.push(list[j++]);
      if (right.length) {
        prose.push(`<div class="m3dpair"><div class="m3dpair__fig">${renderBlock(ctx, b)}</div><div class="m3dpair__txt">${right.map((x) => renderBlock(ctx, x)).join("\n")}</div></div>`);
        i = j - 1;
        continue;
      }
    }
    // a gallery followed by a video sit side by side, like the original product pages: pictures left, video right with the specification heading and list under it
    if (!ctx.edit && b.type === "carousel" && list[i + 1] && list[i + 1].type === "video") {
      const right = [list[i + 1]];
      let j = i + 2;
      if (list[j] && list[j].type === "heading" && (list[j].level || 2) >= 3 && list[j + 1] && list[j + 1].type === "list") { right.push(list[j], list[j + 1]); j += 2; }
      prose.push(`<div class="mediapair"><div class="mediapair__pics">${renderBlock(ctx, b)}</div><div class="mediapair__side">${right.map((x) => renderBlock(ctx, x)).join("\n")}</div></div>`);
      i = j - 1;
      continue;
    }
    if (b.type === "cta" || b.type === "datasheet" && false) { flushProse(); out.push(renderBlock(ctx, b)); continue; }
    if (b.type === "rental" || b.type === "rentitem") { flushProse(); out.push(`<div class="container sect">${renderBlock(ctx, b)}</div>`); continue; }
    if (b.type === "columns" || b.type === "social" || b.type === "quote") { flushProse(); out.push(`<div class="container prose sect">${renderBlock(ctx, b)}</div>`); continue; }
    prose.push(renderBlock(ctx, b));
  }
  flushProse();
  return out.join("\n");
}

// ---------- chrome ----------
export function breadcrumbItems(ctx, path) {
  if (path === "/") return [];
  const segs = path.split("/").filter(Boolean);
  const items = [{ path: "/", name: ctx.ui.home || "Startsida" }];
  let acc = "";
  for (const s of segs) {
    acc += "/" + s;
    if (ctx.pages.has(acc) && shown(ctx, acc)) items.push({ path: acc, name: navTitleOf(ctx, acc) });
  }
  return items;
}

function renderBreadcrumbs(ctx, path) {
  const items = breadcrumbItems(ctx, path);
  if (items.length < 2) return "";
  const li = items.map((it, i) => {
    const last = i === items.length - 1;
    return last
      ? `<li aria-current="page"><span>${esc(it.name)}</span></li>`
      : `<li><a href="${esc(ctx.url(it.path))}">${esc(it.name)}</a></li>`;
  }).join("");
  return `<nav class="breadcrumbs" aria-label="${esc(ctx.ui.breadcrumbs || "Brödsmulor")}"><ol>${li}</ol></nav>`;
}

// A language with `geo: ["EE", ...]` in site.json stays hidden in the menu until site.js has seen that the visitor is in one of those countries (never hidden on its own pages)
const geoAttr = (l, code, cur) => (l && Array.isArray(l.geo) && l.geo.length && code !== cur ? ` hidden data-geo="${esc(l.geo.join(" "))}"` : "");

// Same page in another language; if it does not exist (or is hidden) there, the nearest page above it that does
function langLink(ctx, code, path) {
  let p = path;
  for (let guard = 0; guard < 12; guard++) {
    if (ctx.tr(p, code)) return ctx.url(p, code);
    const i = p.lastIndexOf("/");
    if (i <= 0) break;
    p = p.slice(0, i);
  }
  return ctx.url("/", code);
}

function renderLangSwitch(ctx, path) {
  const langs = Object.entries(ctx.site.languages || {}).filter(([code, l]) => l.published && (code === ctx.defaultLang || ctx.tr("/", code) || ctx.tr(path, code)));
  if (langs.length < 2) return "";
  const cur = ctx.lang;
  const label = (c) => (ctx.site.languages[c] && ctx.site.languages[c].label) || c;
  return `<details class="lang"><summary aria-label="${esc(ctx.ui.language || "Språk")}: ${esc(label(cur))}">` +
    `<img src="${flagSrc(cur)}" alt="" width="22" height="15"><span class="lang__code">${esc(cur.toUpperCase())}</span>${ICON.chevron}</summary>` +
    `<ul class="lang__list">${langs.map(([code, l]) =>
      `<li${geoAttr(l, code, cur)}><a href="${esc(langLink(ctx, code, path))}" hreflang="${esc(htmlLang(ctx, code))}" lang="${esc(htmlLang(ctx, code))}"${code === cur ? ' aria-current="true"' : ""}>` +
      `<img src="${flagSrc(code)}" alt="" width="22" height="15"><span>${esc(label(code))}</span></a></li>`).join("")}</ul></details>`;
}

// brand logos come from a section's own listing cards (so the CMS keeps them in sync)
function brandLogoMap(ctx, root) {
  const rootT = ctx.tr(root, ctx.lang) || ctx.tr(root, ctx.defaultLang);
  const logos = new Map();
  for (const b of (rootT && rootT.blocks) || []) {
    if (b.type === "cards") for (const it of b.items) if (it.image && !logos.has(it.href)) logos.set(it.href, it.image);
  }
  return logos;
}

function renderLangRow(ctx, path) {
  const langs = Object.entries(ctx.site.languages || {}).filter(([code, l]) => l.published && (code === ctx.defaultLang || ctx.tr("/", code) || ctx.tr(path, code)));
  if (langs.length < 2) return "";
  const label = (c) => (ctx.site.languages[c] && ctx.site.languages[c].label) || c;
  return `<ul class="nav__langs" aria-label="${esc(ctx.ui.language || "Språk")}">` + langs.map(([code, l]) =>
    `<li${geoAttr(l, code, ctx.lang)}><a href="${esc(langLink(ctx, code, path))}" hreflang="${esc(htmlLang(ctx, code))}" lang="${esc(htmlLang(ctx, code))}"${code === ctx.lang ? ' aria-current="true"' : ""}>` +
    `<img src="${flagSrc(code)}" alt="" width="22" height="15"><span>${esc(label(code))}</span></a></li>`).join("") + "</ul>";
}

// Range picture in the products panel: the baked square from the build when there is one (no blending, nothing to flash)
function menuThumb(ctx, src) {
  const info = ctx.image(src);
  if (info && info.menu) return `<img class="mega__thumb" src="/assets/img/${esc(info.name)}-menu.webp" width="48" height="48" alt="" loading="lazy" decoding="async">`;
  return imgTag(ctx, src, "", { cls: "mega__thumb", sizes: "48px" });
}

// A long word-mark (much wider than high) gets the full tile width, otherwise it shrinks to a few pixels of height
function logoIsWide(ctx, src) {
  const i = ctx.image && ctx.image(src);
  return !!(i && i.w && i.h && i.w / i.h > 7);
}

// Second level of the products dropdown: pointing at a manufacturer shows its ranges and models in a panel below the logos
function megaPanel(ctx, k, id) {
  const t = ctx.tr(k, ctx.lang) || ctx.tr(k, ctx.defaultLang) || {};
  const name = navTitleOf(ctx, k);
  const cardImg = new Map();
  for (const b of flatBlocks(t.blocks || [])) {
    if (b.type === "cards" || b.type === "modules") for (const it of b.items || []) if (it.href && it.image) cardImg.set(it.href.split(/[?#]/)[0], it.image);
  }
  // a range without a card on the brand page uses the first picture of its own page (not the small logo link)
  const ownImage = (p) => {
    const pt = ctx.tr(p, ctx.lang) || ctx.tr(p, ctx.defaultLang);
    const im = pt && flatBlocks(pt.blocks || []).find((x) => (x.type === "image" && x.src && !x.href) || (x.type === "carousel" && x.items && x.items[0]) || (x.type === "compare" && x.src));
    return im ? (im.type === "carousel" ? im.items[0].src : im.src) : null;
  };
  const LIMIT = 6;
  // A brand page can lay its panel out by hand ("menu": [{title, items: [{title, href, image}]}]): groups with a heading, one link
  // with a picture per item and no list of sub pages. Without it the panel lists the child pages and their children.
  const curated = Array.isArray(t.menu) && t.menu.length ? t.menu.map((g) =>
    (g.title ? `<p class="mega__group">${esc(g.title)}</p>` : "") + (g.items || []).map((it) => {
      const base = String(it.href || "").split(/[?#]/)[0];
      if (!/^https?:/.test(base) && !(ctx.pages.has(base) && shown(ctx, base))) return "";
      const img = it.image || cardImg.get(base) || ownImage(base);
      return `<div class="mega__cat${img ? " has-thumb" : ""}"><a class="mega__cat-title" href="${esc(localizeHref(ctx, it.href))}">` + (img ? menuThumb(ctx, img) : "") + `<span>${esc(it.title || navTitleOf(ctx, base))}</span></a></div>`;
    }).join("")).join("") : "";
  const cats = curated || ctx.children(k).filter((c) => shown(ctx, c)).map((c) => {
    const kids = ctx.children(c).filter((x) => shown(ctx, x));
    const img = cardImg.get(c) || ownImage(c);
    const lis = kids.slice(0, LIMIT).map((x) => `<li><a href="${esc(ctx.url(x))}">${esc(navTitleOf(ctx, x))}</a></li>`).join("") +
      (kids.length > LIMIT ? `<li class="mega__more"><a href="${esc(ctx.url(c))}">${esc((ctx.ui.mega_more || "Visa alla ({n})").replace("{n}", String(kids.length)))}</a></li>` : "");
    return `<div class="mega__cat${img ? " has-thumb" : ""}"><a class="mega__cat-title" href="${esc(ctx.url(c))}">` +
      (img ? menuThumb(ctx, img) : "") + `<span>${esc(navTitleOf(ctx, c))}</span></a>` + (lis ? `<ul>${lis}</ul>` : "") + "</div>";
  }).join("");
  const desc = String(t.description || "").replace(/<[^>]+>/g, "").trim();
  // one tidy sentence: the first sentence if it is short, else cut back to the last comma (or last whole word)
  // and never end on a dangling little word. Descriptions that were cut off with an ellipsis are treated the same way.
  const cut = (txt) => {
    let x = txt.replace(/(\.\.\.|…)$/, "").trim();
    const comma = Math.max(x.lastIndexOf(","), x.lastIndexOf(";"));
    if (comma > x.length * 0.45) x = x.slice(0, comma);
    x = x.replace(/(\s+(?:\S{1,3}|och|med|för|som|till|från|inom|eller|samt|and|for|with|from|that|their|which|into|para|con|del|desde|como|sobre|entre|til|fra))+$/i, "").replace(/[,;:.]$/, "");
    return x + "…";
  };
  const first = (desc.match(/^.{20,260}?[.!?](\s|$)/) || [""])[0].trim();
  let short = first || desc;
  if (/(\.\.\.|…)$/.test(short)) short = cut(short);
  else if (short.length > 260) short = cut(short.slice(0, short.lastIndexOf(" ", 240)));
  return `<section class="mega__panel${cats ? "" : " mega__panel--solo"}" id="${id}" aria-label="${esc(name)}">` +
    `<div class="mega__intro"><p class="mega__kicker">${esc(ctx.ui.mega_brand || "Tillverkare")}</p><a class="mega__name" href="${esc(ctx.url(k))}">${esc(name)}</a>` +
    `<a class="btn btn--sm mega__profile" href="${esc(ctx.url(k))}"><span>${esc((ctx.ui.mega_all || "Hela {name}").replace("{name}", name))}</span>${ICON.arrow}</a>` +
    (short ? `<p class="mega__desc">${esc(short)}</p>` : "") + "</div>" +
    (cats ? `<div class="mega__cats">${cats}</div>` : "") + "</section>";
}

function renderHeader(ctx, current) {
  const site = ctx.site;
  const navPaths = (site.nav && site.nav.length ? site.nav : []).filter((p) => ctx.pages.has(p) && shown(ctx, p));
  const items = navPaths.map((p) => {
    const kids = ctx.pages.get(p) && ctx.pages.get(p).noMenu ? [] : ctx.children(p).filter((c) => shown(ctx, c));
    const active = isUnder(current, p);
    const label = navTitleOf(ctx, p);
    const tt = ctx.tr(p, ctx.lang) || {}, short = tt.navShort && tt.navShort !== label ? tt.navShort : "";
    // a shorter label (navShort) takes over when the header gets tight, see .nav__short in the CSS
    const link = `<a href="${esc(ctx.url(p))}"${active && current === p ? ' aria-current="page"' : ""}${short ? ` aria-label="${esc(label)}"` : ""}>${short ? `<span class="nav__long">${esc(label)}</span><span class="nav__short" aria-hidden="true">${esc(short)}</span>` : esc(label)}</a>`;
    if (!kids.length || !(site.megaMenu !== false)) return `<li class="nav__item${active ? " is-active" : ""}">${link}</li>`;
    // dropdown = the brand logos straight away (a row that follows the mouse sideways), no section label
    const logos = brandLogoMap(ctx, p);
    const tiles = kids.map((k, n) => {
      const src = (ctx.pages.get(k) && (ctx.pages.get(k).menuLogo || ctx.pages.get(k).logo)) || logos.get(k);
      const name = navTitleOf(ctx, k);
      return `<li><a class="logorow__item" href="${esc(ctx.url(k))}" data-panel="mp-${n}" aria-describedby="mp-${n}">` +
        (src ? `<span class="logorow__img">${imgTag(ctx, src, name, { cls: logoIsWide(ctx, src) ? "logorow__logo logorow__logo--wide" : "logorow__logo", sizes: "160px" })}</span>` : "") +
        `<span class="logorow__name">${esc(name)}</span></a></li>`;
    }).join("");
    return `<li class="nav__item nav__item--mega${active ? " is-active" : ""}">${link}` +
      `<button class="nav__toggle" type="button" aria-expanded="false" aria-label="${esc(ctx.ui.submenu || "Visa undermeny")}: ${esc(label)}">${ICON.chevron}</button>` +
      `<div class="mega mega--logos"><div class="container"><ul class="logorow">${tiles}</ul></div>` +
      `<div class="mega__stage"><div class="container mega__panels">${kids.map((k, n) => megaPanel(ctx, k, `mp-${n}`)).join("")}</div></div></div></li>`;
  }).join("");
  return `<header class="site-header" data-header><div class="container site-header__inner">` +
    `<a class="logo" href="${esc(ctx.url("/"))}" aria-label="${esc(site.name)}, ${esc(ctx.ui.home || "Startsida")}"><img src="/assets/brand/logo.svg" alt="${esc(site.name)}" width="200" height="32"></a>` +
    `<nav class="nav" id="site-nav" aria-label="${esc(ctx.ui.main_nav || "Huvudmeny")}"><ul class="nav__list">${items}</ul>${renderLangRow(ctx, current)}</nav>` +
    `<div class="header-tools">${headerCta(ctx)}<button class="icon-btn" type="button" data-search-open aria-label="${esc(ctx.ui.search || "Sök")}">${ICON.search}</button>` +
    `${renderLangSwitch(ctx, current)}` +
    `<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav"><span class="nav-toggle__bars" aria-hidden="true"></span><span class="sr-only">${esc(ctx.ui.menu || "Meny")}</span></button></div>` +
    `</div></header>`;
}

// Section bar (the orange bar): while inside a section with a catalogue tree
// (default: /produkter) show its direct children, and the active child's children below.
function renderSubnav(ctx, current) {
  const roots = ctx.site.sectionBars || ["/produkter"];
  const root = roots.find((r) => isUnder(current, r) && ctx.pages.has(r));
  if (!root) return "";
  const avail = (p) => shown(ctx, p);
  const l1 = ctx.children(root).filter(avail);
  if (!l1.length) return "";
  const act1 = l1.find((p) => isUnder(current, p));
  const link = (p, cur, extra = "") => `<li><a class="subnav__link${cur ? " is-current" : ""}${extra}" href="${esc(ctx.url(p))}"${cur ? ' aria-current="true"' : ""}>${esc(navTitleOf(ctx, p))}</a></li>`;
  // brand logos come from the section's own listing cards (so the CMS keeps them in sync)
  const logos = brandLogoMap(ctx, root);
  const logoLink = (p, cur) => {
    const src = (ctx.pages.get(p) && ctx.pages.get(p).logo) || logos.get(p);
    const name = navTitleOf(ctx, p);
    if (!src) return link(p, cur);
    return `<li><a class="subnav__link subnav__link--logo${cur ? " is-current" : ""}" href="${esc(ctx.url(p))}"${cur ? ' aria-current="true"' : ""}>` +
      `${imgTag(ctx, src, name, { cls: "subnav__logo", sizes: "120px" })}</a></li>`;
  };
  // logos straight away (no "PRODUKTER" label); the row follows the mouse sideways (data-scrub)
  // The pinned logo strip duplicates the logo dropdown in the header; kept behind a switch (site.json: sectionBarLogos)
  const bar1 = ctx.site.sectionBarLogos !== true ? "" : `<nav class="subnav subnav--1" aria-label="${esc(navTitleOf(ctx, root))}"><div class="container"><ul data-scrub>` +
    l1.map((p) => logoLink(p, p === act1)).join("") + `</ul></div></nav>`;
  let bar2 = "";
  if (act1) {
    const l2 = ctx.children(act1).filter(avail);
    if (l2.length) {
      const act2 = l2.find((p) => isUnder(current, p));
      bar2 = `<nav class="subnav subnav--2" aria-label="${esc(navTitleOf(ctx, act1))}"><div class="container"><ul data-scrub>` +
        `<li class="subnav__root"><a class="subnav__link${current === act1 ? " is-current" : ""}" href="${esc(ctx.url(act1))}">${esc(navTitleOf(ctx, act1))}</a></li>` +
        l2.map((p) => link(p, p === act2)).join("") + `</ul></div></nav>`;
    }
  }
  return bar1 + bar2;
}

// Sticky "call us" bar for phones: visitors are often on a building site with one hand free
function renderCallBar(ctx) {
  const phones = (ctx.site.contact || {}).phones || [];
  const p = phones.find((x) => /^\s*(\+?46|0)\s*-?\s*7/.test(x.value || "")) || phones.find((x) => /mobil|mobile|móvil/i.test(x.label || "")) || phones[0];
  if (!p) return "";
  // one line next to the number: the long labels ("Paskambinkite mums") keep their first word only
  const callLabel = ["lt", "lv", "et", "ru"].includes(ctx.lang) ? (ctx.ui.call_us || "").split(" ")[0] : ctx.ui.call_us || "Ring oss";
  return `<div class="callbar" data-callbar><span class="callbar__fire" aria-hidden="true"><span class="callbar__flow"></span><span class="callbar__blob b1"></span><span class="callbar__blob b2"></span><span class="callbar__blob b3"></span><span class="callbar__glow"><i></i></span></span><a class="callbar__link" href="${esc(telHref(p.value))}">${ICON.phone}<span class="callbar__text">${esc(callLabel)}</span><span class="callbar__num">${esc(phoneText(ctx, p.value))}</span></a></div>`;
}

function renderFooter(ctx) {
  const s = ctx.site;
  const c = s.contact || {};
  const avail = (p) => shown(ctx, p);
  const brands = ctx.pages.has("/produkter") ? ctx.children("/produkter").filter(avail) : [];
  const company = (s.nav || []).filter((p) => p !== "/produkter" && ctx.pages.has(p) && avail(p));
  const privacyPath = s.privacyPath && ctx.pages.has(s.privacyPath) && avail(s.privacyPath) ? s.privacyPath : null;
  const social = (s.social || []).map((x) => `<li><a class="ext" href="${esc(x.url)}" rel="noopener me" target="_blank">${esc(x.name)}${extLabel(ctx)}</a></li>`).join("");
  const analyticsOn = s.analytics && s.analytics.enabled && s.analytics.measurementId;
  const footerAbout = String(((ctx.tr("/", ctx.lang) || {}).lead) || "").replace(/\s+/g, " ").trim();
  const phones = (c.phones || []).map((p) => `<li>${ICON.phone}<span class="sr-only">${esc(p.label || "")}: </span><a href="${esc(telHref(p.value))}">${esc(phoneText(ctx, p.value))}</a></li>`).join("");
  return `<footer class="site-footer"><div class="container site-footer__grid">` +
    `<div class="site-footer__about"><img class="site-footer__logo" src="/assets/brand/logo-white.svg" alt="${esc(s.name)}" width="190" height="30" loading="lazy">` +
    `<p>${esc(s.legalName || s.name)}</p>${s.orgNumber ? `<p class="muted">${esc(ctx.ui.org_no || "Org.nr")} ${esc(s.orgNumber)}</p>` : ""}${footerAbout || tagline(ctx) ? `<p class="muted site-footer__tag">${esc(footerAbout || tagline(ctx))}</p>` : ""}</div>` +
    (brands.length ? `<nav aria-label="${esc(navTitleOf(ctx, "/produkter"))}"><h2 class="site-footer__h">${esc(navTitleOf(ctx, "/produkter"))}</h2><ul class="site-footer__links site-footer__links--cols">${brands.map((b) => `<li><a href="${esc(ctx.url(b))}">${esc(navTitleOf(ctx, b))}</a></li>`).join("")}</ul></nav>` : "") +
    `<nav aria-label="${esc(ctx.ui.footer_nav || "Sidfot")}"><h2 class="site-footer__h">${esc(ctx.ui.company || "Företaget")}</h2><ul class="site-footer__links">${company.map((p) => `<li><a href="${esc(ctx.url(p))}">${esc(navTitleOf(ctx, p))}</a></li>`).join("")}` +
    `${privacyPath ? `<li><a href="${esc(legalUrl(ctx, privacyPath))}"${legalLang(ctx, privacyPath) !== ctx.lang ? ` hreflang="${esc(htmlLang(ctx, legalLang(ctx, privacyPath)))}"` : ""}>${esc((() => { const t = ctx.tr(privacyPath, legalLang(ctx, privacyPath)); return t ? (t.navTitle || t.title || t.h1) : privacyPath; })())}</a></li>` : ""}` +
    `${analyticsOn ? `<li><button type="button" class="linklike" data-consent-open>${esc(ctx.ui.cookie_settings || "Cookie-inställningar")}</button></li>` : ""}</ul></nav>` +
    `<div><h2 class="site-footer__h">${esc(ctx.ui.contact_us || "Kontakt")}</h2><ul class="site-footer__contact">` +
    `${c.email ? `<li>${ICON.mail}<a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : ""}${phones}</ul>` +
    `${c.address ? `<p class="muted">${esc(c.address)}</p>` : ""}${hoursText(ctx) ? `<p class="muted">${esc(ctx.ui.contact_hours || "Kontorstid")}: ${esc(hoursText(ctx))}</p>` : ""}${social ? `<ul class="site-footer__links site-footer__social">${social}</ul>` : ""}</div>` +
    `</div><div class="site-footer__legal"><div class="container"><small>© ${new Date().getFullYear()} ${esc(s.legalName || s.name)}</small></div></div></footer>`;
}

// ---------- SEO ----------
// Phone number and the offer button in the header (computers; phones have the phone bar)
function headerCta(ctx) {
  const c = (ctx.site && ctx.site.contact) || {}, p = c.phones && c.phones[0];
  const offer = ctx.pages && ctx.pages.has("/offert") ? `<a class="hdr-offer" href="${esc(localizeHref(ctx, "/offert"))}">${esc(ctx.ui.quote_title || "Få offert")}</a>` : "";
  const phone = p ? `<a class="hdr-phone" href="${esc(telHref(p.value))}">${ICON.phone}<span>${esc(p.value)}</span></a>` : "";
  return phone || offer ? `<div class="hdr-cta">${phone}${offer}</div>` : "";
}

export function seoTitle(ctx, page, t) {
  const s = ctx.site;
  if (t.seoTitle) return t.seoTitle;
  if (page.path === "/") return `${s.name} | ${t.tagline || tagline(ctx) || t.h1}`;
  const base = t.h1 || t.title;
  const segs = page.path.split("/").filter(Boolean);
  let brand = "";
  if (segs.length >= 3) {
    const bp = "/" + segs.slice(0, 2).join("/");
    const bt = ctx.tr(bp, ctx.lang) || ctx.tr(bp, ctx.defaultLang);
    if (bt) brand = bt.h1 || bt.title;
  }
  const withBrand = brand && brand !== base ? `${base} | ${brand}` : base;
  const full = `${withBrand} | ${s.name}`;
  return full.length <= 62 ? full : `${base} | ${s.name}`;
}

// Keep meta descriptions at snippet length (search engines cut at ~155-160 chars)
const clip = (s, n = 160) => (s.length <= n + 6 ? s : s.slice(0, s.lastIndexOf(" ", n - 2)).replace(/[,.;:s-]+$/, "") + "…");
function pageDescription(ctx, page, t) {
  if (t.description && t.description.trim()) return clip(t.description.trim());
  const first = flatBlocks(t.blocks).find((b) => b.type === "text");
  const txt = first ? stripTags(first.html) : t.lead || "";
  if (txt.length > 50) return txt.length > 158 ? txt.slice(0, txt.lastIndexOf(" ", 155)) + "…" : txt;
  return `${t.h1 || t.title}: ${tagline(ctx) || ctx.site.name}`;
}

function ogImage(ctx, page, t) {
  const cand = (page.hero && page.hero.image) || (flatBlocks(t.blocks).find((b) => b.type === "image") || {}).src
    || ((t.blocks || []).flatMap((b) => (b.type === "cards" ? b.items : [])).find((i) => i.image) || {}).image;
  if (cand) {
    const info = ctx.image(cand);
    if (info && info.widths && info.widths.length) {
      const w = info.widths.find((x) => x >= 1200) || info.widths[info.widths.length - 1];
      return ctx.abs(`/assets/img/${info.name}-${w}.webp`);
    }
    return ctx.abs(cand);
  }
  return ctx.abs("/assets/brand/og-default.png");
}

function jsonLd(ctx, page, t, canonical, crumbs) {
  const s = ctx.site;
  const org = {
    "@type": "Organization",
    "@id": ctx.abs("/") + "#org",
    name: s.legalName || s.name,
    alternateName: s.name,
    url: ctx.abs("/"),
    logo: ctx.abs("/assets/brand/logo.png"),
    ...(s.contact && s.contact.email ? { email: s.contact.email } : {}),
    ...(s.contact && s.contact.phones && s.contact.phones.length ? { telephone: s.contact.phones.map((p) => telHref(p.value).replace("tel:", "")) } : {}),
    ...(s.contact && s.contact.addressDetail ? { address: { "@type": "PostalAddress", streetAddress: s.contact.addressDetail.street, postalCode: s.contact.addressDetail.postalCode, addressLocality: s.contact.addressDetail.locality, addressRegion: s.contact.addressDetail.region, addressCountry: s.contact.addressDetail.country || "SE" } } : {}),
    ...(s.contact && s.contact.hours && s.contact.hours.opens && s.contact.phones && s.contact.phones.length ? { contactPoint: { "@type": "ContactPoint", contactType: "customer service", telephone: telHref(s.contact.phones[0].value).replace("tel:", ""), ...(s.contact.email ? { email: s.contact.email } : {}), areaServed: "SE", availableLanguage: ["sv", "en"], hoursAvailable: { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: s.contact.hours.opens, closes: s.contact.hours.closes } } } : {}),
    ...(s.orgNumber ? { identifier: s.orgNumber } : {}),
    ...(s.social && s.social.length ? { sameAs: s.social.map((x) => x.url) } : {})
  };
  const graph = [org];
  if (page.path === "/") {
    graph.push({ "@type": "WebSite", "@id": ctx.abs("/") + "#website", url: ctx.abs("/"), name: s.name, inLanguage: htmlLang(ctx, ctx.lang), publisher: { "@id": org["@id"] } });
  }
  const type = page.template === "contact" ? "ContactPage" : "WebPage";
  graph.push({
    "@type": type, "@id": canonical + "#webpage", url: canonical, name: seoTitle(ctx, page, t),
    description: pageDescription(ctx, page, t), inLanguage: htmlLang(ctx, ctx.lang), isPartOf: { "@id": ctx.abs("/") + "#website" },
    ...(crumbs.length > 1 ? { breadcrumb: { "@id": canonical + "#breadcrumb" } } : {}),
    primaryImageOfPage: { "@type": "ImageObject", url: ogImage(ctx, page, t) }
  });
  if (crumbs.length > 1) {
    graph.push({
      "@type": "BreadcrumbList", "@id": canonical + "#breadcrumb",
      itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: ctx.abs(ctx.url(c.path)) }))
    });
  }
  if (page.template === "product") {
    const segs = page.path.split("/").filter(Boolean);
    const brandT = segs.length >= 2 ? (ctx.tr("/" + segs.slice(0, 2).join("/"), ctx.lang) || ctx.tr("/" + segs.slice(0, 2).join("/"), ctx.defaultLang)) : null;
    graph.push({
      "@type": "Product", "@id": canonical + "#product", name: t.h1 || t.title, description: pageDescription(ctx, page, t),
      url: canonical, image: ogImage(ctx, page, t),
      ...(brandT ? { brand: { "@type": "Brand", name: brandT.h1 || brandT.title } } : {}),
      mainEntityOfPage: { "@id": canonical + "#webpage" }
    });
  }
  if (page.template === "article") {
    graph.push({
      "@type": "Article", "@id": canonical + "#article", headline: t.h1 || t.title, description: pageDescription(ctx, page, t),
      ...(page.date ? { datePublished: page.date, dateModified: page.updated || page.date } : {}), inLanguage: htmlLang(ctx, ctx.lang),
      author: { "@id": ctx.abs("/") + "#org" }, publisher: { "@id": ctx.abs("/") + "#org" }, image: ogImage(ctx, page, t),
      ...(Array.isArray(page.tags) && page.tags.length ? { keywords: page.tags.map((x) => tagName(ctx, x)).join(", ") } : {}), mainEntityOfPage: { "@id": canonical + "#webpage" }
    });
  }
  const faqs = flatBlocks(t.blocks || []).filter((b) => b.type === "faq").flatMap((b) => b.items || []).filter((i) => i && i.q && i.a);
  if (faqs.length) graph.push({ "@type": "FAQPage", "@id": canonical + "#faq", mainEntity: faqs.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: String(i.a).replace(/<[^>]+>/g, "") } })) });
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
}

// ---------- main entry ----------
// Product / brand pages: [logo | photo(s)] left, [intro text | spec list] right,
// the way the original page was laid out. The brand logo that links back to the
// brand moves into the breadcrumb row.
function composeBody(ctx, page, t) {
  // a block with "hidden": true is kept in the content but not shown on the site (the editor still shows it)
  const blocks = (ctx.edit ? t.blocks || [] : (t.blocks || []).filter((b) => !(b && b.hidden))).map((b, i) => (ctx.edit ? { ...b, __i: i } : b));
  let crumbLogo = null;
  const anc = ancestorsOf(page.path);
  const li = blocks.findIndex((b) => b.type === "image" && b.href && anc.includes(b.href));
  if (li >= 0 && li <= 1) { crumbLogo = blocks.splice(li, 1)[0]; }
  let splitHtml = "";
  const template = page.template || "page";
  if (template === "brand" || template === "product") {
    let n = 0;
    while (n < blocks.length && ["image", "carousel", "compare", "text", "list", "heading", "stat"].includes(blocks[n].type)) n++;
    // a heading that introduces what comes after the opening split (a row of tiles, a table, ...) belongs to that, not to the text column
    while (n > 0 && blocks[n - 1].type === "heading" && n < blocks.length) n--;
    const lead = blocks.slice(0, n);
    const isMedia = (b) => (b.type === "image" && !b.inline) || b.type === "carousel" || b.type === "compare";
    const media = lead.filter(isMedia);
    const text = lead.filter((b) => !isMedia(b));
    if (media.length && text.length) {
      blocks.splice(0, n);
      inColumn++;
      splitHtml = `<div class="container"><div class="split"><div class="split__media">${media.map((b) => renderBlock(ctx, b)).join("")}</div>` +
        `<div class="split__body prose">${text.map((b) => renderBlock(ctx, b)).join("\n")}</div></div></div>`;
      inColumn--;
    }
  }
  return { crumbLogo, splitHtml, rest: blocks };
}

// A slim bar that slides up on computers once the visitor has scrolled into a product page: "Get a quote on <model>" and the phone number.
// It steps aside when the closing quote band comes into view (site.js).
function productStickyCta(ctx, page, t) {
  if (ctx.edit || page.template !== "product" || ctx.site.productQuoteCta === false || !ctx.pages.has("/offert")) return "";
  const u = ctx.ui, c = (ctx.site && ctx.site.contact) || {}, p = c.phones && c.phones[0];
  let name = t.h1 || t.title;
  if (t.title && t.title !== name && t.title.length <= 12 && !name.toLowerCase().includes(t.title.toLowerCase())) name = `${t.title}, ${name}`;
  const href = localizeHref(ctx, "/offert") + "?produkt=" + encodeURIComponent(name);
  return `<div class="stickycta" data-stickycta aria-label="${esc(name)}"><strong class="stickycta__name">${esc(name)}</strong><a class="btn" href="${esc(href)}">${esc(u.quote_title || "Få offert")}${ICON.arrow}</a>${p ? `<a class="stickycta__tel" href="${esc(telHref(p.value))}">${ICON.phone}<span>${esc(p.value)}</span></a>` : ""}</div>`;
}

// Closing "request a quote" band on product and brand pages (not in the editor; skipped when the page has its own cta/quote block;
// switch off with site.productQuoteCta = false). The product name travels in ?produkt= and pre-fills the form.
function productQuoteCta(ctx, page, t, name) {
  if (ctx.edit || (page.template !== "product" && page.template !== "brand") || ctx.site.productQuoteCta === false) return "";
  if (!ctx.pages.has("/offert")) return "";
  if (flatBlocks(t.blocks || []).some((b) => b.type === "cta" || b.type === "quote")) return "";
  const u = ctx.ui;
  if (page.template === "product" && t.title && t.title !== name && t.title.length <= 12 && !name.toLowerCase().includes(t.title.toLowerCase())) name = `${t.title}, ${name}`; // short model code + name, e.g. "ST-5, Silon"
  // the first document of the page that is shown in this language goes along: the thank-you step after sending offers it
  const docs = flatBlocks(t.blocks || []).filter((b) => b.type === "button" && b.kind === "download" && !b.hidden && /^\/assets\/docs\/[A-Za-z0-9._-]+\.pdf$/.test(b.href || "") && !(ctx.lang !== ctx.defaultLang && docLang(ctx, b) === "sv"));
  const doc = docs.find((b) => /datablad|datasheet|tds|broschyr|brochure|katalog|catalog/i.test(b.text || b.label || "")) || docs[0];
  const href = localizeHref(ctx, "/offert") + "?produkt=" + encodeURIComponent(name) + (doc && String(doc.text || doc.label || "").length <= 80 ? "&doc=" + encodeURIComponent(doc.href.split("/").pop()) + "&dn=" + encodeURIComponent(doc.text || doc.label) : "");
  const stock = page.stock === "stock" ? u.stock_in || "Lagerförs" : page.stock === "order" ? u.stock_order || "Levereras på beställning" : "";
  // the product name gets a slow orange underline when the band scrolls into view (site.js adds .is-seen): a quiet nudge, not an alarm
  const titleHtml = String(u.quote_cta_title || "Få offert på {name}").split("{name}").map(esc).join(`<span class="cta__name">${esc(name)}</span>`);
  return `<section class="cta"><div class="container cta__inner"><div class="cta__text"><h2>${titleHtml}</h2>${stock ? `<p class="cta__stock cta__stock--${esc(page.stock)}"><span aria-hidden="true"></span>${esc(stock)}</p>` : ""}<p>${esc(fmtTpl(u.quote_cta_text || "Berätta kort vad du behöver, så återkommer vi med pris och leveranstid.", personOf(ctx)))}</p></div>` +
    `<div class="cta__btns"><a class="btn btn--light" href="${esc(href)}">${esc(u.quote_title || "Få offert")}${ICON.arrow}</a>${rentBtn(ctx, page)}</div></div></section>`;
}
// a machine in the rental fleet: a second button in the closing band, straight to a rental request
function rentBtn(ctx, page) {
  const r = page.template === "product" && !ctx.edit ? rentalIndex(ctx).get(page.path) : null;
  if (!r || r.out) return "";
  return `<a class="btn btn--ghost-light" href="${esc(rentQuoteHref(ctx, r.title))}">${esc(ctx.ui.rent_quote || "Begär hyrofferta")}</a>`;
}
// the mark beside the breadcrumbs: this machine is in the rental fleet (greyed when it cannot be rented right now)
function rentPill(ctx, page) {
  const r = page.template === "product" && !ctx.edit ? rentalIndex(ctx).get(page.path) : null;
  if (!r) return "";
  return `<a class="rentpill${r.out ? " rentpill--out" : ""}" href="${esc(r.page ? localizeHref(ctx, r.page) : localizeHref(ctx, r.list) + "#" + r.id)}"><span aria-hidden="true"></span>${esc(r.out ? ctx.ui.rent_pill_out || "I vår hyrespark, inte ledig just nu" : ctx.ui.rent_pill || "Finns att hyra")}</a>`;
}

// "Product of Switzerland": only on the first page of a brand (the brand page; further down the small logo sits in this place). Quiet by default,
// it opens on hover, focus or tap with what else is known: page.origin = { country: "ch", since: 1875, more: { sv: "…", en: "…" } }
function renderOrigin(ctx, page, t) {
  const o = page.template === "brand" ? page.origin : null;
  if (!o || !o.country) return "";
  let name = ""; try { name = new Intl.DisplayNames([ctx.lang || "sv"], { type: "region" }).of(String(o.country).toUpperCase()) || ""; } catch { /* no region names */ }
  if (!name) return "";
  const years = o.since ? new Date().getFullYear() - Number(o.since) : 0;
  const more = [(o.more && (o.more[ctx.lang] || o.more[ctx.defaultLang] || o.more.en)) || "", o.since ? fmtTpl(ctx.ui.origin_since || "Since {y} ({n} years)", { y: o.since, n: years }) : ""].filter(Boolean);
  return `<div class="origin"><button type="button" class="origin__btn" aria-expanded="false"><img src="${flagSrc(o.country)}" alt="" width="20" height="14"><span class="origin__main">${esc(ctx.ui.origin_of || "Product of")} <b>${esc(name)}</b></span>${more.length ? `<span class="origin__more">${more.map((x) => `<span class="origin__line">${esc(x)}</span>`).join("")}</span>` : ""}</button></div>`;
}
const personOf = (ctx) => {
  const c = (ctx.site && ctx.site.contact) || {};
  const full = (c.person && c.person.name) || "";
  return { person: full.split(/\s+/)[0] || "", phone: (c.phones && c.phones[0] && c.phones[0].value) || "" };
};
const fmtTpl = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));

export function renderMain(ctx, page, t) {
  ctx._page = page;
  const { crumbLogo, splitHtml, rest } = composeBody(ctx, page, t);
  const crumbs = renderBreadcrumbs(ctx, page.path);
  const logo = crumbLogo
    ? `<a class="crumbs__logo" href="${esc(localizeHref(ctx, crumbLogo.href))}" style="--crumb-h:${crumbLogoHeight(ctx, crumbLogo)}px${crumbLogo.maxWidth ? `;--crumb-logo-w:${Math.round(Number(crumbLogo.maxWidth))}px` : ""}"${ctx.edit && crumbLogo.__i != null ? ` data-bk-i="${crumbLogo.__i}" data-bk-type="image"` : ""}>${imgTag(ctx, crumbLogo.src, crumbLogo.alt || "", { sizes: "120px" }).replace('loading="lazy"', 'loading="eager"')}</a>`
    : "";
  const origin = renderOrigin(ctx, page, t);
  const heroImg = page.hero && page.hero.image ? page.hero.image : null;
  const title = t.h1 || t.title;
  const isHome = page.path === "/";
  // on the home page a facts block marked "hero" is shown as a slim line inside the banner
  let heroFacts = "";
  if (isHome && !ctx.edit) {
    const fi = rest.findIndex((b) => b && b.type === "facts" && b.hero);
    if (fi >= 0) { const fb = rest.splice(fi, 1)[0]; heroFacts = `<ul class="hero__facts">${(fb.items || []).map((i, k) => i.tip ? `<li class="hf hf--tip" tabindex="0" aria-describedby="hf-tip-${k}"><strong>${esc(i.value)}</strong>${i.label ? `<span>${esc(i.label)}</span>` : ""}<span class="hf__tip" id="hf-tip-${k}" role="tooltip">${esc(i.tip)}</span></li>` : `<li class="hf"><strong>${esc(i.value)}</strong>${i.label ? `<span>${esc(i.label)}</span>` : ""}</li>`).join("")}</ul>`; }
  }
  const anc = ancestorsOf(page.path).filter((p) => ctx.pages.has(p) && shown(ctx, p));
  const eyebrow = !isHome && anc.length ? `<p class="hero__eyebrow">${anc.slice(-2).map((p) => esc(navTitleOf(ctx, p))).join(" · ")}</p>` : "";
  const ctas = (t.ctas || []).map((c, i) => `<a class="btn${i ? " btn--ghost-light" : ""}" href="${esc(localizeHref(ctx, c.href))}">${esc(c.text)}${i ? "" : ICON.arrow}</a>`).join("");
  const pageFld = (k) => (ctx.edit ? ` data-bk-page="${k}" data-bk-kind="plain"` : "");
  const display = t.display && !ctx.edit;
  // with a display line the banner only carries that line; the real heading and the lead sit in a calm intro right under the banner
  const introHtml = display && isHome ? (t.lead ? `<section class="intro intro--home"><div class="container intro__inner">${homeLogoGrid(ctx, t) || `<p class="intro__lead">${esc(t.lead)}</p>`}</div></section>` : "") : display ? `<section class="intro"><div class="container intro__inner"><h1 class="intro__h">${esc(title)}</h1>${t.lead ? `<p class="intro__lead">${esc(t.lead)}</p>` : ""}</div></section>` : "";
  const headHtml = display && isHome ? `<p class="hero__slogan">${esc(t.display)}</p><h1 class="hero__what">${esc(title)}</h1>${t.lead ? `<p class="hero__lead hero__lead--home">${esc(t.leadShort || t.lead)}</p>` : ""}${ctas ? `<div class="hero__ctas">${ctas}</div>` : ""}` : `${eyebrow}${display ? `<p class="hero__title">${esc(t.display)}</p>` : `<h1 class="hero__title"${pageFld("h1")}>${esc(title)}</h1>`}${!display && (t.lead || (ctx.edit && heroImg)) ? `<p class="hero__lead"${pageFld("lead")}>${esc(t.lead || "")}</p>` : ""}${ctas ? `<div class="hero__ctas">${ctas}</div>` : ""}`;
  const heroInner = `<div class="container hero__inner">${headHtml}${heroFacts}</div>`;
  // Split banner (the products page): two pictures meet in a diagonal; site.js greys out the side that is not selected in the filter
  const split = page.hero && page.hero.split && page.hero.split.a && page.hero.split.b ? page.hero.split : null;
  // a language that lists only machines (or only material) gets that picture alone: no diagonal, nothing greyed out
  const groupsHere = split ? new Set(flatBlocks(t.blocks || []).filter((b) => b.type === "cards").flatMap((b) => b.items || []).filter((it) => it && it.group && shown(ctx, it.href)).map((it) => it.group)) : new Set();
  const solo = split && groupsHere.size === 1 ? [...groupsHere][0] : null;
  const splitImgs = solo
    ? imgTag(ctx, solo === "machines" ? split.a : (split.bWide || split.b), "", { cls: `hero__img hero__img--${solo === "machines" ? "a" : "m"}`, eager: true, sizes: "100vw" })
    : split
    ? imgTag(ctx, split.a, "", { cls: "hero__img hero__img--a", eager: true, sizes: "100vw" }) + imgTag(ctx, split.b, "", { cls: "hero__img hero__img--b", eager: true, sizes: "100vw" })
    : "";
  const isArticle = page.template === "article" && !ctx.edit;
  const artActs = `<span class="ahead__act"><button type="button" class="abtn" data-print><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="9"/><path d="M7 14h10v7H7z"/></svg><span>${esc(ctx.ui.article_print || "Skriv ut")}</span></button><button type="button" class="abtn" data-copy><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg><span>${esc(ctx.ui.article_copy || "Kopiera länk")}</span></button></span>`;
  const aTags = isArticle ? (page.tags || []).slice(0, 3).map((x) => `<a href="${esc(tagUrl(ctx, x))}">${esc(tagName(ctx, x))}</a>`).join("<span aria-hidden=\"true\"> · </span>") : "";
  const articleHead = isArticle
    ? `<header class="ahead" data-l-contents="${esc(ctx.ui.article_contents || "Innehåll")}" data-l-copied="${esc(ctx.ui.article_copied || "Länken är kopierad")}" data-l-print="${esc(ctx.ui.article_print || "Skriv ut")}"><div class="container ahead__inner">` +
      `${crumbs ? `<div class="ahead__crumbs">${crumbs}</div>` : ""}${aTags ? `<p class="ahead__kicker">${aTags}</p>` : ""}<h1 class="ahead__h">${softHyphens(esc(title))}</h1>${t.summary ? `<p class="ahead__lead">${esc(t.summary)}</p>` : ""}` +
      `<div class="ahead__meta"><span>${esc(articleDate(ctx, page.date))}</span><span>${esc(fmtTpl(ctx.ui.article_read || "{n} min läsning", { n: readMinutes(t.blocks) }))}</span>` +
      `${artActs}</div>` +
      `<p class="ahead__url">${esc(ctx.abs(ctx.url(page.path, ctx.lang)))}</p></div>` +
      `${page.image ? `<figure class="container ahead__fig">${imgTag(ctx, page.image, "", { eager: true, sizes: "(min-width: 1240px) 1200px, 100vw" }).replace('loading="lazy"', 'loading="eager"')}</figure>` : ""}</header>`
    : "";
  const hero = isArticle ? articleHead : heroImg
    ? `<section class="hero${isHome ? " hero--home" : ""}${split ? " hero--split" : ""}${solo ? " hero--solo" : ""}"${isHome && display ? ' data-v="a"' : ""}${split && !solo ? ' data-show="both"' : ""}>${split ? splitImgs : heroImgTag(ctx, page, heroImg)}<div class="hero__shade"></div>${isHome ? '<span class="hero__focus" aria-hidden="true"></span>' : ""}${split && !solo ? '<span class="hero__seam"></span>' : ""}${heroInner}${isHome && !ctx.edit ? `<a class="hero__scroll" href="#start" aria-label="${esc(ctx.ui.scroll_down || "Scrolla ner")}">${ICON.chevronDown}</a>` : ""}</section>`
    : `<section class="page-head${page.template === "about" ? " page-head--center" : ""}"><div class="container">${page.template === "about" ? "" : eyebrow}<h1${pageFld("h1")}>${ctx.edit ? esc(title) : softHyphens(esc(title))}</h1>${t.lead && !ctx.edit ? `<p class="page-head__lead">${esc(t.lead)}</p>` : ""}</div></section>`;
  const ownRel = flatBlocks(t.blocks || []).filter((x) => x.type === "related");
  const ownHrefs = new Set(ownRel.flatMap((x) => (x.items || []).map((i) => i && i.href)));
  ctx._relExtra = ctx.edit || !ctx.incomingRelated ? [] : ctx.incomingRelated(page.path).filter((x) => !ownHrefs.has(x.href));
  // The first pictures of the page body (what is in view when the page opens) load at once; everything further down stays lazy
  // and is fetched top to bottom in quiet time by site.js. Without a banner, the very first picture is the most important one.
  const prioritise = (h) => { let n = 0; return h.replace(/<img ([^>]*?)loading="lazy" decoding="async"/g, (m, a) => (/card__mini/.test(a) ? (n < 3 ? `<img ${a}loading="eager" decoding="async"` : m) : ++n <= 3 ? `<img ${a}loading="eager" decoding="async"${n === 1 && !heroImg ? ' fetchpriority="high"' : ""}` : m)); };
  ctx._pfilter = ""; ctx._psearch = "";
  ctx._noMarquee = !ctx.edit && isHome && introHtml.includes("class=\"lgrid\"");
  let bodyHtml = ctx.edit ? `${splitHtml}${renderBlocks(ctx, rest)}` : prioritise(`${splitHtml}${renderBlocks(ctx, rest)}`);
  if (isArticle) { const aend = `<div class="container"><div class="aend"><a class="aend__back" href="${esc(localizeHref(ctx, "/artiklar"))}">${esc(ctx.ui.article_all || "Alla artiklar")}</a>${artActs.replace("ahead__act", "aend__act ahead__act")}</div></div>`; const ci = bodyHtml.search(/<(section|div) class="cta"/); bodyHtml = ci < 0 ? bodyHtml + aend : bodyHtml.slice(0, ci) + aend + bodyHtml.slice(ci); }
  const rpill = rentPill(ctx, page);
  // the rental mark sits under the description, on the right, just above the documents (or the technical data)
  if (rpill) { const mark = `<div class="container rentmark">${rpill}</div>`, di = bodyHtml.search(/<section class="(docbar|datasheet)"/); bodyHtml = di < 0 ? bodyHtml + mark : bodyHtml.slice(0, di) + mark + bodyHtml.slice(di); }
  const crumbRow = !isArticle && (crumbs || logo || origin || ctx._pfilter) ? `<div class="container crumbs${page.template === "about" && !heroImg ? " crumbs--center" : ""}">${crumbs}${ctx._psearch || ""}${ctx._pfilter || ""}${logo && origin ? `<div class="crumbs__brand">${logo}${origin}</div>` : `${logo}${origin}`}</div>` : "";
  const autoRel = !ownRel.length && ctx._relExtra.length ? `<div class="container">${renderRelated(ctx, { type: "related", items: [] })}</div>` : "";
  ctx._relExtra = [];
  const artMeta = !ctx.edit && page.template === "article" ? articleMeta(ctx, page, t) : "";
  const artRelated = !ctx.edit && page.template === "article" ? renderArticles(ctx, { related: true, limit: 3, title: ctx.ui.article_related || "Läs vidare" }, page) : "";
  return `${hero}${introHtml}${crumbRow}<div class="page-body page--${esc(page.template || "page")}"${isHome ? ' id="start"' : ""}>${artMeta}${bodyHtml}${artRelated}${autoRel}${productQuoteCta(ctx, page, t, title)}</div>${productStickyCta(ctx, page, t)}`;
}

export function renderDocument(ctx, page, t, opts = {}) {
  const s = ctx.site;
  const lang = ctx.lang;
  const canonical = ctx.abs(ctx.url(page.path, lang));
  const crumbs = breadcrumbItems(ctx, page.path);
  const title = seoTitle(ctx, page, t);
  const desc = pageDescription(ctx, page, t);
  const img = ogImage(ctx, page, t);
  const robots = page.unlisted ? "noindex,nofollow,noarchive,nosnippet,noimageai" : page.published === false || t.noindex ? "noindex,nofollow" : "index,follow,max-image-preview:large,max-snippet:-1";
  const alts = Object.entries(s.languages || {}).filter(([code, l]) => l.published && ctx.tr(page.path, code));
  const alternates = alts.length > 1
    ? alts.map(([code]) => `<link rel="alternate" hreflang="${esc(htmlLang(ctx, code))}" href="${esc(ctx.abs(ctx.url(page.path, code)))}">`).join("\n") +
      `\n<link rel="alternate" hreflang="x-default" href="${esc(ctx.abs(ctx.url(page.path, ctx.defaultLang)))}">`
    : "";
  const theme = s.theme || {};
  const cssVars = `:root{--primary:${theme.primary || "#f37d03"};--dark:${theme.dark || "#231f20"};--surface:${theme.surface || "#f4f2ef"};--text:${theme.text || theme.dark || "#231f20"}}`;
  const analytics = s.analytics && s.analytics.enabled && s.analytics.measurementId
    ? { provider: s.analytics.provider || "ga4", id: s.analytics.measurementId }
    : null;
  const uiForJs = {
    title: ctx.ui.cookie_title, text: ctx.ui.cookie_text, accept: ctx.ui.cookie_accept, reject: ctx.ui.cookie_reject,
    policy: ctx.ui.cookie_policy_link, play: ctx.ui.video_play, loading: ctx.ui.video_loading,
    search: ctx.ui.search, searchPlaceholder: ctx.ui.search_placeholder, searchNone: ctx.ui.search_no_results, searchClose: ctx.ui.search_close,
    searchClear: ctx.ui.search_clear, searchNav: ctx.ui.search_nav, searchOpen: ctx.ui.search_open, searchSuppliers: ctx.ui.search_suppliers, searchBrowse: ctx.ui.search_browse,
    searchDym: ctx.ui.search_dym, searchHit: ctx.ui.search_hit, searchHits: ctx.ui.search_hits, loading: ctx.ui.video_loading
  };
  const privacyPath = s.privacyPath && ctx.pages.has(s.privacyPath) && (ctx.tr(s.privacyPath, lang) || ctx.tr(s.privacyPath, "en") || ctx.tr(s.privacyPath, ctx.defaultLang)) ? legalUrl(ctx, s.privacyPath) : "";
  const cfg = JSON.stringify({ analytics, ui: uiForJs, suggest: s.langSuggest ? { ...s.langSuggest, _note: undefined } : undefined, privacy: privacyPath, searchIndex: ctx.searchIndexUrl ? ctx.searchIndexUrl : "/search-index.json" }).replace(/</g, "\\u003c");
  const ver = opts.assetVersion ? `?v=${opts.assetVersion}` : "";
  const hasQuote = flatBlocks(t.blocks || []).some((x) => x.type === "quote");
  const hasWidget = flatBlocks(t.blocks || []).some((x) => x.type === "widget");
  const has3d = !ctx.edit && flatBlocks(t.blocks || []).some((x) => x.type === "model3d");
  return `<!doctype html>
<html lang="${esc(htmlLang(ctx, lang))}" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="robots" content="${robots}">
${alternates}
<meta property="og:site_name" content="${esc(s.name)}">
<meta property="og:type" content="${page.path === "/" ? "website" : "article"}">
<meta property="og:locale" content="${esc((s.languages[lang] && s.languages[lang].locale) || lang)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${esc(theme.dark || "#231f20")}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/montserrat-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css${ver}">
<script>(function(){try{var m=/[?&]look=(\\w*)/.exec(location.search),v=m?m[1]:sessionStorage.getItem("bk-look");if(m)sessionStorage.setItem("bk-look",v);if(v!=="future"&&v!=="dark")return;var l=document.querySelector('link[href*="/css/site.css"]'),h=l.getAttribute("href");document.documentElement.setAttribute(v==="dark"?"data-theme":"data-look",v);if(v==="dark"){l.media="print";document.write('<link rel="stylesheet" media="screen" href="'+h.replace("site.css","site-dark.css")+'"><script src="'+h.replace("css/site.css","js/dark-img.js")+'"><\\/script>')}else document.write('<link rel="stylesheet" href="'+h.replace("site.css","future.css")+'"><script src="'+h.replace("css/site.css","js/future.js")+'" defer><\\/script>')}catch(e){}})()</script>
<style>${cssVars}</style>
<script>document.documentElement.className="js"</script>
<script type="application/ld+json">${jsonLd(ctx, page, t, canonical, crumbs).replace(/</g, "\\u003c")}</script>
</head>
<body>
<a class="skip-link" href="#main">${esc(ctx.ui.skip || "Hoppa till innehåll")}</a>
${renderHeader(ctx, page.path)}
${renderSubnav(ctx, page.path)}
<main id="main">
${renderMain(ctx, page, t)}
</main>
${renderFooter(ctx)}
${renderCallBar(ctx)}
<script type="application/json" id="bk-config">${cfg}</script>
<script src="/js/site.js${ver}" defer></script>${hasQuote ? `<script src="/js/quote-guard.js${ver}" defer></script>` : ""}${hasWidget ? `<script src="/js/widgets.js${ver}" defer></script>` : ""}${has3d ? `<script src="/js/viewer3d.js${ver}" defer></script>` : ""}
</body>
</html>
`;
}

export function renderNotFound(ctx) {
  const t = { title: ctx.ui.not_found_title || "Sidan hittades inte", h1: ctx.ui.not_found_title || "Sidan hittades inte", blocks: [
    { type: "text", html: esc(ctx.ui.not_found_text || "Sidan du söker finns inte eller har flyttats.") },
    { type: "button", kind: "link", text: ctx.ui.back_home || "Till startsidan", href: "/" }
  ], noindex: true };
  const page = { path: "/404", template: "page", published: false, hero: null };
  return renderDocument(ctx, page, t);
}
