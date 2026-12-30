#!/usr/bin/env node
// Cut-outs for the dark pages from the outline of a background-removal model, for pictures where cutting by colour alone gives ragged edges
// (white machines on white, thin cables, hoses over a studio floor). Results are used by src/lib/cut-worker.mjs instead of automatic cutting.
//   node tools/ai-cutouts.mjs <folder with model results, one <picture name>.png each> [picture names...]   -> assets-src/cut/<picture name>.webp
// Model: BiRefNet general (MIT licence, free for commercial use). Only its transparency is used; the colours always come from our own original.
// Pictures of the same machine in another frame (-tile, -unit) are lined up with the finished one instead of being cut again.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { gaps } from "../src/lib/cutout.mjs";
import { holesOf } from "../src/lib/cutout-rules.mjs";

const ROOT = path.resolve(import.meta.dirname, ".."), IMG = path.join(ROOT, "assets-src/img"), OUT = path.join(ROOT, "assets-src/cut"), MAX = 1280;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), step = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Studio floor seen through openings, greyed by the machine's own shadow: inside this outline (shares of the picture) colourless pixels lighter than lit are floor.
const px = (w, h, x0, y0, list) => list.map(([x, y]) => [(x - x0) / w, (y - y0) / h]);
const FLOOR = {
  "marini-drill-hor-drill": { lit: 150, area: px(634, 449, 1283, 92, [[1420, 350], [1770, 150], [1800, 165], [1810, 185], [1470, 392], [1420, 388]]) },
};
const within = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [e, f] = poly[j]; if (b > y !== f > y && x < (e - a) * (y - b) / (f - b) + a) c = !c; } return c; };

/** rgb: original over white, mask: 0..1 per pixel -> RGBA buffer. */
export function merge(rgb, mask, w, h, holes, floor, labels) {
  const n = w * h, dark = new Uint8Array(n), a = Float32Array.from(mask), out = Buffer.alloc(n * 4);
  for (let p = 0; p < n; p++) dark[p] = 255 - Math.min(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]);
  // the model works at 1024 px and rounds off: clear pixels it left half see-through, and strong parts it cut off right at the edge, are settled here
  const near = (p, r, f) => { const x = p % w, y = (p / w) | 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && f(Y * w + X)) return true; } return false; };
  // small gaps the model filled in: closed patches of pure studio white
  if (holes) {
    const d = Buffer.alloc(n * 4); for (let p = 0; p < n; p++) { d[p * 4] = rgb[p * 3]; d[p * 4 + 1] = rgb[p * 3 + 1]; d[p * 4 + 2] = rgb[p * 3 + 2]; d[p * 4 + 3] = mask[p] > .5 ? 255 : 0; }
    for (const g of gaps(d, w, h, { ...holes, few: Math.max(holes.few ?? 24, 14) })) if (g.hole) for (const p of g.px) a[p] = 0;
  }
  if (floor) for (let p = 0; p < n; p++) { const r = rgb[p * 3], g = rgb[p * 3 + 1], b = rgb[p * 3 + 2], lo = Math.min(r, g, b); if (lo >= floor.lit && Math.max(r, g, b) - lo < 26 && within(floor.area, (p % w + .5) / w, (((p / w) | 0) + .5) / h)) a[p] = 0; }
  const solid = new Uint8Array(n); for (let p = 0; p < n; p++) solid[p] = a[p] > .5 ? 1 : 0;
  // red safety mesh drawn finer than a pixel: pink = red over white, so the white part of it goes (as in cutout.mjs)
  const net = new Map(); if (holes?.mesh) {
    for (let p = 0; p < n; p++) { const r = rgb[p * 3], g = rgb[p * 3 + 1], b = rgb[p * 3 + 2]; if (r >= 226 && Math.abs(g - b) < 26 && g >= 55 && r - Math.max(g, b) > 8) net.set(p, Math.min(1, (255 - Math.min(g, b)) / 225)); }
    const more = []; for (let p = 0; p < n; p++) { const m = 255 - dark[p]; if (net.has(p) || m < 185) continue; const x = p % w, y = (p / w) | 0; let c = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (x + dx >= 0 && x + dx < w && net.has((y + dy) * w + x + dx)) c++; if (c >= 7) more.push([p, Math.min(1, dark[p] / 225)]); }
    for (const [p, al] of more) net.set(p, al);
  }
  // distance to the outside, up to 4 px
  const dist = new Uint8Array(n).fill(9); for (let p = 0; p < n; p++) if (!solid[p]) dist[p] = 0;
  for (let r = 1; r <= 4; r++) for (let p = 0; p < n; p++) { if (dist[p] !== 9) continue; const x = p % w; if ((x && dist[p - 1] === r - 1) || (x < w - 1 && dist[p + 1] === r - 1) || (p >= w && dist[p - w] === r - 1) || (p < n - w && dist[p + w] === r - 1)) dist[p] = r; }
  for (let p = 0; p < n; p++) {
    if (net.has(p)) { const al = net.get(p); if (al > .02 && near(p, 4, (q) => solid[q])) { for (let c = 0; c < 3; c++) out[p * 4 + c] = Math.round(clamp((rgb[p * 3 + c] - 255 * (1 - al)) / al, 0, 255)); out[p * 4 + 3] = Math.round(al * 255); } continue; }
    let al = a[p], R = rgb[p * 3], G = rgb[p * 3 + 1], B = rgb[p * 3 + 2];
    const rim = dist[p] && dist[p] <= 3, brink = !dist[p] && near(p, 2, (q) => solid[q]);
    if (rim || brink) { // edge: the solid colour just inside tells how much of this pixel is machine and how much is studio white
      const x = p % w, y = (p / w) | 0; let ref = 0, k = -1, far = 1e9, thin = false;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (dist[q] < Math.min(4, dist[p] + 2) || dist[q] === 0) continue; const e = dx * dx + dy * dy; if (e < far) { far = e; k = q; } }
      if (k < 0) { thin = true; ref = dark[p]; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (solid[q] && dark[q] > ref) { ref = dark[q]; k = q; } } } else ref = dark[k];
      if (k < 0) { if (al < .02) continue; }
      else {
        const sure = step(ref, 45, 110), was = clamp(dark[p] / Math.max(ref, 1)), byColour = thin && rim ? Math.max(was, holes ? al * .6 : al) : was; // wires keep their body // pale parts look like the studio: there the model decides
        al = sure * (rim ? byColour : Math.min(byColour, Math.max(al, .6))) + (1 - sure) * al;
        if (al > .02 && al < .98) { const mix = sure, c = [R, G, B]; for (let i = 0; i < 3; i++) { const un = clamp((c[i] - 255 * (1 - al)) / al, 0, 255), inn = rgb[k * 3 + i]; c[i] = mix * (.5 * un + .5 * inn) + (1 - mix) * Math.min(c[i], inn + 6); } [R, G, B] = c; }
      }
    } else if (!solid[p]) continue; else al = 1;
    if (al <= .02) continue; const i = p * 4; out[i] = Math.round(R); out[i + 1] = Math.round(G); out[i + 2] = Math.round(B); out[i + 3] = Math.round(clamp(al) * 255);
  }
  if (labels) for (let p = 0; p < n; p++) { if (dark[p] < 24 || near(p, 1, (q) => solid[q])) continue; out[p * 4] = 200; out[p * 4 + 1] = 206; out[p * 4 + 2] = 212; out[p * 4 + 3] = Math.min(255, Math.round(dark[p] * 1.25)); } // printed names beside the machines, in light ink
  return out;
}

export const master = (n) => ["webp", "png", "jpg"].map((e) => path.join(IMG, `${n}.${e}`)).find((f) => fs.existsSync(f));
export async function cutWith(name, maskFile) {
  const m = await sharp(master(name)).metadata(), w = Math.min(MAX, m.width), h = Math.round(m.height * w / m.width);
  const rgb = await sharp(master(name)).flatten({ background: "#fff" }).resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const al = await sharp(maskFile).ensureAlpha().extractChannel(3).resize(w, h, { fit: "fill", kernel: "cubic" }).raw().toBuffer();
  return { d: merge(rgb, Float32Array.from(al, (v) => v / 255), w, h, holesOf(name), FLOOR[name], name === "marini-powerpacks-2"), w, h };
}

/** The box around everything that is not studio white. */
async function box(f, least) {
  const { data: d, info: { width: w, height: h } } = await sharp(f).flatten({ background: "#fff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (255 - Math.min(d[i], d[i + 1], d[i + 2]) > least) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, W: w, H: h };
}
/** The finished cut-out of picture "from", placed like the machine in picture "to". Returns null when they do not show the same thing. */
export async function follow(from, to, cutFile) {
  for (const least of [40, 70, 14]) {
    const a = await box(master(from), least), b = await box(master(to), least), look = (n, k) => sharp(master(n)).flatten({ background: "#fff" }).extract({ left: k.x, top: k.y, width: k.w, height: k.h }).resize(160, 160, { fit: "fill" }).removeAlpha().raw().toBuffer();
    const [p, q] = await Promise.all([look(from, a), look(to, b)]); let e = 0; for (let i = 0; i < p.length; i++) e += (p[i] - q[i]) ** 2; e = Math.sqrt(e / p.length);
    if (e > 11 || Math.abs(a.w / a.h / (b.w / b.h) - 1) > .02) continue;
    const sx = b.w / a.w, sy = b.h / a.h, w = Math.round(a.W * sx), h = Math.round(a.H * sy), pad = Math.max(w, h), left = Math.round(b.x - a.x * sx), top = Math.round(b.y - a.y * sy), clear = { r: 0, g: 0, b: 0, alpha: 0 };
    const big = await sharp(await sharp(cutFile).resize(w, h, { fit: "fill" }).png().toBuffer()).extend({ top: pad, bottom: pad, left: pad, right: pad, background: clear }).png({ compressionLevel: 1 }).toBuffer();
    if (left > pad || top > pad || pad - left + b.W > w + 2 * pad || pad - top + b.H > h + 2 * pad) continue;
    return { img: sharp(big).extract({ left: pad - left, top: pad - top, width: b.W, height: b.H }), e };
  }
  return null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, "tools", "ai-cutouts.mjs")) {
  const [dir, ...only] = process.argv.slice(2), dest = process.env.OUT || OUT; fs.mkdirSync(dest, { recursive: true });
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".png"))) {
    const n = f.slice(0, -4); if ((only.length && !only.includes(n)) || !master(n)) continue;
    const { d, w, h } = await cutWith(n, path.join(dir, f)); await sharp(d, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 92, alphaQuality: 100, effort: 4 }).toFile(path.join(dest, `${n}.webp`)); let also = "";
    const stem = n.replace(/-(main|model|unit|tile)$/, ""); for (const k of ["", "-main", "-model", "-unit", "-tile"].map((x) => stem + x)) { // same machine, other frame
      if (k === n || !master(k) || fs.existsSync(path.join(dir, k + ".png"))) continue; const r = await follow(n, k, path.join(dest, `${n}.webp`)); if (!r) { also += ` (${k}: other picture)`; continue; }
      await r.img.webp({ quality: 92, alphaQuality: 100, effort: 4 }).toFile(path.join(dest, `${k}.webp`)); also += ` + ${k.slice(stem.length) || "plain"} ${r.e.toFixed(1)}`;
    }
    console.log(n, `${w}x${h}${also}`);
  }
}
