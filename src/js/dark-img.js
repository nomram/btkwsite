/* Dark pages: swap pictures made on white for their cut-out versions (assets/img/dark/, made by the build). */
(function () {
  var N = /*NAMES*/{}, K = {}, MAX = {}, RE = /^(.*\/assets\/img\/)([^\/?#]+?)(?:-(\d+|menu|tile43|tilesq))?\.(webp|png|jpe?g)$/;
  Object.keys(N).forEach(function (k) { N[k].split(" ").forEach(function (s) { var a = s.split(":"); K[a[0]] = k; MAX[a[0]] = +a[1] || 0; }); });
  function look(u) {
    var m = RE.exec(u); if (!m) return null; var n = m[2], v = m[3];
    if (!K[n] && v) { n = n + "-" + v; v = ""; } // the name itself ends in a number
    else if (v && /^\d+$/.test(v) && K[n + "-" + v] && u.indexOf("/" + n + "-" + v + ".webp") > 0 && +v < 40) { n = n + "-" + v; v = ""; }
    if (!K[n]) return null; var box = v && !/^\d+$/.test(v);
    if (box) return { k: K[n], u: m[1] + "dark/" + n + "-" + v + ".webp" };
    if (!MAX[n]) return { k: K[n], u: "" };
    if (v && +v > MAX[n]) v = MAX[n];
    return { k: K[n], u: m[1] + "dark/" + n + "-" + (v || MAX[n]) + ".webp", w: +(v || MAX[n]) };
  }
  function set(s) { var seen = {}; return s.split(",").map(function (p) { p = p.trim().split(/\s+/); var r = look(p[0]); if (!r || !r.u) return p.join(" "); if (seen[r.w]) return ""; seen[r.w] = 1; return r.u + " " + r.w + "w"; }).filter(Boolean).join(", "); }
  function fix(im) {
    var s = im.getAttribute("src"), r = s && look(s); if (!r) return; im.setAttribute("data-dk", r.k); if (!r.u) return;
    var ss = im.getAttribute("srcset"); if (ss) im.setAttribute("srcset", set(ss)); im.setAttribute("src", r.u);
  }
  window.bkDark = { url: function (u) { var r = look(u); return r && r.u ? r.u : u; }, set: set };
  new MutationObserver(function (l) {
    for (var i = 0; i < l.length; i++) {
      if (l[i].type === "attributes") { if (l[i].target.tagName === "IMG") fix(l[i].target); continue; }
      for (var j = 0, a = l[i].addedNodes; j < a.length; j++) { if (a[j].nodeType !== 1) continue; if (a[j].tagName === "IMG") fix(a[j]); else { var q = a[j].getElementsByTagName("img"); for (var k = 0; k < q.length; k++) fix(q[k]); } }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
})();
