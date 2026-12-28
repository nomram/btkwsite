// Cuts the white studio background out of product pictures, drawings and logos, so they can stand on any page colour.
// Laid over white the result is the original picture again (edges are un-mixed from white, not just erased).
const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;

/** Share of the picture's rim that is (nearly) white. Transparent rims count as already cut. */
export function rim(d, w, h) {
  let white = 0, clear = 0, n = 0;
  const at = (x, y) => { const i = (y * w + x) * 4; n++; if (d[i + 3] < 16) clear++; else if (Math.min(d[i], d[i + 1], d[i + 2]) >= 238) white++; };
  for (let x = 0; x < w; x++) { at(x, 0); at(x, h - 1); }
  for (let y = 1; y < h - 1; y++) { at(0, y); at(w - 1, y); }
  return { white: white / n, clear: clear / n };
}

/** Which pixels lie inside an outline of [x, y] points (shares of the picture). */
function inside(poly, w, h) {
  const res = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const X = (x + .5) / w, Y = (y + .5) / h, [a, b] = poly[i], [e, f] = poly[j]; if (b > Y !== f > Y && X < (e - a) * (Y - b) / (f - b) + a) c = !c; } if (c) res[y * w + x] = 1; }
  return res;
}

/** Gaps in a machine where the white studio shows through: closed near-white patches. A real gap keeps its strongest channel at full white even when the
    colour around it bleeds in; white parts of the machine (tanks, valves, cabinets) are shaded and stay below that. keep / open: [x, y] points (share
    of width and height) where the rule is wrong and the patch there must stay or go. safe: [x0, y0, x1, y1] boxes (signs, screens) where nothing is opened. */
export function gaps(d, w, h, { least = .00003, few = 24, keep = [], open = [], safe = [], auto = true } = {}) {
  const n = w * h, seen = new Uint8Array(n), st = new Int32Array(n), id = new Int32Array(n), res = [];
  const lo = (p) => Math.min(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]), hi = (p) => Math.max(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]), ok = (p) => d[p * 4 + 3] >= 200 && lo(p) >= 226 && hi(p) - lo(p) < 30;
  for (let s = 0; s < n; s++) {
    if (seen[s] || !ok(s)) continue;
    let i = 0, e = 0; seen[s] = 1; st[e++] = s; const no = res.length + 1;
    while (i < e) { const p = st[i++], x = p % w; id[p] = no; for (const t of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (t >= 0 && t < n && !seen[t] && ok(t)) { seen[t] = 1; st[e++] = t; } }
    const px = st.slice(0, e), top = Array.from(px, hi).sort((a, b) => a - b)[e >> 1], hit = (list) => list.some(([X, Y]) => id[Math.round(Y * h) * w + Math.round(X * w)] === no);
    const X = (px[0] % w) / w, Y = Math.floor(px[0] / w) / h, spared = safe.some(([a, b, c, e2]) => X >= a && X <= c && Y >= b && Y <= e2);
    res.push({ px, top, hole: !hit(keep) && !spared && (hit(open) || (auto && e >= Math.max(few, n * least) && top >= 252)) });
  }
  return res;
}

/** main: drop loose specks, keep only the big parts. gap: the cut does not slip through openings narrower than 2 x gap px (white products on white). pale: below this share of the height
    everything whitish turns see-through (floor reflections and soft shadows). d: RGBA buffer (changed in place). islands: also clear closed white areas (true = all, number = only pure white ones above this share of the picture). */
export function cut(d, w, h, { floor = 232, islands = .0004, gap = 0, pale: veil = 0, main = false, walk = true, holes = null, guard = null, floors = [], lit = 0 } = {}) {
  const n = w * h, bg = new Uint8Array(n), q = new Int32Array(n); let a = 0, z = 0;
  const min = (p) => Math.min(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]), max = (p) => Math.max(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]);
  const isPale = (p) => d[p * 4 + 3] < 16 || (min(p) >= floor && max(p) - min(p) < 14);
  let pale = isPale;
  if (gap) { // only walk where there is room: at least "gap" px from anything that is not white
    const near = new Uint8Array(n); let edge = []; for (let p = 0; p < n; p++) if (!isPale(p)) { near[p] = 1; edge.push(p); }
    for (let r = 0; r < gap; r++) { const nx = []; for (const p of edge) { const x = p % w; for (const t of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (t >= 0 && t < n && !near[t]) { near[t] = 1; nx.push(t); } } edge = nx; }
    pale = (p) => !near[p];
  }
  if (guard) { // a white part that touches the background: its outline, [x, y] shares of the picture, is never cut
    const safe = inside(guard, w, h), was = pale; pale = (p) => !safe[p] && was(p);
  }
  const push = (p) => { if (!bg[p] && pale(p)) { bg[p] = 1; q[z++] = p; } };
  const grow = () => { while (a < z) { const p = q[a++], x = p % w; if (x) push(p - 1); if (x < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < n - w) push(p + w); } };
  if (walk) { for (let x = 0; x < w; x++) { push(x); push(n - 1 - x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); } }
  grow();
  if (gap) { // give back the strip the walk kept its distance from
    let edge = []; for (let p = 0; p < n; p++) if (bg[p]) edge.push(p);
    for (let r = 0; r < gap; r++) { const nx = []; for (const p of edge) { const x = p % w; for (const t of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (t >= 0 && t < n && !bg[t] && isPale(t)) { bg[t] = 1; nx.push(t); } } edge = nx; }
  }
  if (islands && !gap && walk) {
    const seen = new Uint8Array(n), st = new Int32Array(n), clean = (p) => !bg[p] && !seen[p] && min(p) >= (islands === true ? 225 : 253);
    for (let s = 0; s < n; s++) {
      if (!clean(s)) continue; let i = 0, e = 0; seen[s] = 1; st[e++] = s;
      while (i < e) { const p = st[i++], x = p % w; for (const t of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (t >= 0 && t < n && clean(t)) { seen[t] = 1; st[e++] = t; } }
      if (islands === true || e > n * islands) for (let k = 0; k < e; k++) { bg[st[k]] = 1; q[z++] = st[k]; }
    }
    grow();
  }
  if (holes) { // what the walk could not reach
    const was = []; for (let p = 0; p < n; p++) if (bg[p]) { was.push(p, d[p * 4 + 3]); d[p * 4 + 3] = 0; }
    const found = gaps(d, w, h, holes); for (let k = 0; k < was.length; k += 2) d[was[k] * 4 + 3] = was[k + 1];
    for (const g of found) if (g.hole) for (const p of g.px) bg[p] = 1;
    if (walk) { // crumbs of picture noise floating beside the machine
      const seen = new Uint8Array(n), st = new Int32Array(n), few = Math.max(12, n * .00004);
      for (let s = 0; s < n; s++) { if (bg[s] || seen[s]) continue; let i = 0, e = 0; seen[s] = 1; st[e++] = s; while (i < e) { const p = st[i++], x = p % w; for (const t of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (t >= 0 && t < n && !bg[t] && !seen[t]) { seen[t] = 1; st[e++] = t; } }
        if (e < few) for (let k = 0; k < e; k++) { bg[st[k]] = 1; d.fill(255, st[k] * 4, st[k] * 4 + 3); } }
    }
  }
  const net = new Map(); // red safety mesh drawn finer than a pixel: pink = red over white, so the white part of it goes
  if (holes && holes.mesh) for (let p = 0; p < n; p++) { const r = d[p * 4], g = d[p * 4 + 1], b = d[p * 4 + 2]; if (!bg[p] && r >= 226 && Math.abs(g - b) < 26 && g >= 55 && r - Math.max(g, b) > 8) net.set(p, Math.min(1, (255 - Math.min(g, b)) / 225)); }
  if (net.size) { // near-white dots between the wires
    const more = []; for (let p = 0; p < n; p++) { const m = Math.min(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]); if (bg[p] || net.has(p) || m < 185) continue; let c = 0; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (net.has(p + y * w + x)) c++; if (c >= 7) more.push([p, Math.min(1, (255 - m) / 225)]); }
    for (const [p, al] of more) net.set(p, al);
  }
  if (main) {
    const seen = new Uint8Array(n), parts = []; for (let s = 0; s < n; s++) { if (bg[s] || seen[s]) continue; const part = [s]; seen[s] = 1; for (let i = 0; i < part.length; i++) { const p = part[i], x = p % w; for (const t of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (t >= 0 && t < n && !bg[t] && !seen[t]) { seen[t] = 1; part.push(t); } } parts.push(part); }
    const big = Math.max(0, ...parts.map((x) => x.length)); for (const part of parts) if (part.length < big * .02) for (const p of part) { bg[p] = 1; d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = 255; }
  }
  // distance to the background, up to 3 px
  const dist = new Uint8Array(n).fill(9); for (let p = 0; p < n; p++) if (bg[p]) dist[p] = 0;
  for (let r = 1; r <= 3; r++) for (let p = 0; p < n; p++) { if (dist[p] !== 9) continue; const x = p % w; if ((x && dist[p - 1] === r - 1) || (x < w - 1 && dist[p + 1] === r - 1) || (p >= w && dist[p - w] === r - 1) || (p < n - w && dist[p + w] === r - 1)) dist[p] = r; }
  const src = Buffer.from(d);
  for (let p = 0; p < n; p++) {
    const i = p * 4; if (dist[p] > 3 || src[i + 3] < 16) continue;
    const m = 255 - Math.min(src[i], src[i + 1], src[i + 2]);
    let al;
    if (dist[p] === 0) al = m <= 6 ? 0 : m / 255; // soft shadows stay as thin veils
    else { // edge pixel: how far is it from white compared with the solid colour just inside?
      const x = p % w, y = (p / w) | 0; let ref = m;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X; if (dist[k] <= dist[p] || dist[k] === 0) continue; const v = 255 - Math.min(src[k * 4], src[k * 4 + 1], src[k * 4 + 2]); if (v > ref) ref = v; }
      al = Math.max(m / 255, Math.min(1, m / Math.max(ref, 1)));
    }
    if (al <= 0) { d[i + 3] = 0; continue; }
    for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, Math.round((src[i + c] - 255 * (1 - al)) / al)));
    d[i + 3] = Math.round(al * src[i + 3]);
  }
  for (const [p, al] of net) { const i = p * 4; for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, Math.round((src[i + c] - 255 * (1 - al)) / al))); d[i + 3] = Math.round(al * 255); }
  for (const area of floors) { // studio floor between and under the parts: only its shadow stays, as a dark veil (lit: parts darker than this belong to the machine)
    const at = inside(area, w, h); for (let p = 0; p < n; p++) { const i = p * 4; if (!at[p] || d[i + 3] < 8) continue; const hi = Math.max(src[i], src[i + 1], src[i + 2]), lo = Math.min(src[i], src[i + 1], src[i + 2]); if (hi - lo > 22 || lo < lit) continue; d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = 255 - lo; }
  }
  if (veil) for (let p = Math.floor(h * veil) * w; p < n; p++) {
    const i = p * 4, m = 255 - Math.min(d[i], d[i + 1], d[i + 2]), hi = 255 - Math.max(d[i], d[i + 1], d[i + 2]); if (d[i + 3] < 8 || m > 150 || hi > 120) continue;
    const al = Math.min(1, (m / 150) ** 1.6) || .004; for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, Math.round((d[i + c] - 255 * (1 - al)) / al))); d[i + 3] = Math.round(d[i + 3] * al);
  }
  return d;
}

/** Dark, colourless parts of a cut-out logo turn light; its colours stay. */
export function lighten(d) {
  for (let i = 0; i < d.length; i += 4) {
    const x = Math.max(d[i], d[i + 1], d[i + 2]), m = Math.min(d[i], d[i + 1], d[i + 2]), grey = 1 - Math.min(1, Math.max(0, (x - m - 24) / 50));
    if (grey > 0) for (let c = 0; c < 3; c++) d[i + c] = Math.round(d[i + c] * (1 - grey) + (240 - d[i + c] * .75) * grey);
    else { const l = lum(d[i], d[i + 1], d[i + 2]); if (l < 100 && d[i + 2] === x) { const k = (100 - l) / 100 * .6; for (let c = 0; c < 3; c++) d[i + c] = Math.round(d[i + c] + (255 - d[i + c]) * k); } } // deep blues a step lighter
  }
  return d;
}

/** Drawings and charts: the paper goes, dark lines turn light, colours stay. */
export function ink(d) {
  for (let i = 0; i < d.length; i += 4) {
    const m = 255 - Math.min(d[i], d[i + 1], d[i + 2]); if (m <= 4 || d[i + 3] < 8) { d[i + 3] = 0; continue; }
    const al = m / 255; for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, Math.round((d[i + c] - 255 * (1 - al)) / al))); d[i + 3] = Math.round(al * d[i + 3]);
  }
  return lighten(d);
}

/** A thin light brim around the shape, r px wide (for logos that are solid dark signs). */
export function brim(d, w, h, r, rgb = [236, 240, 243]) {
  const n = w * h, a = new Float32Array(n); for (let p = 0; p < n; p++) a[p] = d[p * 4 + 3] / 255;
  const R = Math.ceil(r) + 1, off = []; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const k = Math.max(0, Math.min(1, r + .5 - Math.hypot(x, y))); if (k > 0) off.push([x, y, k]); }
  for (let p = 0; p < n; p++) {
    if (a[p] >= .999) continue; const x = p % w, y = (p / w) | 0; let o = 0;
    for (const [dx, dy, k] of off) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const v = a[Y * w + X] * k; if (v > o) o = v; }
    if (!o) continue; const i = p * 4, t = a[p] + o * (1 - a[p]); for (let c = 0; c < 3; c++) d[i + c] = Math.round((d[i + c] * a[p] + rgb[c] * o * (1 - a[p])) / t); d[i + 3] = Math.round(t * 255);
  }
  return d;
}

/** Ink on paper (drawing, chart, table) rather than a product? rgb: pixels over white. */
export function isInk(d, ch) {
  let white = 0, colour = 0; const n = d.length / ch; for (let q = 0; q < d.length; q += ch) { const a = Math.max(d[q], d[q + 1], d[q + 2]), b = Math.min(d[q], d[q + 1], d[q + 2]); if (b > 225) white++; if (a - b > 45) colour++; }
  return white / n > .6 && colour / n < .012;
}
