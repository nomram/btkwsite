// Worker for the build: makes the dark-page versions of one picture (see dark-images.mjs).
import { parentPort } from "node:worker_threads";
import fs from "node:fs"; import path from "node:path";
import sharp from "sharp";
import { rim, cut, gaps, ink, lighten, brim, isInk } from "./cutout.mjs";
import { LOGO, BRIM, AS_IS, INK, NOT_INK, RULES, holesOf } from "./cutout-rules.mjs";
sharp.concurrency(1);
const EMBLEM = /^haeny-(1|plate|150-years)$/;
const CLEAR = { r: 255, g: 255, b: 255, alpha: 0 }, MAX = 1280;

// The Häny 150 emblem is stacked from three pictures of one size (renderLogo150): the lettering turns light, the sign keeps its black and gets a brim.
async function emblem(src, name) {
  const part = async (n) => {
    const f = path.join(path.dirname(src), n + ".webp"), m = await sharp(f).metadata(), p = 4;
    const { data, info } = await sharp(await sharp(f).ensureAlpha().resize(m.width - 2 * p, m.height - 2 * p, { fit: "fill" }).extend({ top: p, bottom: p, left: p, right: p, background: CLEAR }).png().toBuffer()).raw().toBuffer({ resolveWithObject: true });
    if (n === "haeny-plate") brim(data, info.width, info.height, 2.2); else lighten(data);
    return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  };
  return sharp(name === "haeny-1" ? await sharp(await part("haeny-150-years")).composite([{ input: await part("haeny-plate") }]).png().toBuffer() : await part(name));
}

async function kindOf(src, name) {
  if (EMBLEM.test(name) || LOGO.test(name)) return "logo";
  const { data, info } = await sharp(src).ensureAlpha().resize(200, 200, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  const r = rim(data, info.width, info.height); if (r.white + r.clear < .8) { let l = 0; for (let i = 0; i < data.length; i += 4) l += Math.min(data[i], data[i + 1], data[i + 2]) * data[i + 3] / 255; return l / (data.length / 4) > 178 ? "paper" : "photo"; } // paper: light illustrations, dimmed by dark.css
  if (INK.test(name)) return "ink";
  if (r.clear > .5) return "clear";
  if (!NOT_INK.test(name) && isInk(data, 4)) return "ink";
  return "cut";
}

async function make({ src, name, out, widths, tiles }) {
  const exact = path.join(path.dirname(src), "../cut", name + ".webp"), ready = fs.existsSync(exact); // cut out from the 3D model (tools/marini-3d-cutouts.mjs)
  if (ready) src = exact;
  let kind = ready ? "cut" : await kindOf(src, name); const holes = holesOf(name), meta = await sharp(src).metadata(); let img = sharp(src).ensureAlpha();
  if (ready) img = sharp(await img.png({ compressionLevel: 1 }).toBuffer());
  else if (EMBLEM.test(name)) img = await emblem(src, name);
  else if (kind === "clear") { // already cut out: only the gaps the maker left white
    const k = holes ? Math.min(1, MAX / meta.width) : 0; if (k) {
      const { data, info: { width: w, height: h } } = await img.resize(Math.round(meta.width * k), Math.round(meta.height * k), { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
      if (gaps(data, w, h, holes).some((g) => g.hole)) { cut(data, w, h, { walk: false, holes }); kind = "cut"; img = sharp(await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer()); }
      else img = sharp(src).ensureAlpha();
    }
  } else if (kind === "logo" || kind === "cut" || kind === "ink") {
    let w0 = meta.width, h0 = meta.height; const sign = kind === "logo" && BRIM.test(name);
    // logos are never shown bigger than this, and tracing grows with the square of the size
    const k = kind === "logo" ? Math.min(1, 960 / w0, 420 / h0) : Math.min(1, MAX / w0);
    if (k < 1) { w0 = Math.round(w0 * k); h0 = Math.round(h0 * k); img = sharp(await img.resize(w0, h0, { fit: "fill" }).png().toBuffer()).ensureAlpha(); }
    if (sign) { // room for the brim inside the same frame
      const p = Math.round(h0 * .05); img = sharp(await img.resize(w0 - 2 * p, h0 - 2 * p, { fit: "contain", background: CLEAR }).extend({ top: p, bottom: p, left: p, right: p, background: CLEAR }).png().toBuffer()).ensureAlpha();
    }
    const { data, info: { width: w, height: h } } = await img.raw().toBuffer({ resolveWithObject: true });
    if (kind === "ink") ink(data);
    else if (kind === "cut") cut(data, w, h, { ...(RULES[name] || {}), holes });
    else if (AS_IS.test(name)) cut(data, w, h, { islands: 0 });
    else { cut(data, w, h, { islands: sign ? 0 : true }); if (sign) brim(data, w, h, Math.max(1.5, h * .026)); else lighten(data); }
    img = sharp(await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer());
  }
  const whole = ["photo", "paper", "clear"].includes(kind), file = (s) => path.join(out, `${name}-${s}.webp`), done = [], ws = whole ? [] : widths.filter((w) => w <= MAX);
  if (!whole && !ws.length) ws.push(widths[0]);
  for (const w of ws) { await img.clone().resize({ width: w }).webp({ quality: w >= 1280 ? 76 : 80, alphaQuality: 90, effort: 2 }).toFile(file(w)); done.push(String(w)); }
  const box = async (W, H, px, py, s) => { await img.clone().resize(W - 2 * px, H - 2 * py, { fit: "contain", background: CLEAR }).extend({ top: py, bottom: py, left: px, right: px, background: CLEAR }).webp({ quality: 84, alphaQuality: 90, effort: 2 }).toFile(file(s)); done.push(s); };
  await box(96, 96, 4, 4, "menu"); if (tiles.t43) await box(640, 480, 46, 38, "tile43"); if (tiles.tsq) await box(640, 640, 30, 30, "tilesq");
  return { kind, files: done, max: ws.length ? ws[ws.length - 1] : 0 };
}
parentPort.on("message", async (job) => { try { parentPort.postMessage({ name: job.name, ...(await make(job)) }); } catch (e) { parentPort.postMessage({ name: job.name, error: String(e) }); } });
