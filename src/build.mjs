#!/usr/bin/env node
// Static site build: content/*.json  ->  dist/  (GitHub Pages ready)
//
//   node src/build.mjs [--out dist] [--all-langs]
//
// --all-langs also renders languages marked unpublished (for review/preview).
import { darkCss } from "./lib/dark-css.mjs";
import { darkImages, darkImgJs } from "./lib/dark-images.mjs";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { renderDocument, renderNotFound, esc, flatBlocks } from "./lib/render.mjs";
import { applyBasePath } from "./lib/apply-base.mjs";
import { isHidden, visibleAncestor } from "./lib/visibility.mjs";
import { videoIds, ensureThumbs } from "./lib/yt-thumbs.mjs";
import { mapShapes, project as mapProject } from "./data/europe-map.mjs";
import { searchEntry } from "./lib/search-index.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes("--" + n);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const DIST = path.resolve(ROOT, opt("out", "dist"));
const ALL_LANGS = flag("all-langs") || process.env.BK_ALL_LANGS === "1";
const t0 = Date.now();

const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const exists = (p) => fs.existsSync(p);
function copyDir(src, dst) {
  if (!exists(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

// ---------- load content ----------
const site = readJson(path.join(ROOT, "content/site.json"));
const defaultLang = site.defaultLang || "sv";
const uiAll = {};
for (const f of fs.readdirSync(path.join(ROOT, "content/ui"))) if (f.endsWith(".json")) uiAll[f.replace(/\.json$/, "")] = readJson(path.join(ROOT, "content/ui", f));
const uiFor = (lang) => ({ ...(uiAll[defaultLang] || {}), ...(uiAll[lang] || {}) });
const redirects = exists(path.join(ROOT, "content/redirects.json")) ? readJson(path.join(ROOT, "content/redirects.json")) : {};

const pages = new Map();
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".json")) { const pg = readJson(p); pg._file = path.relative(ROOT, p); pages.set(pg.path, pg); }
  }
})(path.join(ROOT, "content/pages"));

// "You might also be interested in" items marked mutual: the page they point to shows a link back
const incomingRelated = new Map();
for (const pg of pages.values()) for (const t of Object.values(pg.i18n || {})) for (const b of flatBlocks(t.blocks || [])) {
  if (b.type !== "related") continue;
  for (const it of b.items || []) {
    if (!it || !it.mutual || !it.href || /^https?:/.test(it.href)) continue;
    const key = it.href.split(/[?#]/)[0];
    const arr = incomingRelated.get(key) || [];
    if (!arr.some((x) => x.href === pg.path)) arr.push({ href: pg.path });
    incomingRelated.set(key, arr);
  }
}

const languages = Object.entries(site.languages || { [defaultLang]: { published: true } })
  .filter(([, l]) => l.published || ALL_LANGS).map(([c]) => c);
// A language is "live" in site-wide features (switcher/hreflang) when published or --all-langs
const siteForBuild = ALL_LANGS ? { ...site, languages: Object.fromEntries(Object.entries(site.languages).map(([c, l]) => [c, { ...l, published: true }])) } : site;

const parentOf = (p) => (p === "/" ? null : p.split("/").slice(0, -1).join("/") || "/");
const kids = new Map();
for (const p of pages.keys()) {
  const par = parentOf(p);
  if (par === null) continue;
  if (!kids.has(par)) kids.set(par, []);
  kids.get(par).push(p);
}
const titleSort = (a, b) => {
  const pa = pages.get(a), pb = pages.get(b);
  return (pa.order ?? 999) - (pb.order ?? 999) || a.localeCompare(b, "sv");
};
for (const arr of kids.values()) arr.sort(titleSort);

// ---------- images ----------
const IMG_SRC = path.join(ROOT, "assets-src/img");
const IMG_OUT = path.join(DIST, "assets/img");
const CACHE = path.join(ROOT, ".cache/img");
const WIDTHS = [480, 800, 1280, 1920];
const imageInfo = new Map(); // "/assets/img/name.ext" -> {name, ext, w, h, widths, menu}
// Products-menu pictures are baked ahead of time: the photo is fitted into a square and already multiplied onto the
// panel colour, so the browser has nothing to blend and nothing to flash white (see megaPanel in render.mjs).
// Card and module pictures are baked as well: the photo is fitted into the tile, multiplied onto the soft wash and saved as
// one finished picture, so the page needs no blending at all (blending + hover animation shimmered on some screens).
const TILE = { w: 640, h43: 480, hsq: 640, top: "#ffffff", bottom: "#f7f5f2" };
const tileWanted = new Map(); // "/assets/img/x.webp" -> { t43, tsq }
{
  const want = (src, k) => { if (!tileWanted.has(src)) tileWanted.set(src, {}); tileWanted.get(src)[k] = true; };
  for (const pg of pages.values()) for (const t of Object.values(pg.i18n || {})) for (const b of flatBlocks(t.blocks || [])) {
    if (b.type === "cards") for (const it of b.items || []) if (it && it.image) { want(it.image, "t43"); want(it.image, "tsq"); }
    if (b.type === "modules" && b.layout !== "tiles") for (const it of b.items || []) if (it && it.image) want(it.image, "tsq");
    if (b.type === "rental") for (const it of b.items || []) if (it && it.image && !it.cover) want(it.image, "tsq");
  }
}
const MENU_THUMB = { inner: 88, pad: 4, mul: [244 / 255, 242 / 255, 239 / 255], bg: "#f4f2ef" };

let darkMap = new Map(); // dark-page versions: name -> { kind, max }
async function processImages() {
  if (!exists(IMG_SRC)) return;
  let sharp = null;
  try { sharp = (await import("sharp")).default; } catch { console.warn("! sharp not installed: images are copied without variants"); }
  fs.mkdirSync(IMG_OUT, { recursive: true });
  fs.mkdirSync(CACHE, { recursive: true });
  const indexFile = path.join(ROOT, ".cache/img-index.json");
  const idx = exists(indexFile) ? readJson(indexFile) : {};
  const files = fs.readdirSync(IMG_SRC).filter((f) => !f.startsWith("."));
  let made = 0;
  const queue = [...files];
  async function worker() {
    while (queue.length) {
      const f = queue.shift();
      const src = path.join(IMG_SRC, f);
      const st = fs.statSync(src);
      const ext = path.extname(f).slice(1).toLowerCase();
      const name = f.slice(0, -ext.length - 1);
      const key = `${st.size}-${Math.round(st.mtimeMs)}`;
      let rec = idx[f];
      if (!rec || rec.key !== key) {
        rec = { key, w: 0, h: 0, widths: [] };
        if (sharp) {
          const meta = await sharp(src).metadata();
          rec.w = meta.width || 0; rec.h = meta.height || 0;
          if (ext === "webp" || ext === "jpg" || ext === "jpeg" || ext === "png") {
            const ws = rec.w <= WIDTHS[0] ? [rec.w] : [...WIDTHS.filter((w) => w < rec.w), ...(rec.w <= WIDTHS[WIDTHS.length - 1] ? [rec.w] : [])];
            rec.widths = ws;
            for (const w of ws) {
              const out = path.join(CACHE, `${name}-${w}.webp`);
              await sharp(src).resize({ width: w, withoutEnlargement: true }).webp({ quality: w >= 1280 ? 74 : 78, effort: 4 }).toFile(out);
              made++;
            }
          }
        }
        idx[f] = rec;
      }
      if (sharp && ["webp", "jpg", "jpeg", "png"].includes(ext)) {
        const mfile = path.join(CACHE, `${name}-menu.webp`);
        if (!rec.menu || !exists(mfile)) {
          try {
            await sharp(src).flatten({ background: "#ffffff" })
              .resize(MENU_THUMB.inner, MENU_THUMB.inner, { fit: "contain", background: "#ffffff" })
              .linear(MENU_THUMB.mul, [0, 0, 0])
              .extend({ top: MENU_THUMB.pad, bottom: MENU_THUMB.pad, left: MENU_THUMB.pad, right: MENU_THUMB.pad, background: MENU_THUMB.bg })
              .webp({ quality: 82 }).toFile(mfile);
            rec.menu = 1; idx[f] = rec; made++;
          } catch { rec.menu = 0; }
        }
      }
      const wantTile = tileWanted.get(`/assets/img/${f}`);
      if (sharp && wantTile && ["webp", "jpg", "jpeg", "png"].includes(ext)) {
        for (const [flag, suffix, h, padX, padY] of [["t43", "tile43", TILE.h43, 46, 38], ["tsq", "tilesq", TILE.hsq, 30, 30]]) {
          const file = path.join(CACHE, `${name}-${suffix}.webp`);
          if (!wantTile[flag] || (rec[flag] && exists(file))) continue;
          try {
            const grad = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${TILE.w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TILE.top}"/><stop offset="1" stop-color="${TILE.bottom}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
            const fitted = await sharp(src).flatten({ background: "#ffffff" })
              .resize(TILE.w - 2 * padX, h - 2 * padY, { fit: "contain", background: "#ffffff" })
              .extend({ top: padY, bottom: padY, left: padX, right: padX, background: "#ffffff" }).toBuffer();
            // centre on the full tile canvas
            const canvas = await sharp({ create: { width: TILE.w, height: h, channels: 3, background: "#ffffff" } })
              .composite([{ input: fitted, gravity: "centre" }]).png().toBuffer();
            await sharp(canvas).composite([{ input: grad, blend: "multiply" }]).webp({ quality: 84 }).toFile(file);
            rec[flag] = 1; idx[f] = rec; made++;
          } catch { rec[flag] = 0; }
        }
      }
      imageInfo.set(`/assets/img/${f}`, { name, ext, w: rec.w, h: rec.h, widths: rec.widths, menu: !!rec.menu, tile43: !!rec.t43, tilesq: !!rec.tsq });
      // masters + variants to dist
      fs.copyFileSync(src, path.join(IMG_OUT, f));
      for (const w of rec.widths) {
        const c = path.join(CACHE, `${name}-${w}.webp`);
        if (exists(c)) fs.copyFileSync(c, path.join(IMG_OUT, `${name}-${w}.webp`));
      }
      for (const suffix of ["tile43", "tilesq"]) {
        const tc = path.join(CACHE, `${name}-${suffix}.webp`);
        if (rec[suffix === "tile43" ? "t43" : "tsq"] && exists(tc)) fs.copyFileSync(tc, path.join(IMG_OUT, `${name}-${suffix}.webp`));
      }
      const mc = path.join(CACHE, `${name}-menu.webp`);
      if (rec.menu && exists(mc)) fs.copyFileSync(mc, path.join(IMG_OUT, `${name}-menu.webp`));
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  fs.writeFileSync(indexFile, JSON.stringify(idx));
  if (sharp) darkMap = await darkImages(files.filter((f) => /\.(webp|jpe?g|png)$/i.test(f)).map((f) => {
    const t = tileWanted.get(`/assets/img/${f}`) || {}; return { name: f.replace(/\.\w+$/, ""), src: path.join(IMG_SRC, f), key: idx[f].key.split("-")[0], widths: idx[f].widths, tiles: t };
  }), path.join(ROOT, ".cache"), path.join(IMG_OUT, "dark"));
  return made;
}

// ---------- docs ----------
const fileSizes = new Map();
const docInfoMap = new Map(); // "/assets/docs/x.pdf" -> {pages, lang, thumb, thumbW, thumbH}
// Which language a brochure is written in: stop-word count over the first pages; a PDF without a usable text layer falls back to the file name
const STOP = {
  sv: "och att det är för med som på en ett av har inte till från den de om kan vid eller också när sig vi ska så mer",
  en: "the and of to is for with that this are as be on by or can from it an at which your you will all more",
  de: "und der die das nicht für mit ist von zu den sich auf dem ein eine auch als bei werden kann oder sie",
  fi: "ja on että ei se oli kun mutta myös tai kuin voi ovat sekä jos tämä joka mukaan vain",
  es: "el la de que los las para con por una un es se del en su al más como también puede",
  no: "og som er til på det en av for med ikke har fra kan eller også ved den de om vi skal",
  it: "il di che per con una un del della le sono non è anche come più può dei gli nel",
  fr: "le la les des du un une pour avec est sont pas que qui dans sur plus ou par aux ce",
  da: "og at det er for med som på en af har ikke til fra den de om kan eller også ved vi skal"
};
const STOPSETS = Object.fromEntries(Object.entries(STOP).map(([k, v]) => [k, new Set(v.split(" "))]));
function detectLang(text, file) {
  const words = String(text || "").toLowerCase().match(/[a-zåäöüéèàñøæß]+/g) || [];
  const score = Object.fromEntries(Object.keys(STOPSETS).map((k) => [k, 0]));
  for (const w of words) for (const k of Object.keys(STOPSETS)) if (STOPSETS[k].has(w)) score[k]++;
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  // Swedish and Norwegian/Danish share many words: only call it Swedish with a clear lead
  if (best && best[1] >= 25 && best[1] > (second ? second[1] : 0) * 1.4) return best[0];
  const n = String(file || "").toLowerCase();
  if (/(^|[-_ .])(eng|en)([-_ .]|$)|english/.test(n)) return "en";
  if (/(^|[-_ .])(sv|se)([-_ .]|$)|svenska/.test(n)) return "sv";
  return best && best[1] >= 12 && best[1] > (second ? second[1] : 0) * 1.4 ? best[0] : null;
}
async function processDocs() {
  const src = path.join(ROOT, "assets-src/docs");
  if (!exists(src)) return 0;
  const dst = path.join(DIST, "assets/docs");
  const thumbDst = path.join(DIST, "assets/doc-thumbs");
  const cacheDir = path.join(ROOT, ".cache/docs");
  fs.mkdirSync(dst, { recursive: true });
  fs.mkdirSync(thumbDst, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  let mupdf = null, sharp = null;
  try { mupdf = await import("mupdf"); sharp = (await import("sharp")).default; } catch { console.warn("! mupdf/sharp missing: no PDF thumbnails"); }
  const idxFile = path.join(ROOT, ".cache/docs-index.json");
  const idx = exists(idxFile) ? readJson(idxFile) : {};
  const langOverride = exists(path.join(ROOT, "content/doc-langs.json")) ? readJson(path.join(ROOT, "content/doc-langs.json")) : {};
  let made = 0;
  for (const f of fs.readdirSync(src)) {
    const p = path.join(src, f);
    const st = fs.statSync(p);
    fs.copyFileSync(p, path.join(dst, f));
    const href = `/assets/docs/${f}`;
    fileSizes.set(href, st.size);
    if (!mupdf || !/.pdf$/i.test(f)) continue;
    const key = `${st.size}-${Math.round(st.mtimeMs)}-l2`;
    const name = f.replace(/.pdf$/i, "");
    const thumbFile = path.join(cacheDir, name + ".webp");
    let rec = idx[f];
    if (!rec || rec.key !== key || !exists(thumbFile)) {
      try {
        const doc = mupdf.Document.openDocument(fs.readFileSync(p), "application/pdf");
        const pages = doc.countPages();
        const page = doc.loadPage(0);
        const b = page.getBounds();
        const w = 360, scale = w / (b[2] - b[0]);
        const pix = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
        const png = Buffer.from(pix.asPNG());
        const out = await sharp(png).webp({ quality: 72 }).toFile(thumbFile);
        let text = "";
        try { for (let i = 0; i < Math.min(pages, 3); i++) text += " " + doc.loadPage(i).toStructuredText().asText(); } catch { /* a page without text */ }
        rec = { key, pages, w: out.width, h: out.height, lang: detectLang(text, f) };
        made++;
      } catch (e) { rec = { key, pages: 0, w: 0, h: 0, error: String(e.message || e) }; }
      idx[f] = rec;
    }
    if (rec.w) {
      fs.copyFileSync(thumbFile, path.join(thumbDst, name + ".webp"));
      docInfoMap.set(href, { pages: rec.pages, lang: langOverride[f] || rec.lang || null, thumb: `/assets/doc-thumbs/${name}.webp`, thumbW: rec.w, thumbH: rec.h });
    } else if (rec.pages) docInfoMap.set(href, { pages: rec.pages, lang: langOverride[f] || rec.lang || null });
  }
  fs.writeFileSync(idxFile, JSON.stringify(idx));
  return made;
}

// ---------- url helpers ----------
const urlStyle = site.urlStyle || "file";
const origin = site.origin.replace(/\/+$/, "");
function urlFor(p, lang) {
  const prefix = lang === defaultLang ? "" : "/" + lang;
  if (p === "/") return prefix ? prefix + "/" : "/";
  const u = prefix + p.split("/").map((s) => (s ? encodeURIComponent(s) : s)).join("/");
  return urlStyle === "directory" ? u + "/" : u;
}
function fileFor(p, lang) {
  const prefix = lang === defaultLang ? [] : [lang];
  const segs = p === "/" ? [] : p.split("/").filter(Boolean);
  if (!segs.length) return path.join(...prefix, "index.html");
  if (urlStyle === "directory") return path.join(...prefix, ...segs, "index.html");
  return path.join(...prefix, ...segs.slice(0, -1), segs[segs.length - 1] + ".html");
}
const trOf = (p, lang) => {
  const pg = pages.get(p);
  if (!pg || pg.published === false) return null;
  if (isHidden(pages, p, lang, defaultLang)) return null; // hidden for this language (hideIn)
  const t = pg.i18n && pg.i18n[lang];
  if (!t || t.published === false) return null;
  if (lang !== defaultLang && !ALL_LANGS && !(site.languages[lang] && site.languages[lang].published)) return null;
  return t;
};

// poster pictures of the YouTube videos (tools/fetch-yt-thumbs.mjs): shown until the visitor presses play
const YT_SRC = path.join(ROOT, "assets-src/yt");
{
  // a video added to a page gets its picture here (needs the network once; a failure only leaves that video without a picture)
  const ids = new Set();
  for (const pg of pages.values()) videoIds(pg.i18n, ids);
  try {
    const r = await ensureThumbs(ids, YT_SRC, { timeoutMs: 6000 });
    if (r.got) console.log(`video thumbnails: ${r.got} fetched`);
    if (r.missing.length) console.warn(`! no poster picture for video ${r.missing.join(", ")}`);
  } catch (e) { console.warn("! video thumbnails skipped: " + e.message); }
}
const ytThumbs = new Set(exists(YT_SRC) ? fs.readdirSync(YT_SRC).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)) : []);

function makeCtx(lang) {
  return {
    site: siteForBuild, lang, defaultLang, ui: uiFor(lang),
    pages,
    url: (p, l = lang) => urlFor(p, l),
    abs: (u) => origin + u,
    tr: trOf,
    hidden: (p, l = lang) => isHidden(pages, p, l, defaultLang),
    visibleAncestor: (p, l = lang) => visibleAncestor(pages, p, l, defaultLang),
    children: (p) => kids.get(p) || [],
    image: (src) => imageInfo.get(src) || null,
    fileSize: (href) => fileSizes.get(href) || null,
    docInfo: (href) => docInfoMap.get(href) || null,
    incomingRelated: (p) => incomingRelated.get(p) || [],
    mapGeo: { shapes: mapShapes(), project: mapProject },
    tags: exists(path.join(ROOT, "content/tags.json")) ? readJson(path.join(ROOT, "content/tags.json")) : {},
    ytThumb: (id) => (ytThumbs.has(id) ? `/assets/yt/${id}.webp` : null),
    searchIndexUrl: lang === defaultLang ? "/search-index.json" : `/${lang}/search-index.json`
  };
}

// ---------- main ----------
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
if (ytThumbs.size) { fs.mkdirSync(path.join(DIST, "assets/yt"), { recursive: true }); for (const id of ytThumbs) fs.copyFileSync(path.join(YT_SRC, id + ".webp"), path.join(DIST, "assets/yt", id + ".webp")); }

copyDir(path.join(ROOT, "static"), DIST);
const made = await processImages();
const docsMade = await processDocs();

// css/js (+ cache-busting version)
const cssSrc = path.join(ROOT, "src/css/site.css"), jsSrc = path.join(ROOT, "src/js/site.js");
fs.mkdirSync(path.join(DIST, "css"), { recursive: true });
fs.mkdirSync(path.join(DIST, "js"), { recursive: true });
fs.copyFileSync(cssSrc, path.join(DIST, "css/site.css"));
// dark theme of the new version (?look=dark): site.css with its colours turned, plus the exceptions in dark.css
const darkSrc = path.join(ROOT, "src/css/dark.css"), darkOut = darkCss(fs.readFileSync(cssSrc, "utf8"), fs.readFileSync(darkSrc, "utf8"));
fs.writeFileSync(path.join(DIST, "css/site-dark.css"), darkOut);
const darkJs = darkImgJs(darkMap, fs.readFileSync(path.join(ROOT, "src/js/dark-img.js"), "utf8"));
fs.writeFileSync(path.join(DIST, "js/dark-img.js"), darkJs);
// the experimental "Futuristisk" look (only loaded with ?look=future or from the preview pill)
const futCss = path.join(ROOT, "src/css/future.css"), futJs = path.join(ROOT, "src/js/future.js");
fs.copyFileSync(futCss, path.join(DIST, "css/future.css"));
fs.copyFileSync(futJs, path.join(DIST, "js/future.js"));
fs.copyFileSync(jsSrc, path.join(DIST, "js/site.js"));
const guardSrc = path.join(ROOT, "src/js/quote-guard.js");
fs.copyFileSync(guardSrc, path.join(DIST, "js/quote-guard.js"));
const widgetsSrc = path.join(ROOT, "src/js/widgets.js");
fs.copyFileSync(widgetsSrc, path.join(DIST, "js/widgets.js"));
const viewer3dSrc = path.join(ROOT, "src/js/viewer3d.js");
fs.copyFileSync(viewer3dSrc, path.join(DIST, "js/viewer3d.js"));
// 3D models (tools/glb-compact.mjs) are copied as they are
if (fs.existsSync(path.join(ROOT, "assets-src/3d"))) copyDir(path.join(ROOT, "assets-src/3d"), path.join(DIST, "assets/3d"));
const assetVersion = crypto.createHash("md5").update(fs.readFileSync(cssSrc)).update(fs.readFileSync(jsSrc)).update(fs.readFileSync(guardSrc)).update(fs.readFileSync(widgetsSrc)).update(fs.readFileSync(viewer3dSrc)).update(darkOut).update(darkJs).update(fs.readFileSync(futCss)).update(fs.readFileSync(futJs)).digest("hex").slice(0, 8);

let rendered = 0;
const sitemapEntries = [];
const unlistedUrls = [];
const searchIndexes = {};
const hl = (code) => (siteForBuild.languages[code] && siteForBuild.languages[code].htmlLang) || code;
const writePage = (rel, html) => {
  const out = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
};

for (const lang of languages) {
  const ctx = makeCtx(lang);
  for (const [p, page] of pages) {
    const t = trOf(p, lang);
    if (!t) continue;
    writePage(fileFor(p, lang), renderDocument(ctx, page, t, { assetVersion }));
    rendered++;
    if (page.unlisted) { unlistedUrls.push(urlFor(p, lang)); continue; } // reachable by link only: no sitemap, no search
    sitemapEntries.push({ p, lang, updated: page.updated || null });
    (searchIndexes[lang] = searchIndexes[lang] || []).push(searchEntry(ctx, page, t, urlFor(p, lang), (pp) => { const x = trOf(pp, lang); return x && (x.h1 || x.title); }));
  }
}

// 404
writePage("404.html", renderNotFound(makeCtx(defaultLang)));

// redirect stubs (GitHub Pages cannot send 301s; meta refresh + canonical is the static equivalent)
for (const [from, to] of Object.entries(redirects)) {
  const target = origin + urlFor(to, defaultLang);
  const html = `<!doctype html><html lang="${esc(defaultLang)}"><head><meta charset="utf-8"><title>${esc(site.name)}</title><meta name="robots" content="noindex"><link rel="canonical" href="${esc(target)}"><meta http-equiv="refresh" content="0; url=${esc(urlFor(to, defaultLang))}"></head><body><p><a href="${esc(urlFor(to, defaultLang))}">${esc(site.name)}</a></p><script>location.replace(${JSON.stringify(urlFor(to, defaultLang))})</script></body></html>`;
  writePage(fileFor(from, defaultLang), html);
}

// sitemap with hreflang alternates
const byPath = new Map();
for (const e of sitemapEntries) { if (!byPath.has(e.p)) byPath.set(e.p, []); byPath.get(e.p).push(e); }
const sm = [];
for (const [p, es] of byPath) {
  for (const e of es) {
    const alts = es.length > 1
      ? es.map((a) => `    <xhtml:link rel="alternate" hreflang="${hl(a.lang)}" href="${esc(origin + urlFor(p, a.lang))}"/>`).join("\n") +
        `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(origin + urlFor(p, defaultLang))}"/>`
      : "";
    sm.push(`  <url>\n    <loc>${esc(origin + urlFor(p, e.lang))}</loc>${e.updated ? `\n    <lastmod>${e.updated}</lastmod>` : ""}${alts ? "\n" + alts : ""}\n  </url>`);
  }
}
writePage("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${sm.join("\n")}\n</urlset>\n`);
// robots.txt: everything is open except the unlisted pages (the quote form). Those are closed to every crawler and, by name,
// to the AI crawlers and AI agents that act for a user (a specific group replaces the "*" group for those, so they repeat the rules).
// robots.txt is a request that well-behaved crawlers honour, not a lock; the quote form has its own human check as well.
const AI_AGENTS = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai", "PerplexityBot", "Perplexity-User", "Google-Extended", "Google-CloudVertexBot", "GoogleOther", "Applebot-Extended", "Amazonbot", "Bytespider", "CCBot", "FacebookBot", "meta-externalagent", "meta-externalfetcher", "cohere-ai", "DuckAssistBot", "MistralAI-User", "Diffbot", "ImagesiftBot", "Omgilibot", "PetalBot", "YouBot", "Timpibot", "ICC-Crawler", "AI2Bot"];
const closed = [...new Set(unlistedUrls)].sort().map((u) => "Disallow: " + u.replace(/\/index\.html$/, "/").replace(/\.html$/, "")).join("\n");
writePage("robots.txt", closed
  ? `User-agent: *\nAllow: /\n${closed}\n\n${AI_AGENTS.map((a) => "User-agent: " + a).join("\n")}\n${closed}\n\nSitemap: ${origin}/sitemap.xml\n`
  : `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
for (const [lang, idx] of Object.entries(searchIndexes)) writePage(lang === defaultLang ? "search-index.json" : path.join(lang, "search-index.json"), JSON.stringify(idx));
writePage(".nojekyll", "");
try {
  const host = new URL(origin).hostname;
  if (!host.endsWith("github.io")) writePage("CNAME", host + "\n");
} catch { /* ignore */ }
writePage("site.webmanifest", JSON.stringify({
  name: site.legalName || site.name, short_name: site.name, start_url: "/", display: "browser",
  theme_color: (site.theme && site.theme.dark) || "#231f20", background_color: "#ffffff",
  icons: [{ src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
}));

// hidden CMS (not linked from the site, not in the sitemap, noindex)
const adminPath = (site.adminPath || "/cms/").replace(/^\/+|\/+$/g, "");
if (adminPath && exists(path.join(ROOT, "admin"))) {
  const adminOut = path.join(DIST, adminPath);
  copyDir(path.join(ROOT, "admin"), adminOut);
  fs.copyFileSync(path.join(ROOT, "src/lib/render.mjs"), path.join(adminOut, "render.mjs"));
  fs.copyFileSync(path.join(ROOT, "src/lib/translatable.mjs"), path.join(adminOut, "translatable.mjs"));
  fs.copyFileSync(path.join(ROOT, "src/lib/perfchart.mjs"), path.join(adminOut, "perfchart.mjs"));
  fs.copyFileSync(path.join(ROOT, "src/lib/basepath.mjs"), path.join(adminOut, "basepath.mjs"));
  fs.copyFileSync(path.join(ROOT, "src/lib/visibility.mjs"), path.join(adminOut, "visibility.mjs"));
  fs.copyFileSync(cssSrc, path.join(adminOut, "site.css"));
  // what the visual editor needs to draw images / documents exactly like the built site
  fs.writeFileSync(path.join(adminOut, "manifest.json"), JSON.stringify({
    images: Object.fromEntries(imageInfo),
    docs: Object.fromEntries([...fileSizes].filter(([h]) => /\.pdf$/i.test(h)).map(([h, size]) => [h, { size, ...(docInfoMap.get(h) || {}) }]))
  }));
}

// ---------- sub-path deployment (GitHub project pages) ----------
// SITE_BASE=/repo prefixes every root-absolute URL so the site works at https://user.github.io/repo/.
// (CI does this as a separate step after the checks: tools/apply-base.mjs.) Such a build is a preview: noindex.
const SITE_BASE = process.env.SITE_BASE || "";
if (SITE_BASE) console.log(`base path ${SITE_BASE}: rewrote ${applyBasePath(DIST, SITE_BASE)} files (preview build, noindex)`);

const mb = (n) => (n / 1e6).toFixed(1);
let total = 0;
(function size(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? size(p) : (total += fs.statSync(p).size); } })(DIST);
console.log(`built ${rendered} pages (${languages.join(", ")}) | ${imageInfo.size} images${made ? ` (${made} variants made)` : " (cached)"} | ${fileSizes.size} docs (${docInfoMap.size} thumbs${docsMade ? `, ${docsMade} new` : ""}) | dist ${mb(total)} MB | ${((Date.now() - t0) / 1000).toFixed(1)}s`);
