// Dark theme for the new version: the whole site.css with its colours turned, nothing else touched.
// Because it is the same sheet (same selectors, same order), layout and cascade stay identical and
// every later change to site.css follows along. Hand-made exceptions live in src/css/dark.css.
const PAGE = "#15181c", PLATE = "#1c2026", RAISED = "#22272e", LINE = "#2f363f", LINE2 = "#434c57";
const TEXT = "#e4e8ec", MUTED = "#a3adb7", DEEP = "#0d1013";
const VARS = { "--text": TEXT, "--dark": DEEP, "--surface": PLATE, "--muted": MUTED, "--line": LINE, "--band": "#191c21", "--white": PLATE, "--paper": PAGE, "--oat": PLATE,
  "--tile-grad": "radial-gradient(ellipse 62% 58% at 50% 46%, #3b444f 0%, #272d35 62%, #1c2026 100%)", "--shadow": "0 1px 2px rgba(0, 0, 0, .4), 0 14px 34px rgba(0, 0, 0, .45)", "--shadow-soft": "0 30px 60px -36px rgba(0, 0, 0, .8)", "--rent-ok": "#5fc487" };

function parse(c) {
  let m = /^#([0-9a-f]{3,8})$/i.exec(c);
  if (m) { let h = m[1]; if (h.length < 6) h = [...h].map((x) => x + x).join(""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1); }
  m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(c);
  return m && [+m[1], +m[2], +m[3], m[4] == null ? 1 : parseFloat(m[4]) / (/%/.test(m[4]) ? 100 : 1)];
}
function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255; const x = Math.max(r, g, b), n = Math.min(r, g, b), l = (x + n) / 2, d = x - n;
  const h = !d ? 0 : x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, chroma: d, l };
}
const withAlpha = (hex, a) => { if (a >= 1) return hex; const [r, g, b] = parse(hex); return `rgba(${r}, ${g}, ${b}, ${a})`; };
function turn(c, kind) {
  const p = parse(c); if (!p) return c;
  const { h, chroma, l } = hsl(p), a = p[3], neutral = chroma < .13;
  if (kind === "bg") {
    if (a < .5) return !neutral || l > .5 ? c : `rgba(255, 255, 255, ${+(a * .8).toFixed(3)})`; // thin veils: dark ones turn light
    if (l > .8) return neutral ? withAlpha(l > .985 ? PLATE : l > .93 ? RAISED : "#2a3038", a) : `hsla(${h.toFixed(0)}, 45%, 17%, ${a})`;
    if (neutral && l > .5) return withAlpha("#4a545f", a);
    return neutral && l < .2 ? withAlpha(DEEP, a) : c;
  }
  if (kind === "line") {
    if (!neutral) return l > .75 ? `hsla(${h.toFixed(0)}, 45%, 34%, ${a})` : c;
    if (a < .5) return l < .5 ? `rgba(255, 255, 255, ${a})` : c;
    return l > .985 ? c : l > .8 ? withAlpha(LINE, a) : l > .55 ? withAlpha(LINE2, a) : withAlpha("#b9c2cc", a);
  }
  // text and drawing ink
  if (neutral) return l < .3 ? withAlpha(TEXT, a) : l < .5 ? withAlpha("#b7c0c9", a) : l < .62 ? withAlpha(MUTED, a) : c;
  return l < .42 ? `hsla(${h.toFixed(0)}, 65%, 66%, ${a})` : c;
}
const COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi;
function decl(prop, val, block) {
  if (prop in VARS) return VARS[prop];
  if (/url\(/.test(val) || /^--(font|serif|mono)/.test(prop)) return val;
  const orange = /background[^;]*(var\(--primary\)|#f37d03|#ff9530)/i.test(block);
  if (/^background/.test(prop)) return val.replace(/var\(--text\)/g, DEEP).replace(COLOR, (c) => { const p = parse(c); return /gradient/.test(val) && hsl(p).l < .5 ? c : turn(c, "bg"); }); // dark shades over photos stay dark
  if (/^(border|outline|column-rule)/.test(prop)) return val.replace(COLOR, (c) => turn(c, "line")).replace(/var\(--dark\)/g, "#b9c2cc");
  if (/shadow/.test(prop)) return val.replace(COLOR, (c) => { const p = parse(c); return p && hsl(p).chroma < .13 && hsl(p).l < .4 ? `rgba(0, 0, 0, ${Math.min(.8, p[3] * 3).toFixed(2)})` : p && hsl(p).l > .9 && p[3] > .5 ? PLATE : c; });
  if (/^(color|-webkit-text-fill-color|caret-color|text-decoration(-color)?|stop-color)$/.test(prop)) return orange ? val.replace(/var\(--(text|dark)\)/g, "#231f20") : val.replace(/var\(--dark\)/g, "var(--text)").replace(COLOR, (c) => turn(c, "ink"));
  if (prop === "fill" || prop === "stroke") return val.replace(/var\(--dark\)/g, "var(--text)").replace(COLOR, (c) => { const p = parse(c), q = hsl(p); return q.chroma < .13 && q.l > .8 ? turn(c, "line") === c ? PLATE : turn(c, "line") : turn(c, "ink"); });
  return val;
}

export function darkCss(css, extra = "") {
  const src = css.replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const out = src.replace(/([^{}]*)\{([^{}]*)\}/g, (m, sel, body) => {
    if (/@font-face|\.pv\b|\.pv__/.test(sel)) return m;
    return sel + "{" + body.replace(/(^|;)(\s*)([\w-]+)(\s*:\s*)((?:"[^"]*"|\([^)]*\)|[^;"(])+)/g, (x, a, sp, prop, col, val) => a + sp + prop + col + decl(prop.toLowerCase(), val, body)) + "}";
  });
  return "/* made by the build from site.css (src/lib/dark-css.mjs) + src/css/dark.css; do not edit */\nhtml { color-scheme: dark; }\n" + out + "\n" + extra;
}
