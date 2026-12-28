#!/usr/bin/env node
// Exact cut-outs of the Marini model pictures for the dark pages. Each machine is drawn twice from the same camera, on white and on black
// (tools/marini-3d-render.html -> tools/_scratch/renders/w-<model>.png and k-<model>.png). The difference is the outline, to the last mesh wire:
// nothing is guessed from colours, so pale valves and gauges stay and every gap is open. Framed exactly like tools/marini-3d-pictures.mjs does it.
//   node tools/marini-3d-cutouts.mjs   -> assets-src/cut/<picture name>.webp (used by src/lib/cut-worker.mjs instead of cutting)
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
const ROOT = path.resolve(import.meta.dirname, ".."), R = path.join(ROOT, "tools/_scratch/renders"), OUT = path.join(ROOT, "assets-src/cut"), IMG = path.join(ROOT, "assets-src/img");
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 }; fs.mkdirSync(OUT, { recursive: true });
const names = fs.readdirSync(IMG).map((f) => /^(marini-(mrc?)-(mr-.+))-iso\.webp$/.exec(f)).filter(Boolean);
const model = (s) => ({ "mr-c-20p": "mr-c-20-p", "mr-c-35a": "mr-c-35", "mr-c-85a": "mr-c-85", "mr-c-95p": "mr-c-95" })[s] || s;
const raw = (f) => sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
for (const [, base, , slug] of names) {
  const m = model(slug), { data: k, info: { width: w, height: h } } = await raw(path.join(R, `k-${m}.png`)), { data: l } = await raw(path.join(R, `w-${m}.png`));
  const d = Buffer.alloc(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    const a = 1 - Math.max(0, l[p * 3] + l[p * 3 + 1] + l[p * 3 + 2] - k[p * 3] - k[p * 3 + 1] - k[p * 3 + 2]) / 765; if (a < .004) continue;
    for (let c = 0; c < 3; c++) d[p * 4 + c] = Math.min(255, Math.round(k[p * 3 + c] / a)); d[p * 4 + 3] = Math.round(a * 255);
  }
  // the same crop as the light picture got
  const t = await sharp(path.join(R, `f-${m}.png`)).flatten({ background: "#fff" }).trim({ threshold: 4 }).toBuffer({ resolveWithObject: true });
  const cut = await sharp(d, { raw: { width: w, height: h, channels: 4 } }).extract({ left: -t.info.trimOffsetLeft, top: -t.info.trimOffsetTop, width: t.info.width, height: t.info.height }).png({ compressionLevel: 1 }).toBuffer();
  const iso = await sharp(path.join(IMG, `${base}-iso.webp`)).metadata(), pad = Math.round(Math.max(t.info.width, t.info.height) * 0.04);
  const wide = Math.min(1280, iso.width), high = Math.round(iso.height * wide / iso.width);
  const save = (img, n) => img.webp({ quality: 88, alphaQuality: 95 }).toFile(path.join(OUT, n + ".webp"));
  await save(sharp(await sharp(cut).extend({ top: pad, bottom: pad, left: pad, right: pad, background: CLEAR }).png({ compressionLevel: 1 }).toBuffer()).resize(wide, high, { fit: "fill", kernel: "lanczos3" }), `${base}-iso`);
  const fit = await sharp(cut).resize({ width: 880, height: 820, fit: "inside", kernel: "lanczos3" }).png().toBuffer();
  await save(sharp({ create: { width: 1000, height: 1000, channels: 4, background: CLEAR } }).composite([{ input: fit, gravity: "centre" }]), `${base}-tile`);
  console.log(base, wide + "x" + high);
}
