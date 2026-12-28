// Dark-page versions of the pictures: product pictures, drawings and logos stand on white in the masters, which gives white boxes
// on a dark page. The build cuts them out into assets/img/dark/ and js/dark-img.js swaps them in; the light site never loads any of it.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { createHash } from "node:crypto"; import { Worker } from "node:worker_threads";

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
/** list: [{ file, name, src, key, widths, tiles: { t43, tsq } }] -> Map name -> { kind, max } */
export async function darkImages(list, cacheDir, outDir) {
  const rev = createHash("sha1"); for (const f of ["cutout.mjs", "cut-worker.mjs"]) rev.update(fs.readFileSync(path.join(HERE, f), "utf8").replace(/\r/g, ""));
  const { rulesFor } = await import("./cutout-rules.mjs"), base = rev.digest("hex").slice(0, 10);
  const dir = path.join(cacheDir, "img-dark"), idxFile = path.join(cacheDir, "dark-index.json"); fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(outDir, { recursive: true });
  const idx = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, "utf8")) : {}, have = new Set(fs.readdirSync(dir)), todo = [];
  const save = () => fs.writeFileSync(idxFile, JSON.stringify(idx));
  const exact = (p) => { const f = path.join(path.dirname(p.src), "../cut", p.name + ".webp"); return fs.existsSync(f) ? ["cut" + createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 10)] : []; };
  for (const p of list) {
    p.dkey = [p.key, base, rulesFor(p.name), p.tiles.t43 ? 1 : 0, p.tiles.tsq ? 1 : 0, ...exact(p)].join("|");
    const r = idx[p.name]; if (!r || r.key !== p.dkey || !r.files.every((s) => have.has(`${p.name}-${s}.webp`))) todo.push(p);
  }
  const t0 = Date.now(), n = Math.min(todo.length, Math.max(2, Math.min(4, os.cpus().length - 1))); let i = 0;
  await Promise.all(Array.from({ length: n }, () => new Promise((ok) => {
    const w = new Worker(new URL("./cut-worker.mjs", import.meta.url)); let cur;
    const next = () => { if (i >= todo.length) { w.terminate(); return ok(); } cur = todo[i++]; w.postMessage({ src: cur.src, name: cur.name, out: dir, widths: cur.widths, tiles: cur.tiles }); };
    w.on("message", (m) => { if (m.error) console.warn(`! dark version of ${m.name}: ${m.error}`); else idx[m.name] = { key: cur.dkey, kind: m.kind, files: m.files, max: m.max }; if (i % 60 === 0) save(); next(); });
    w.on("error", (e) => { console.warn("! dark picture worker:", String(e)); ok(); }); next();
  })));
  save(); if (todo.length) console.log(`dark pictures: ${todo.length} made in ${Math.round((Date.now() - t0) / 1000)} s`);
  const res = new Map(); for (const p of list) { const r = idx[p.name]; if (!r || r.key !== p.dkey) continue; for (const s of r.files) fs.copyFileSync(path.join(dir, `${p.name}-${s}.webp`), path.join(outDir, `${p.name}-${s}.webp`)); res.set(p.name, r); }
  return res;
}

/** The script that swaps them in: loaded in <head>, only on dark pages, before any picture is parsed. */
export function darkImgJs(map, template) {
  const by = {}; for (const [n, r] of map) (by[r.kind] ||= []).push(r.max ? `${n}:${r.max}` : n);
  return template.replace("/*NAMES*/{}", () => JSON.stringify(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.sort().join(" ")]))));
}
