/* Progressive enhancement. No frameworks, no third-party requests
   until the visitor asks for them (video click) or consents (analytics). */
(function () {
  "use strict";
  // A page the browser prerenders in the background runs its scripts early: anything that costs data or counts a visit
  // (prefetching, idle picture loading, analytics) waits until the visitor actually arrives on it.
  function onActive(fn) { if (document.prerendering) document.addEventListener("prerenderingchange", fn, { once: true }); else fn(); }
  var cfg = {};
  try { cfg = JSON.parse(document.getElementById("bk-config").textContent) || {}; } catch (e) { /* defaults */ }
  var ui = cfg.ui || {};

  // ---------- quote request form ----------
  // Nothing leaves the page until the visitor presses send. Without an endpoint the visitor's own mail program is used.
  // The request carries its context: which product it is about, the hole diameter picked in a size chart (if any) and the language of
  // the page the visitor was reading. quote-guard.js adds the human check (a small reaction game, a minimum fill time, a proof of work).
  var HOLE_KEY = "bk_hole";
  function storedHole() { try { var v = Number(sessionStorage.getItem(HOLE_KEY)); return v > 0 ? v : 0; } catch (e) { return 0; } }
  function holeFromUrl() { var m = /[?&]hal=(\d{1,4})(?:[&#]|$)/.exec(window.location.search); return m ? Number(m[1]) : 0; }
  Array.prototype.forEach.call(document.querySelectorAll("[data-quote]"), function (box) {
    var form = box.querySelector("form");
    var status = box.querySelector(".qf__status");
    if (!form) return;
    var productInput = form.querySelector("[name=product]"), ta = form.querySelector("textarea");
    // arrived from a product page: ?produkt=<name> (and the size picked in a chart, ?hal=<mm>) pre-fill the message text (no separate field)
    var product = "", hole = holeFromUrl();
    try { var m = /[?&]produkt=([^&#]*)/.exec(window.location.search); if (m) product = decodeURIComponent(m[1].replace(/\+/g, " ")).slice(0, 120); } catch (e) { /* ignore malformed encoding */ }
    // arrived from the rental fleet: ?hyr=<the machines, options and dates> makes it a rental request (subject, heading, a note above the form)
    var rent = "";
    try { var mr = /[?&]hyr=([^&#]*)/.exec(window.location.search); if (mr) rent = decodeURIComponent(mr[1].replace(/\+/g, " ")).slice(0, 1500); } catch (e) { /* ignore malformed encoding */ }
    if (rent) {
      var NL = String.fromCharCode(10);
      product = rent.split(NL).filter(function (l) { return /^- /.test(l); }).map(function (l) { return l.slice(2); }).join(", ").slice(0, 300) || rent.split(NL)[0].slice(0, 120);
      hole = 0;
      box.setAttribute("data-subject", box.getAttribute("data-rent-subject"));
      var subj = form.querySelector("[name=subject]"); if (subj) subj.value = box.getAttribute("data-rent-subject");
      var note = box.querySelector(".qf__rent"); if (note) note.hidden = false;
      var h1 = document.querySelector("main h1, .page-head h1"); if (h1) h1.textContent = box.getAttribute("data-rent-title"); document.title = box.getAttribute("data-rent-title") + document.title.replace(/^[^|]*/, " ");
      box.classList.add("is-rent");
      if (ta && !ta.value) ta.value = box.getAttribute("data-rent-about") + NL + rent + NL + NL;
    }
    if (productInput) productInput.value = product;
    if (ta && !ta.value && (product || hole)) {
      var about = (product || "") + (product && hole ? ", " : "") + (hole ? box.getAttribute("data-hole-short") + " " + hole + " mm" : "");
      ta.value = box.getAttribute("data-about") + " " + about + "\n\n";
    }
    // after a request has been sent: the form gives way to a thank-you that repeats what happens next and, when the visitor came from a
    // product page (?doc=<file>&dn=<name> in the address), offers that page's document to read in the meantime
    // pending: no server takes the request, the visitor's mail program opens with the text and the visitor still has to press Send there:
    // the form stays, the panel only says so and repeats what comes next
    function thanks(pending) {
      var panel = box.querySelector(".qf__thanks");
      if (!pending) form.reset();
      if (!panel) { if (!pending) say(box.getAttribute("data-ok")); return; }
      if (!pending) say("");
      if (pending) { var t = panel.querySelector("h2"); if (t && panel.getAttribute("data-pending")) t.textContent = panel.getAttribute("data-pending"); }
      else {
        form.hidden = true;
        var intro = box.querySelector(".qf__intro"); if (intro) intro.hidden = true;
        var h2 = box.querySelector(":scope > h2"); if (h2) h2.hidden = true;
      }
      try {
        var q = new URLSearchParams(location.search), file = q.get("doc") || "", name = (q.get("dn") || "").slice(0, 90), line = panel.querySelector(".qf__thanks-doc"), a = line && line.querySelector("a");
        if (a && /^[A-Za-z0-9._-]+\.pdf$/.test(file)) { a.href = (box.getAttribute("data-docbase") || "/assets/docs/") + file; a.textContent = name || file; a.target = "_blank"; a.rel = "noopener"; line.hidden = false; }
      } catch (e) { /* no document line */ }
      panel.hidden = false;
      try { panel.focus({ preventScroll: true }); panel.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { /* ignore */ }
    }
    function say(msg, bad) { status.textContent = msg; status.className = "qf__status" + (bad ? " is-bad" : " is-ok"); }
    // human check
    var guard = null, touched = 0, MIN_FILL = 7000, tx = {};
    try { tx = JSON.parse(box.getAttribute("data-guard") || "{}"); } catch (e) { tx = {}; }
    function mountGuard() { if (!guard && window.bkGuard) guard = window.bkGuard.mount(form, tx); }
    ["focusin", "input"].forEach(function (ev) { form.addEventListener(ev, function () { if (!touched) touched = Date.now(); mountGuard(); }, { passive: true }); });
    if (document.readyState === "complete") mountGuard(); else window.addEventListener("load", mountGuard);
    function proof(email) {
      if (!window.bkGuard || !guard) return Promise.resolve({});
      return window.bkGuard.work(email).then(function (pw) {
        var wait = Math.max(0, MIN_FILL - (Date.now() - (touched || Date.now())));
        return new Promise(function (res) {
          setTimeout(function () {
            var s = guard.stats();
            res({ pow_round: pw.pow_round, pow_ts: pw.pow_ts, pow_nonce: pw.pow_nonce, fill_ms: Date.now() - (touched || Date.now()), game_hits: s.game_hits, game_misses: s.game_misses, game_ms: s.game_ms });
          }, wait);
        });
      });
    }
    // The browser's own "please tick this box" bubble is English whatever the page says and sits far out at the field; the message
    // is written next to the field instead, in the language of the page.
    function wrapOf(el) { return el.closest(".qf__f, .qf__consent"); }
    function clearErr(el) { var w = wrapOf(el); if (!w) return; el.removeAttribute("aria-invalid"); var x = w.querySelector(".qf__err"); if (x) x.parentNode.removeChild(x); }
    function msgFor(el) {
      if (el.type === "checkbox") return box.getAttribute("data-v-consent");
      if (el.validity.typeMismatch || el.validity.patternMismatch) return box.getAttribute("data-v-email");
      return box.getAttribute("data-v-required");
    }
    function validate() {
      var first = null;
      [].forEach.call(form.querySelectorAll("input, textarea, select"), function (el) {
        if (el.type === "hidden" || el.name === "website") return;
        clearErr(el);
        if (el.checkValidity()) return;
        var w = wrapOf(el); if (!w) return;
        el.setAttribute("aria-invalid", "true");
        var p = document.createElement("p"); p.className = "qf__err"; p.setAttribute("role", "alert"); p.textContent = msgFor(el); w.appendChild(p);
        if (!first) first = el;
      });
      if (first) { say(""); try { first.focus({ preventScroll: true }); first.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { /* ignore */ } return false; }
      return true;
    }
    ["input", "change"].forEach(function (ev) { form.addEventListener(ev, function (e) { if (e.target && e.target.getAttribute && e.target.getAttribute("aria-invalid")) { if (e.target.checkValidity()) clearErr(e.target); } }); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!validate()) return;
      var data = new FormData(form);
      if (data.get("website")) { thanks(); return; } // honeypot: pretend success
      var endpoint = box.getAttribute("data-endpoint");
      var btn = form.querySelector("button[type=submit]");
      if (window.bkGuard && guard && !guard.passed()) { say(tx.need || "", true); guard.nudge(); return; }
      var langLabel = box.getAttribute("data-lang-label") || "", lang = document.documentElement.lang || "";
      var prod = String(data.get("product") || "");
      // no server takes the request: the visitor's own mail program opens at once with everything filled in. Nothing has to be proven to
      // anyone then, and it must happen right on the press: a browser may refuse to open the mail program seconds later.
      if (!endpoint) {
        var lines = ["name", "company", "email", "phone"].map(function (k) { var l = form.querySelector('label[for="q-' + k + '"]'), v = String(data.get(k) || "").trim(); return v ? (l ? l.textContent.replace(/\*/g, "").trim() : k) + ": " + v : ""; });
        var text = String(data.get("message") || "").trim();
        if (prod && text.indexOf(prod) < 0) lines.push(box.getAttribute("data-about") + " " + prod);
        var mail = lines.filter(Boolean).join("\n") + "\n\n" + text + (lang && lang !== "sv" ? "\n\n(" + langLabel + ")" : "");
        say(box.getAttribute("data-mail"));
        thanks(true);
        window.location.href = "mailto:" + box.getAttribute("data-mailto") + "?subject=" + encodeURIComponent(box.getAttribute("data-subject")) + "&body=" + encodeURIComponent(mail.replace(/\r?\n/g, "\r\n"));
        return;
      }
      btn.disabled = true; say(tx.checking || box.getAttribute("data-sending"));
      var email = String(data.get("email") || "").trim();
      proof(email).then(function (extra) {
          say(box.getAttribute("data-sending"));
          var key = box.getAttribute("data-key");
          var opts = { method: "POST", body: data, headers: { Accept: "application/json" } };
          if (key) {
            // Supabase REST: JSON row into the quote_requests table; the public key may only insert (row-level security)
            var row = { message: String(data.get("message") || ""), consent: true, lang: lang, lang_label: langLabel, page: location.pathname, product: prod || null };
            ["name", "company", "email", "phone"].forEach(function (k) { row[k] = String(data.get(k) || ""); });
            row.email = email;
            Object.keys(extra).forEach(function (k) { row[k] = extra[k]; });
            opts = { method: "POST", body: JSON.stringify(row),
              headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key, Prefer: "return=minimal" } };
          }
          return fetch(endpoint, opts).then(function (r) { if (!r.ok) throw new Error(String(r.status)); thanks(); });
      }).catch(function () { say(box.getAttribute("data-err"), true); })
        .then(function () { btn.disabled = false; });
    });
  });

  // ---------- the size picked in a chart travels with the quote buttons ----------
  // On the TEI pages the links to the quote form get ?hal=<mm> as soon as a size has been picked (here or earlier in this visit);
  // the number is kept only for this browser tab (sessionStorage), nothing is sent anywhere until a quote is submitted.
  function quoteLinks() { if (!/\/produkter\/tei(\/|$)/.test(location.pathname)) return []; return [].slice.call(document.querySelectorAll("a[href*='/offert']")).filter(function (a) { return /[?&]produkt=/.test(a.getAttribute("href") || ""); }); }
  window.bkHole = {
    set: function (mm) {
      try { if (mm > 0) sessionStorage.setItem(HOLE_KEY, String(mm)); } catch (e) { /* private mode: the links still get it below */ }
      quoteLinks().forEach(function (a) {
        var href = a.getAttribute("href").replace(/([?&])hal=\d*&?/, "$1").replace(/[?&]$/, "");
        var hash = ""; var i = href.indexOf("#"); if (i >= 0) { hash = href.slice(i); href = href.slice(0, i); }
        a.setAttribute("href", href + (href.indexOf("?") >= 0 ? "&" : "?") + "hal=" + mm + hash);
      });
    }
  };
  if (storedHole()) window.bkHole.set(storedHole());

  // ---------- Hyrespark: filters, sorting, a request list (like a cart), galleries and a picture viewer ----------
  // The list page and every machine page share one request list, kept only in this browser tab (sessionStorage); nothing is sent anywhere:
  // "request a rental quote" opens the quote form with the machines, options and dates written into the message (?hyr=<text>), and the
  // visitor sends it from there.
  Array.prototype.forEach.call(document.querySelectorAll("[data-rent-root]"), function (box) {
    var KEY = "bk_rent";
    var items = [].slice.call(box.querySelectorAll("[data-rent-item]"));
    var grid = box.querySelector(".rent__grid"), cards = [].slice.call(box.querySelectorAll(".rcard"));
    var cart = box.querySelector("[data-rent-cart]"), dock = box.querySelector("[data-rent-dock]"), lines = box.querySelector(".rent__lines");
    var countEl = box.querySelector(".rent__count"), none = box.querySelector(".rent__none"), sortSel = box.querySelector(".rent__sort select");
    var resets = [].slice.call(box.querySelectorAll(".rent__reset")), send = box.querySelector("[data-rent-send]");
    var fields = { from: box.querySelector("#rent-from"), len: box.querySelector("#rent-len"), site: box.querySelector("#rent-site") };
    var state = { items: [], from: "", len: "", site: "" };
    try { var saved = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (saved && Array.isArray(saved.items)) state = saved; } catch (e) { /* private window: the list just isn't kept */ }
    state.items = state.items.filter(function (x) { return x && x.id && x.name; });
    // the simple machine page has no request list: only the gallery and the picture viewer are used there
    var simple = box.hasAttribute("data-rent-simple");
    if (simple) state = { items: [], from: "", len: "", site: "" };
    function save() { if (simple) return; try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }
    function el(id) { for (var i = 0; i < items.length; i++) if (items[i].getAttribute("data-id") === id) return items[i]; return null; }
    // a machine that has become unavailable leaves the list
    state.items = state.items.filter(function (x) { var c = el(x.id); return !c || c.getAttribute("data-ok") === "1"; });
    [].forEach.call(box.querySelectorAll("[data-rent-add], [data-rent-pics], [data-rent-zoom], .rent__sort, [data-rent-open], .rentitem__prev, .rentitem__next"), function (x) { if (!x.closest(".rent__dock")) x.hidden = false; });
    // ---- filters (list page) ----
    var boxes = [].slice.call(box.querySelectorAll(".rent__filters input[type=checkbox]"));
    function picked(name) { return boxes.filter(function (b) { return b.name === name && b.checked; }).map(function (b) { return b.value; }); }
    function filter() {
      if (!grid) return;
      var cats = picked("cat"), brands = picked("brand"), okOnly = picked("ok").length > 0, n = 0;
      cards.forEach(function (c) {
        var show = (!cats.length || cats.indexOf(c.getAttribute("data-cat")) >= 0) && (!brands.length || brands.indexOf(c.getAttribute("data-brand")) >= 0) && (!okOnly || c.getAttribute("data-ok") === "1");
        c.hidden = !show; if (show) n++;
      });
      if (countEl) countEl.textContent = n === 1 ? countEl.getAttribute("data-one") : countEl.getAttribute("data-many").replace("{n}", n);
      if (none) none.hidden = n > 0;
      var any = cats.length || brands.length || okOnly;
      resets.forEach(function (r) { r.hidden = !any && !r.closest(".rent__none"); });
    }
    boxes.forEach(function (b) { b.addEventListener("change", filter); });
    resets.forEach(function (r) { r.addEventListener("click", function () { boxes.forEach(function (b) { b.checked = false; }); filter(); }); });
    var det = box.querySelector(".rent__filters");
    if (det && window.matchMedia && window.matchMedia("(max-width: 899px)").matches) det.open = false;
    if (sortSel) sortSel.addEventListener("change", function () {
      var v = sortSel.value, arr = cards.slice(), lang = document.documentElement.lang || "sv";
      var name = function (c) { return c.getAttribute("data-name"); };
      if (v === "az") arr.sort(function (a, b) { return name(a).localeCompare(name(b), lang, { numeric: true }); });
      else if (v === "brand") arr.sort(function (a, b) { return (a.getAttribute("data-brand") + name(a)).localeCompare(b.getAttribute("data-brand") + name(b), lang, { numeric: true }); });
      else arr.sort(function (a, b) { return a.getAttribute("data-i") - b.getAttribute("data-i"); });
      arr.sort(function (a, b) { return b.getAttribute("data-ok") - a.getAttribute("data-ok"); }); // machines that cannot be rented go last
      arr.forEach(function (c) { grid.appendChild(c); });
    });
    // ---- the request list ----
    function inList(id) { for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i]; return null; }
    function optsOf(c) { return [].slice.call(c.querySelectorAll("[data-opt]")).filter(function (o) { return o.checked; }).map(function (o) { return { k: o.getAttribute("data-opt"), n: o.getAttribute("data-opt-name") }; }); }
    function lineText(x) { return x.name + (x.opts && x.opts.length ? " + " + x.opts.map(function (o) { return o.n; }).join(" + ") : ""); }
    function message(list) {
      var out = list.map(function (x) { return "- " + lineText(x); });
      if (state.from) out.push(box.getAttribute("data-l-from") + ": " + state.from);
      if (state.len) out.push(box.getAttribute("data-l-len") + ": " + state.len);
      if (state.site) out.push(box.getAttribute("data-l-site") + ": " + state.site);
      return out.join("\n");
    }
    function quoteUrl(list) { return send.getAttribute("href").split("?")[0] + "?hyr=" + encodeURIComponent(message(list)); }
    function entry(c) { return { id: c.getAttribute("data-id"), name: c.getAttribute("data-name"), img: c.getAttribute("data-img") || "", href: c.getAttribute("data-href") || "", opts: optsOf(c) }; }
    function render() {
      var n = state.items.length;
      [].forEach.call(box.querySelectorAll(".rent__badge"), function (b) { b.textContent = n; });
      if (dock) dock.hidden = !n || !cart.hidden;
      box.classList.toggle("has-items", n > 0);
      lines.innerHTML = "";
      state.items.forEach(function (x) {
        var li = document.createElement("li");
        li.className = "rent__line";
        li.innerHTML = '<span class="rent__line-img"></span><span class="rent__line-t"><a></a><small></small></span><button type="button" class="rent__line-x"></button>';
        if (x.img) { var im = document.createElement("img"); im.src = x.img; im.alt = ""; li.firstChild.appendChild(im); }
        var a = li.querySelector("a"); a.textContent = x.name; if (x.href) a.href = x.href; else a.removeAttribute("href");
        li.querySelector("small").textContent = (x.opts || []).map(function (o) { return "+ " + o.n; }).join(" ");
        var bx = li.querySelector("button"); bx.textContent = box.getAttribute("data-l-remove"); bx.setAttribute("aria-label", box.getAttribute("data-l-remove") + ": " + x.name);
        bx.addEventListener("click", function () { remove(x.id); });
        lines.appendChild(li);
      });
      box.querySelector(".rent__empty").hidden = n > 0;
      box.querySelector(".rent__form").hidden = !n;
      send.hidden = !n;
      if (n) send.href = quoteUrl(state.items);
      items.forEach(function (c) {
        var on = !!inList(c.getAttribute("data-id")), b = c.querySelector("[data-rent-add]");
        c.classList.toggle("is-in", on);
        if (b) b.setAttribute("aria-pressed", on ? "true" : "false");
        var q = c.querySelector(".rcard__quote"); // the direct link takes the ticked options along
        if (q) q.href = quoteUrl([entry(c)]);
      });
    }
    function remove(id) { var x = inList(id); if (x) state.items.splice(state.items.indexOf(x), 1); save(); render(); }
    items.forEach(function (c) {
      var id = c.getAttribute("data-id"), b = c.querySelector("[data-rent-add]");
      if (b) b.addEventListener("click", function () {
        if (inList(id)) return remove(id);
        state.items.push(entry(c)); save(); render();
        b.classList.remove("is-pop"); void b.offsetWidth; b.classList.add("is-pop");
      });
      [].forEach.call(c.querySelectorAll("[data-opt]"), function (o) {
        var x = inList(id); if (x && x.opts) o.checked = x.opts.some(function (y) { return y.k === o.getAttribute("data-opt"); });
        o.addEventListener("change", function () { var y = inList(id); if (y) { y.opts = optsOf(c); save(); } render(); });
      });
    });
    Object.keys(fields).forEach(function (k) {
      var f = fields[k]; if (!f) return;
      if (state[k]) f.value = state[k];
      var upd = function () { state[k] = String(f.value || "").slice(0, 80); save(); render(); };
      f.addEventListener("input", upd); f.addEventListener("change", upd);
    });
    var lastFocus = null;
    function open() { lastFocus = document.activeElement; cart.hidden = false; if (dock) dock.hidden = true; requestAnimationFrame(function () { cart.classList.add("is-open"); cart.focus({ preventScroll: true }); }); }
    function close() { cart.classList.remove("is-open"); setTimeout(function () { cart.hidden = true; render(); }, 200); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
    [].forEach.call(box.querySelectorAll("[data-rent-open]"), function (b) { b.addEventListener("click", open); });
    box.querySelector("[data-rent-close]").addEventListener("click", close);
    cart.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    document.addEventListener("click", function (e) { if (!cart.hidden && cart.classList.contains("is-open") && !cart.contains(e.target) && !e.target.closest("[data-rent-open], [data-rent-add], .rent__line-x")) close(); });
    // ---- picture viewer ----
    var dlg = box.querySelector(".rent__dlg"), stage = dlg && dlg.querySelector(".rent__dlg-stage"), thumbs = dlg && dlg.querySelector(".rent__dlg-thumbs");
    function show(k) {
      var imgs = dlg._imgs; stage.innerHTML = ""; stage.appendChild(imgs[k].cloneNode(true));
      [].forEach.call(thumbs.children, function (t, j) { t.setAttribute("aria-current", j === k ? "true" : "false"); });
      dlg._k = k;
    }
    function viewer(c, k) {
      var tpl = c.querySelector(".rcard__gal"); if (!tpl || !dlg || typeof dlg.showModal !== "function") return false;
      var imgs = [].slice.call(tpl.content.querySelectorAll("img"));
      imgs.forEach(function (im) { im.loading = "eager"; });
      thumbs.innerHTML = "";
      imgs.forEach(function (im, j) {
        var t = document.createElement("button"); t.type = "button"; t.className = "rent__dlg-thumb";
        var ti = im.cloneNode(true); ti.sizes = "120px"; ti.alt = ""; t.appendChild(ti);
        t.setAttribute("aria-label", (j + 1) + " / " + imgs.length);
        t.addEventListener("click", function () { show(j); });
        thumbs.appendChild(t);
      });
      dlg._imgs = imgs; dlg.setAttribute("aria-label", c.getAttribute("data-name"));
      show(k || 0); dlg.showModal(); return true;
    }
    [].forEach.call(box.querySelectorAll("[data-rent-pics]"), function (pb) {
      var c = pb.closest("[data-rent-item]");
      if (!c || !c.querySelector(".rcard__gal") || !dlg || typeof dlg.showModal !== "function") { pb.hidden = true; return; }
      pb.addEventListener("click", function () { viewer(c, 0); });
    });
    if (dlg) {
      dlg.querySelector("[data-rent-dclose]").addEventListener("click", function () { dlg.close(); });
      dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener("keydown", function (e) {
        if (!dlg._imgs) return;
        if (e.key === "ArrowRight") show((dlg._k + 1) % dlg._imgs.length);
        if (e.key === "ArrowLeft") show((dlg._k - 1 + dlg._imgs.length) % dlg._imgs.length);
      });
    }
    // ---- machine page: the gallery (thumbnails, arrows, swipe, arrow keys; the big picture opens the viewer) ----
    [].forEach.call(box.querySelectorAll("[data-rent-gallery]"), function (g) {
      var pics = [].slice.call(g.querySelectorAll(".rentitem__pic")), th = [].slice.call(g.querySelectorAll(".rentitem__thumb")), k = 0;
      var c = g.closest("[data-rent-item]");
      if (pics.length < 2) return;
      function go(j) {
        k = (j + pics.length) % pics.length;
        pics.forEach(function (p, i) { p.classList.toggle("is-on", i === k); });
        th.forEach(function (t, i) { t.classList.toggle("is-on", i === k); if (i === k) t.setAttribute("aria-current", "true"); else t.removeAttribute("aria-current"); });
        var im = pics[k].querySelector("img"); if (im) im.loading = "eager";
      }
      th.forEach(function (t, i) { t.addEventListener("click", function (e) { e.preventDefault(); go(i); }); t.addEventListener("mouseenter", function () { go(i); }); });
      var pv = g.querySelector(".rentitem__prev"), nx = g.querySelector(".rentitem__next"), zm = g.querySelector("[data-rent-zoom]");
      if (pv) pv.addEventListener("click", function () { go(k - 1); });
      if (nx) nx.addEventListener("click", function () { go(k + 1); });
      if (zm) zm.addEventListener("click", function () { viewer(c, k); });
      pics.forEach(function (p) { p.addEventListener("click", function () { viewer(c, k); }); });
      g.tabIndex = 0;
      g.addEventListener("keydown", function (e) { if (e.key === "ArrowRight") go(k + 1); if (e.key === "ArrowLeft") go(k - 1); });
      var x0 = null;
      g.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      g.addEventListener("touchend", function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(k + (dx < 0 ? 1 : -1)); x0 = null; }, { passive: true });
      // the other pictures load quietly after the first
      window.addEventListener("load", function () { pics.forEach(function (p) { var im = p.querySelector("img"); if (im) im.loading = "eager"; }); });
    });
    filter(); render();
  });

  // ---------- Hyrespark look (a to e): ?hyrv=b in the address, kept for this tab only; the preview pill offers the choice ----------
  (function () {
    var r = document.querySelector(".rent[data-v]:not(.rent--min)"); if (!r) return;
    var m = /[?&]hyrv=([a-e])/.exec(location.search), v = m && m[1];
    try { if (v) sessionStorage.setItem("bk-hyrv", v); else v = sessionStorage.getItem("bk-hyrv"); } catch (e) {}
    if (v) r.setAttribute("data-v", v);
    window.__bkHyr = function (x) { r.setAttribute("data-v", x); try { sessionStorage.setItem("bk-hyrv", x); } catch (e) {} };
  })();

  // ---------- image carousels ----------
  var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  Array.prototype.forEach.call(document.querySelectorAll("[data-carousel]"), function (box) {
    var track = box.querySelector(".carousel__track");
    if (!track || track.children.length < 2) return;
    var count = track.children.length;
    var dots = box.querySelectorAll(".carousel__dot");
    var prev = box.querySelector(".carousel__btn--prev");
    var next = box.querySelector(".carousel__btn--next");
    var idx = 0, stopped = false, hovering = false, visible = false, raf = 0;
    function go(i, instant) {
      i = Math.max(0, Math.min(count - 1, i));
      track.scrollTo({ left: i * track.clientWidth, behavior: instant || reduceMotion ? "auto" : "smooth" });
    }
    function sync() {
      idx = Math.max(0, Math.min(count - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
      Array.prototype.forEach.call(dots, function (d, k) { if (k === idx) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
      if (prev) prev.disabled = idx === 0;
      if (next) next.disabled = idx === count - 1;
    }
    track.addEventListener("scroll", function () {
      if (raf) return;
      raf = window.requestAnimationFrame(function () { raf = 0; sync(); });
    }, { passive: true });
    if (prev) prev.addEventListener("click", function () { stopped = true; go(idx - 1); });
    if (next) next.addEventListener("click", function () { stopped = true; go(idx + 1); });
    Array.prototype.forEach.call(dots, function (d, k) { d.addEventListener("click", function () { stopped = true; go(k); }); });
    ["touchstart", "keydown", "wheel"].forEach(function (ev) { track.addEventListener(ev, function () { stopped = true; }, { passive: true }); });
    window.addEventListener("resize", function () { go(idx, true); });
    var ms = parseInt(box.getAttribute("data-autoplay"), 10);
    if (ms && !reduceMotion && "IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }, { threshold: 0.5 }).observe(box);
      box.addEventListener("mouseenter", function () { hovering = true; });
      box.addEventListener("mouseleave", function () { hovering = false; });
      box.addEventListener("focusin", function () { stopped = true; });
      window.setInterval(function () {
        if (stopped || hovering || !visible || document.hidden) return;
        go(idx >= count - 1 ? 0 : idx + 1);
      }, Math.max(2000, ms));
    }
    sync();
  });

  // ---------- mobile navigation ----------
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) {
    ["touchstart", "pointerdown", "focus"].forEach(function (ev) { toggle.addEventListener(ev, function () { document.dispatchEvent(new Event("bk-warm-menu")); }, { once: true, passive: true }); });
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) { nav.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); toggle.focus(); }
    });
  }

  // ---------- mega menu: click and keyboard, and the mouse with a little patience ----------
  document.querySelectorAll(".nav__toggle").forEach(function (btn) {
    ["touchstart", "pointerdown"].forEach(function (ev) { btn.addEventListener(ev, function () { document.dispatchEvent(new Event("bk-warm-menu")); }, { once: true, passive: true }); });
    btn.addEventListener("click", function () {
      var li = btn.closest(".nav__item");
      var open = li.classList.toggle("is-open");
      if (!open) li.classList.remove("is-hover");
      li.classList.toggle("is-shut", !open); // keyboard focus on the arrow would otherwise keep the menu open
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
  // Opens shortly after the mouse has come to rest on the item and closes a moment after it has left, so passing by does not open it and
  // slipping over an edge does not close it.
  document.querySelectorAll(".nav__item--mega").forEach(function (li) {
    var timer = 0;
    li.addEventListener("focusout", function (e) { if (!li.contains(e.relatedTarget)) li.classList.remove("is-shut"); });
    li.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "touch") return;
      clearTimeout(timer); timer = setTimeout(function () { li.classList.remove("is-shut"); li.classList.add("is-hover"); }, 90);
    });
    li.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "touch") return;
      clearTimeout(timer);
      timer = setTimeout(function () { if (li.matches(":hover")) return; li.classList.remove("is-hover"); li.dispatchEvent(new Event("bk-menu-closed")); }, 350);
    });
  });
  // ---------- products menu: hovering a brand shows its ranges and models in the panel below ----------
  document.querySelectorAll(".mega--logos").forEach(function (mega) {
    var tiles = [].slice.call(mega.querySelectorAll(".logorow__item[data-panel]"));
    var panels = [].slice.call(mega.querySelectorAll(".mega__panel"));
    if (!tiles.length || !panels.length) return;
    var timer = 0, lastType = "mouse";
    var pointerNav = false;
    document.addEventListener("pointerdown", function () { pointerNav = true; }, true);
    document.addEventListener("keydown", function () { pointerNav = false; }, true);
    var host = mega.querySelector(".mega__panels");
    var small = window.matchMedia ? window.matchMedia("(max-width: 980px)") : { matches: false };
    // small screens: every panel sits directly under its manufacturer (an accordion); wide screens: one shared panel below the row
    function place() {
      tiles.forEach(function (tile) {
        var p = document.getElementById(tile.getAttribute("data-panel"));
        var li = tile.closest("li");
        if (!p || !li) return;
        if (small.matches) { if (p.parentNode !== li) li.appendChild(p); }
        else if (host && p.parentNode !== host) host.appendChild(p);
      });
    }
    place();
    if (small.addEventListener) small.addEventListener("change", function () { reset(); place(); });
    else if (small.addListener) small.addListener(function () { reset(); place(); });
    // "waiting for the pointer to settle" marker: the tile fills its bottom edge while the panel is about to switch,
    // and the open panel dims a little, so the pause reads as loading and not as a lag
    function clearPending() {
      tiles.forEach(function (t) { t.classList.remove("is-pending"); });
      mega.classList.remove("is-switching");
    }
    function show(tile) {
      clearPending();
      var id = tile.getAttribute("data-panel");
      tiles.forEach(function (t) { var on = t === tile; t.classList.toggle("is-on", on); t.setAttribute("aria-expanded", on ? "true" : "false"); });
      panels.forEach(function (p) { p.classList.toggle("is-on", p.id === id); });
      mega.classList.add("has-panel");
      // a description that is cut off can be read in full by pointing at it (or tabbing to it)
      var opened = document.getElementById(id), desc = opened && opened.querySelector(".mega__desc");
      if (desc && !desc.hasAttribute("data-checked")) {
        requestAnimationFrame(function () {
          desc.setAttribute("data-checked", "");
          if (desc.scrollHeight > desc.clientHeight + 1) { desc.setAttribute("data-cut", ""); desc.setAttribute("tabindex", "0"); }
        });
      }
    }
    // back to the plain row of logos when the menu is left or closed
    function reset() {
      clearTimeout(timer);
      clearPending();
      mega.classList.remove("has-panel");
      tiles.forEach(function (t) { t.classList.remove("is-on"); t.setAttribute("aria-expanded", "false"); });
      panels.forEach(function (p) { p.classList.remove("is-on"); });
    }
    // the small preview pictures load as soon as the menu is first touched, so they are ready when a brand is picked
    var warmed = false;
    function warm() {
      if (warmed) return;
      warmed = true;
      [].forEach.call(mega.querySelectorAll(".logorow img"), function (im) { im.loading = "eager"; if (im.decode) im.decode().catch(function () { /* paints when loaded */ }); });
      panels.forEach(function (p) {
        [].forEach.call(p.querySelectorAll("img"), function (im) {
          im.loading = "eager";
          // decoded now, so showing the panel later paints them at once
          if (im.decode) im.decode().catch(function () { /* not decodable yet: it will paint when loaded */ });
        });
      });
    }
    // on a wide screen they are fetched in a quiet moment after the page has loaded (small files, cached for every other page)
    var lowData = navigator.connection && (navigator.connection.saveData || /(^|-)2g$/.test(navigator.connection.effectiveType || ""));
    document.addEventListener("bk-warm-menu", warm); // the hamburger button was touched: the logos are needed next
    if (!lowData) {
      var later = function () { if (document.hidden) { document.addEventListener("visibilitychange", later, { once: true }); } else warm(); };
      var kick = function () { if (window.requestIdleCallback) window.requestIdleCallback(later, { timeout: 5000 }); else setTimeout(later, 2500); };
      if (document.readyState === "complete") kick(); else window.addEventListener("load", kick, { once: true });
    }
    var item = mega.closest(".nav__item");
    if (item) {
      ["pointerenter", "focusin", "touchstart"].forEach(function (ev) { item.addEventListener(ev, warm, { once: true, passive: true }); });
      // wide layout: leaving the menu folds the panel; in the narrow list the rows stay as the visitor left them
      item.addEventListener("bk-menu-closed", function () { if (!small.matches) reset(); });
      item.addEventListener("focusout", function (e) { if (!item.contains(e.relatedTarget)) reset(); });
      var tog = item.querySelector(".nav__toggle");
      if (tog) tog.addEventListener("click", reset);
    }
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") reset(); });
    document.addEventListener("click", function (e) { if (!e.target.closest(".nav__item--mega")) reset(); });
    tiles.forEach(function (tile, i) {
      tile.addEventListener("pointerdown", function (e) { lastType = e.pointerType || "mouse"; });
      // Switching brand waits until the pointer has settled on a tile: moving down from the logos to the panel
      // crosses other tiles on the way, and the panel must not flip to them. A bit longer once a panel is open.
      function arm(delay) {
        clearTimeout(timer);
        clearPending();
        if (!tile.classList.contains("is-on")) {
          tile.style.setProperty("--intent", delay + "ms");
          void tile.offsetWidth; // restart the fill animation
          tile.classList.add("is-pending");
          if (mega.classList.contains("has-panel")) mega.classList.add("is-switching");
        }
        timer = setTimeout(function () { show(tile); }, delay);
      }
      tile.addEventListener("pointerenter", function (e) {
        // in the narrow list a manufacturer unfolds on click (an unfolding row would move the next one under the pointer)
        if (e.pointerType === "touch" || small.matches) return;
        arm(mega.classList.contains("has-panel") ? 280 : 150);
      });
      tile.addEventListener("pointerleave", function () { clearTimeout(timer); tile.classList.remove("is-pending"); mega.classList.remove("is-switching"); });
      // keyboard focus previews the brand; a pointer press already decides by itself (click toggles)
      tile.addEventListener("focus", function () { if (!pointerNav) show(tile); });
      tile.addEventListener("click", function (e) {
        if (small.matches) {
          // phone: a tap unfolds / folds the manufacturer; the "view full range" button inside goes to its page
          e.preventDefault();
          // pin the list open: it may have been opened by hovering, and unfolding a row moves things under the pointer
          if (item) { item.classList.add("is-open"); var tg = item.querySelector(".nav__toggle"); if (tg) tg.setAttribute("aria-expanded", "true"); }
          if (tile.classList.contains("is-on")) reset();
          else {
            show(tile);
            var p = document.getElementById(tile.getAttribute("data-panel"));
            setTimeout(function () { if (p && p.scrollIntoView) p.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, 260);
          }
          return;
        }
        // wide screen with touch: the first tap previews the brand, the second one opens it
        if (lastType === "touch" && !tile.classList.contains("is-on")) { e.preventDefault(); show(tile); }
      });
      tile.addEventListener("keydown", function (e) {
        var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return;
        var n = tiles[i + d];
        if (n) { e.preventDefault(); n.focus(); }
      });
    });
  });

  // ---------- logo rows follow the mouse sideways ----------
  // A row of logos that is wider than its box scrolls to match the pointer, so the rest of the
  // logos can be reached without a scrollbar. Touch keeps native swiping.
  document.querySelectorAll("[data-scrub]").forEach(function (row) {
    var target = null, raf = 0;
    function step() {
      raf = 0;
      if (target === null) return;
      var d = target - row.scrollLeft;
      if (Math.abs(d) < 1) { row.scrollLeft = target; return; }
      row.scrollLeft += d * 0.14;
      raf = requestAnimationFrame(step);
    }
    row.addEventListener("pointermove", function (e) {
      if (e.pointerType && e.pointerType !== "mouse") return;
      var max = row.scrollWidth - row.clientWidth;
      if (max <= 2) return;
      var r = row.getBoundingClientRect();
      var x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      // the outer 15 % on each side reach the ends, the middle maps smoothly
      var p = x < 0.15 ? 0 : x > 0.85 ? 1 : (x - 0.15) / 0.7;
      target = p * max;
      if (!raf) raf = requestAnimationFrame(step);
    });
    row.addEventListener("pointerleave", function () { target = null; });
  });

  // ---------- call bar (phones): slides in while the banner scrolls away, back out when you return to the top ----------
  (function () {
    var bar = document.querySelector("[data-callbar]");
    if (!bar) return;
    var link = bar.querySelector(".callbar__link"), glow = bar.querySelector(".callbar__glow");
    var heroEl = document.querySelector(".hero");
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var cur = 0, tgt = 0, gx = 0.5, gxT = 0.5, raf = 0, lastY = window.pageYOffset || 0, settle = 0, started = false;
    bar.classList.add("is-live");
    // the bar is fully in when most of the banner has gone; pages without a banner use a short distance
    function distance() { return Math.max(180, (heroEl ? heroEl.offsetHeight : 0) * 0.65); }
    function frame() {
      raf = 0;
      cur += (tgt - cur) * (reduce ? 1 : 0.16);
      if (Math.abs(tgt - cur) < 0.003) cur = tgt;
      gx += (gxT - gx) * 0.1;
      bar.style.transform = "translate3d(0,calc(" + ((1 - cur) * 100).toFixed(2) + "% + " + ((1 - cur) * 1.6).toFixed(3) + "rem),0)";
      var w = bar.clientWidth || 360;
      glow.style.transform = "translate3d(" + Math.round(gx * w * 1.0 - w * 0.31) + "px,0,0)";
      var shown = cur > 0.01;
      bar.classList.toggle("is-shown", shown);
      var usable = cur > 0.4;
      link.tabIndex = usable ? 0 : -1;
      bar.setAttribute("aria-hidden", usable ? "false" : "true");
      if (cur !== tgt || Math.abs(gxT - gx) > 0.004) raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    function onScroll() {
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      var dy = y - lastY;
      lastY = y;
      // never further in than the banner position allows (it stays out while the top banner is in view)
      var cap = Math.min(1, Math.max(0, y / distance()));
      if (!started) { tgt = cap; started = true; }
      // then it follows the direction of travel wherever you are: down brings it in, up takes it out again at once
      else tgt = Math.min(cap, Math.max(0, tgt + dy / 70));
      // when scrolling stops it rests fully in or fully out, never half way
      clearTimeout(settle);
      settle = setTimeout(function () { tgt = tgt >= 0.5 ? cap : 0; kick(); }, 180);
      // scrolling also moves the embers a little, so the colour is never static
      var h = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      gxT = 0.15 + 0.7 * Math.min(1, y / h);
      kick();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    // the pointer / finger steers the glow
    window.addEventListener("pointermove", function (e) {
      gxT = Math.min(1, Math.max(0, e.clientX / Math.max(1, window.innerWidth)));
      kick();
    }, { passive: true });
    onScroll();
    frame();
  })();

  // ---------- banner: the picture follows the scroll for a while (slower than the page) ----------
  (function () {
    var hero = document.querySelector(".hero");
    var img = hero && hero.querySelector(".hero__img");
    if (!img || hero.classList.contains("hero--split") || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    hero.classList.add("hero--parallax");
    var raf = 0, MAX = 90;
    function update() {
      raf = 0;
      if (window.scrollY > hero.offsetTop + hero.offsetHeight + 200) return;
      img.style.setProperty("--py", Math.min(MAX, Math.max(0, window.scrollY) * 0.4) + "px");
    }
    window.addEventListener("scroll", function () { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    update();
  })();

  function closeMenus() {
    document.querySelectorAll(".nav__item.is-open, .nav__item.is-hover").forEach(function (li) {
      li.classList.remove("is-open", "is-hover");
      var b = li.querySelector(".nav__toggle"); if (b) b.setAttribute("aria-expanded", "false");
    });
    document.querySelectorAll("details.lang[open]").forEach(function (d) { d.removeAttribute("open"); });
  }
  document.addEventListener("click", function (e) {
    if (!e.target.closest(".nav__item--mega") && !e.target.closest("details.lang")) closeMenus();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    closeMenus();
    // focus inside the products menu keeps it open: fold it and put the focus back on its arrow
    var li = document.activeElement && document.activeElement.closest && document.activeElement.closest(".nav__item--mega");
    if (li) { li.classList.add("is-shut"); var b = li.querySelector(".nav__toggle"); if (b) b.focus({ preventScroll: true }); }
  });

  // ---------- header shadow once scrolled ----------
  var hdr = document.querySelector("[data-header]");
  if (hdr) {
    var onScroll = function () { hdr.classList.toggle("is-scrolled", window.scrollY > 8); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // ---------- video facade: iframe only after the visitor clicks ----------
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest(".video__play");
    if (!btn) return;
    var fig = btn.closest(".video");
    var id = fig && fig.getAttribute("data-yt");
    if (!id) return;
    var start = parseInt(fig.getAttribute("data-start") || "0", 10);
    var src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?autoplay=1&rel=0&playsinline=1" + (start ? "&start=" + start : "");
    var f = document.createElement("iframe");
    f.src = src;
    f.title = fig.getAttribute("data-title") || "Video";
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.setAttribute("allowfullscreen", "");
    f.referrerPolicy = "strict-origin-when-cross-origin";
    fig.textContent = "";
    fig.classList.add("is-playing");
    fig.appendChild(f);
    // fallback if the embedded player cannot render in this browser: plain link to the video
    var alt = document.createElement("a");
    alt.className = "video__yt";
    alt.href = "https://www.youtube.com/watch?v=" + encodeURIComponent(id) + (start ? "&t=" + start + "s" : "");
    alt.target = "_blank";
    alt.rel = "noopener";
    alt.textContent = fig.getAttribute("data-watch") || "YouTube";
    fig.insertAdjacentElement("afterend", alt);
  });

  // ---------- site search: the index is loaded when the search is opened and ranked in the browser ----------
  // Ranking works like a small search engine: every query word is matched against the title, the breadcrumb, the headings and the body
  // (exact word, same stem, beginning of a word, end of a compound such as "betongpump", or a slip of the finger), each field counts
  // for a different share (BM25 style, rare words count more than common ones), pages that hold every word come first, and a title that
  // is the query, starts with it or contains all of its words is lifted. The last word is also treated as a beginning (search as you type).
  var searchBtn = document.querySelector("[data-search-open]");
  var dlg, input, body, clearBtn, index, avgLen, vocab, suppliers, active = -1, hitEls = [];
  var LANG = (document.documentElement.lang || "sv").slice(0, 2).toLowerCase();
  var SUFFIX_LISTS = {
    sv: "ningarna ningar ningen ning arna erna orna ande ende heter het ene ar er or en et na ad at as a e s",
    en: "ations ation ings ing ers er ies es ed ly s",
    es: "aciones acion amientos amiento mente ores or es as os a o s"
  };
  SUFFIX_LISTS.no = SUFFIX_LISTS.nb = SUFFIX_LISTS.sv;
  // written the way fold() leaves a word: no diacritics (a Russian short i becomes a plain i)
  SUFFIX_LISTS.lt = "ymas ymai imas imai iais uose ose yse ams oms ius ai as is ys us a e i o u";
  SUFFIX_LISTS.lv = "ibas ibai ibu ibam ums umi umu iem am as es is us os u a e i s";
  SUFFIX_LISTS.et = "tega dega dele dest tele ssa sse ga ks st le lt de te id s l d t";
  SUFFIX_LISTS.ru = "ования ование ениях ениям ении ения ение ами ями ому ему ого его ых их ии ои ыи ая яя ое ее ые ие ов ев ам ям ах ях ом ем ую юю а я ы и у ю е о ь";
  var SUFFIXES = (SUFFIX_LISTS[LANG] || SUFFIX_LISTS.sv).split(" ").sort(function (a, b) { return b.length - a.length; });
  var STOP_LISTS = {
    sv: "och i for av pa med en ett att som till de det den", en: "the and of for to in a an on with", es: "de la el los las y en para con un una por"
  };
  STOP_LISTS.no = STOP_LISTS.nb = "og i for av pa med en et at som til de det den";
  STOP_LISTS.lt = "ir su is i kad yra ar nuo del per ne";
  STOP_LISTS.lv = "un ar no uz ir ka par lai pie";
  STOP_LISTS.et = "ja ning on ei et kui voi ka kus";
  STOP_LISTS.ru = "и в во не на с со по для от к из за что как это";
  var STOP = {};
  (STOP_LISTS[LANG] || STOP_LISTS.sv).split(" ").forEach(function (w) { STOP[w] = 1; });
  var FIELD_W = [10, 2.2, 4, 1]; // title, breadcrumb, headings, body

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fold(s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/æ/g, "ae").replace(/ø/g, "o").replace(/ß/g, "ss"); }
  function words(s) { return String(s).match(/[\p{L}\p{N}]+/gu) || []; }
  function stem(w) {
    if (w.length < 5) return w;
    for (var i = 0; i < SUFFIXES.length; i++) { var x = SUFFIXES[i]; if (w.length - x.length >= 4 && w.slice(-x.length) === x) return w.slice(0, -x.length); }
    return w;
  }
  // Damerau-Levenshtein distance (a swapped pair of letters counts once), given up as soon as it is above max
  function dist(a, b, max) {
    var la = a.length, lb = b.length, i, j;
    if (Math.abs(la - lb) > max) return max + 1;
    var p2 = null, p = [], c;
    for (j = 0; j <= lb; j++) p[j] = j;
    for (i = 1; i <= la; i++) {
      c = [i];
      var low = i;
      for (j = 1; j <= lb; j++) {
        var v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
        if (p2 && i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) v = Math.min(v, p2[j - 2] + 1);
        c[j] = v;
        if (v < low) low = v;
      }
      if (low > max) return max + 1;
      p2 = p; p = c;
    }
    return p[lb];
  }
  // how well a document word (folded, with its stem) answers a query word: 0 = not at all, 1 = the same word
  function match(t, tok, ts) {
    if (tok === t.q) return 1;
    var ql = t.q.length;
    if (t.s.length >= 4 && ts === t.s) return 0.9;
    if (tok.indexOf(t.q) === 0 && (t.last ? ql >= 2 : ql >= 3)) return t.last ? 0.85 : 0.7;
    if (t.s.length >= 4 && tok.indexOf(t.s) === 0) return 0.7;
    if (ql >= 4 && tok.indexOf(t.q) > 0) return 0.5;
    if (ql >= 5) { var m = ql >= 9 ? 2 : 1; if (dist(t.q, tok, m) <= m) return 0.45; }
    return 0;
  }
  function field(text) {
    var toks = words(text), m = Object.create(null);
    toks.forEach(function (o) {
      var f = fold(o), e = m[f];
      if (e) e.c++; else { m[f] = { c: 1, s: stem(f) }; if (!vocab[f]) vocab[f] = { w: o.toLowerCase(), df: 0 }; }
    });
    return { m: m, n: toks.length };
  }
  function prepare(data) {
    vocab = Object.create(null);
    var sum = [0, 0, 0, 0];
    data.forEach(function (d) {
      d.f = [field(d.t), field(d.c || ""), field(d.h || ""), field(d.x || "")];
      d.tf = fold(d.t); d.xf = fold(d.t + " " + (d.h || "") + " " + (d.x || ""));
      d.f.forEach(function (f, i) { sum[i] += f.n; });
      var seen = Object.create(null);
      d.f.forEach(function (f) { Object.keys(f.m).forEach(function (k) { if (!seen[k]) { seen[k] = 1; vocab[k].df++; } }); });
    });
    avgLen = sum.map(function (s) { return Math.max(1, s / Math.max(1, data.length)); });
    suppliers = data.filter(function (d) { return d.w === 1.25; }).sort(function (a, b) { return a.t.localeCompare(b.t); });
    return data;
  }
  function parse(q) {
    var terms = words(q).map(function (o) { var f = fold(o); return { q: f, s: stem(f) }; });
    if (terms.length > 1) { var kept = terms.filter(function (t) { return !STOP[t.q]; }); if (kept.length) terms = kept; }
    if (terms.length) terms[terms.length - 1].last = true;
    return terms;
  }
  function rank(terms, qf) {
    var N = index.length, rows = [], df = terms.map(function () { return 0; });
    index.forEach(function (d) {
      var tf = terms.map(function (t) {
        var sum = 0;
        for (var i = 0; i < 4; i++) {
          var fld = d.f[i], part = 0, norm = i === 3 ? 0.4 + 0.6 * (fld.n / avgLen[3]) : 1;
          for (var k in fld.m) { var e = fld.m[k], w = match(t, k, e.s); if (w) part += w * Math.min(e.c, 4); }
          sum += FIELD_W[i] * part / norm;
        }
        return sum;
      });
      var covered = 0;
      tf.forEach(function (v, i) { if (v > 0) { covered++; df[i]++; } });
      if (covered) rows.push({ d: d, tf: tf, covered: covered });
    });
    var idf = df.map(function (n) { return Math.log(1 + (N - n + 0.5) / (n + 0.5)); });
    var all = rows.filter(function (r) { return r.covered === terms.length; });
    if (all.length) rows = all; else rows = rows.filter(function (r) { return r.covered >= Math.ceil(terms.length / 2); });
    rows.forEach(function (r) {
      var s = 0;
      r.tf.forEach(function (v, i) { s += idf[i] * v / (v + 1.2); });
      s *= Math.pow(r.covered / terms.length, 2);
      var tt = r.d.tf;
      if (tt === qf) s *= 3; else if (tt.indexOf(qf) === 0) s *= 1.8;
      else if (terms.length > 1 && terms.every(function (t) { return Object.keys(r.d.f[0].m).some(function (k) { return match(t, k, r.d.f[0].m[k].s) >= 0.7; }); })) s *= 1.5;
      if (terms.length > 1 && r.d.xf.indexOf(qf) >= 0) s *= 1.25;
      r.s = s * (r.d.w || 1);
    });
    rows.sort(function (a, b) { return b.s - a.s || a.d.t.length - b.d.t.length; });
    return rows;
  }
  // one piece of text with the words that answered the query marked
  function mark(text, terms) {
    var out = "", last = 0, re = /[\p{L}\p{N}]+/gu, m;
    while ((m = re.exec(text))) {
      var f = fold(m[0]), s = stem(f), hit = false;
      for (var i = 0; i < terms.length && !hit; i++) hit = match(terms[i], f, s) >= 0.5;
      out += esc(text.slice(last, m.index)) + (hit ? "<mark>" + esc(m[0]) + "</mark>" : esc(m[0]));
      last = m.index + m[0].length;
    }
    return out + esc(text.slice(last));
  }
  // the stretch of the page text (about 24 words) that holds most of the query words
  function snippet(text, terms) {
    var re = /[\p{L}\p{N}]+/gu, m, toks = [];
    while ((m = re.exec(text))) {
      var f = fold(m[0]), s = stem(f), which = -1;
      for (var i = 0; i < terms.length; i++) if (match(terms[i], f, s) >= 0.5) { which = i; break; }
      toks.push({ a: m.index, b: m.index + m[0].length, t: which });
    }
    var W = 24, best = 0, bestScore = -1;
    for (var st = 0; st < Math.max(1, toks.length - W + 1); st++) {
      var seen = {}, n = 0, sc = 0;
      for (var j = st; j < Math.min(toks.length, st + W); j++) if (toks[j].t >= 0) { sc += 1; if (!seen[toks[j].t]) { seen[toks[j].t] = 1; n++; } }
      sc = n * 10 + sc;
      if (sc > bestScore) { bestScore = sc; best = st; }
    }
    if (!toks.length) return "";
    var from = bestScore > 0 ? Math.max(0, best - 3) : 0, to = Math.min(toks.length, from + W);
    var seg = text.slice(toks[from].a, toks[to - 1].b);
    return (from > 0 ? "… " : "") + mark(seg, terms) + (to < toks.length ? " …" : "");
  }
  function suggest(terms) {
    // closest word on the site for each query word, for "did you mean"
    var out = [], changed = false;
    terms.forEach(function (t) {
      var best = null, bd = 99, bdf = 0;
      if (t.q.length >= 4) for (var k in vocab) {
        if (Math.abs(k.length - t.q.length) > 2) continue;
        var d = dist(t.q, k, 2);
        if (d > 0 && d <= 2 && (d < bd || (d === bd && vocab[k].df > bdf))) { best = k; bd = d; bdf = vocab[k].df; }
      }
      if (best && !(vocab[t.q])) { out.push(vocab[best].w); changed = true; } else out.push(vocab[t.q] ? vocab[t.q].w : t.q);
    });
    return changed ? out.join(" ") : "";
  }

  function build() {
    dlg = document.createElement("dialog");
    dlg.className = "search";
    dlg.setAttribute("aria-label", ui.search || "Sök");
    dlg.innerHTML = '<div class="search__bar"><svg class="search__icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
      '<input class="search__input" type="search" role="combobox" aria-expanded="false" aria-controls="search-list" aria-autocomplete="list" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="' + esc(ui.searchPlaceholder || "Sök…") + '" aria-label="' + esc(ui.search || "Sök") + '">' +
      '<button class="search__clear" type="button" hidden aria-label="' + esc(ui.searchClear || "Rensa") + '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<button class="search__close" type="button"><span>' + esc(ui.searchClose || "Stäng") + '</span><kbd>Esc</kbd></button></div>' +
      '<div class="search__body" id="search-list"></div>' +
      '<div class="search__foot" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> ' + esc(ui.searchNav || "bläddra") + '</span><span><kbd>Enter</kbd> ' + esc(ui.searchOpen || "öppna") + '</span><span><kbd>Esc</kbd> ' + esc(ui.searchClose || "Stäng").toLowerCase() + '</span></div>';
    document.body.appendChild(dlg);
    input = dlg.querySelector(".search__input");
    body = dlg.querySelector(".search__body");
    clearBtn = dlg.querySelector(".search__clear");
    dlg.querySelector(".search__close").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    clearBtn.addEventListener("click", function () { input.value = ""; run(); input.focus(); });
    input.addEventListener("input", run);
    body.addEventListener("click", function (e) {
      var s = e.target.closest && e.target.closest("[data-q]");
      if (s) { input.value = s.getAttribute("data-q"); run(); input.focus(); }
    });
    input.addEventListener("keydown", function (e) {
      // a search field clears itself on the first Escape; here Escape closes, as the button says
      if (e.key === "Escape") { e.preventDefault(); dlg.close(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!hitEls.length) return;
        e.preventDefault();
        setActive(active + (e.key === "ArrowDown" ? 1 : -1));
      } else if (e.key === "Enter") {
        var el = hitEls[active >= 0 ? active : 0];
        if (el) { e.preventDefault(); el.querySelector("a").click(); }
      }
    });
  }
  function setActive(i) {
    if (!hitEls.length) return;
    active = (i + hitEls.length) % hitEls.length;
    hitEls.forEach(function (el, n) { el.classList.toggle("is-active", n === active); el.setAttribute("aria-selected", n === active ? "true" : "false"); });
    input.setAttribute("aria-activedescendant", hitEls[active].id);
    hitEls[active].scrollIntoView({ block: "nearest" });
  }
  function chips(label) {
    return suppliers && suppliers.length
      ? '<div class="search__suppliers"><p class="search__label">' + esc(label) + '</p><ul class="search__chips">' + suppliers.map(function (s) { return '<li><a href="' + esc(s.u) + '">' + esc(s.t) + "</a></li>"; }).join("") + "</ul></div>"
      : "";
  }
  function run() {
    var raw = input.value.trim();
    clearBtn.hidden = !input.value;
    hitEls = []; active = -1;
    input.removeAttribute("aria-activedescendant");
    if (!index) { body.innerHTML = '<p class="search__none">' + esc(ui.loading || "…") + "</p>"; return; }
    var terms = raw.length >= 2 ? parse(raw) : [];
    if (!terms.length) { input.setAttribute("aria-expanded", "false"); body.innerHTML = chips(ui.searchSuppliers || "Leverantörer"); return; }
    var qf = terms.map(function (t) { return t.q; }).join(" ");
    var rows = rank(terms, qf);
    input.setAttribute("aria-expanded", rows.length ? "true" : "false");
    if (!rows.length) {
      var dym = suggest(terms);
      body.innerHTML = '<p class="search__none">' + esc((ui.searchNone || "Inga träffar.").replace(/\.$/, "")) + " “" + esc(raw) + "”.</p>" +
        (dym ? '<p class="search__dym">' + esc(ui.searchDym || "Menade du") + ' <button type="button" data-q="' + esc(dym) + '">' + esc(dym) + "</button>?</p>" : "") + chips(ui.searchBrowse || "Bläddra bland leverantörer");
      return;
    }
    var shown = rows.slice(0, 10);
    body.innerHTML = '<p class="search__meta" aria-live="polite">' + esc((rows.length === 1 ? ui.searchHit || "{n} träff" : ui.searchHits || "{n} träffar").replace("{n}", rows.length)) + '</p><ul class="search__results" role="listbox">' +
      shown.map(function (r, n) {
        var d = r.d, snip = snippet(d.x || "", terms);
        return '<li class="search__item" role="option" id="sr-' + n + '" aria-selected="false"><a href="' + esc(d.u) + '">' +
          '<span class="search__thumb">' + (d.i ? '<img src="' + esc(d.i) + '" alt="" width="64" height="64" loading="lazy">' : '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/></svg>') + "</span>" +
          '<span class="search__txt"><strong>' + mark(d.t, terms) + "</strong>" + (d.c ? '<span class="search__crumb">' + esc(d.c) + "</span>" : "") + (snip ? '<span class="search__snip">' + snip + "</span>" : "") + "</span></a></li>";
      }).join("") + "</ul>";
    hitEls = [].slice.call(body.querySelectorAll(".search__item"));
    hitEls.forEach(function (el, n) { el.addEventListener("mousemove", function () { if (active !== n) { active = n; hitEls.forEach(function (x, k) { x.classList.toggle("is-active", k === n); x.setAttribute("aria-selected", k === n ? "true" : "false"); }); } }); });
    setActive(0);
  }
  // the index is fetched once, whoever asks first (the search window, or the field of the products page)
  var indexWaiting = null;
  function loadIndex(done, fail) {
    if (index) { if (done) done(); return; }
    if (indexWaiting) { indexWaiting.push(done); return; }
    indexWaiting = [done];
    fetch(cfg.searchIndex || "/search-index.json").then(function (r) { return r.json(); }).then(function (j) {
      index = prepare(j);
      var w = indexWaiting; indexWaiting = null;
      w.forEach(function (f) { if (f) f(); });
    }).catch(function () { indexWaiting = null; if (fail) fail(); });
  }
  function openSearch() {
    if (!dlg) build();
    loadIndex(run, function () { body.innerHTML = '<p class="search__none">' + esc(ui.searchNone || "Inga träffar.") + "</p>"; });
    if (!dlg.open) dlg.showModal();
    run();
    input.focus();
    input.select();
  }
  if (searchBtn) {
    searchBtn.addEventListener("click", openSearch);
    // "/" and Ctrl/Cmd+K open the search from anywhere on the page
    document.addEventListener("keydown", function (e) {
      var t = e.target, typing = t && (/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable);
      if ((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K"))) { e.preventDefault(); openSearch(); }
    });
  }

  // ---------- pictures with an effect: x-ray lens and labelled dots ----------
  [].forEach.call(document.querySelectorAll("[data-fx]"), function (box) {
    // lines are drawn in the picture's own pixels: --fxk (picture width / shown width) keeps them as thick on a phone as on a desktop screen
    var pw = Number(box.getAttribute("data-w")) || 0;
    function fxk() { if (pw && box.clientWidth) box.style.setProperty("--fxk", (pw / box.clientWidth).toFixed(3)); }
    fxk();
    if (window.ResizeObserver) new ResizeObserver(fxk).observe(box); else window.addEventListener("resize", fxk);
    var a = (box.getAttribute("data-area") || "").split(",").map(Number);
    if (box.querySelector(".fx__over") && a.length === 4) {
      // the cutaway shows through a round lens that follows the pointer, while the pointer is over the part of the picture that has one
      function place(e) {
        var r = box.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, fx = px / r.width * 100, fy = py / r.height * 100;
        var hit = fx >= a[0] && fx <= a[0] + a[2] && fy >= a[1] && fy <= a[1] + a[3];
        box.style.setProperty("--fx-x", px + "px"); box.style.setProperty("--fx-y", py + "px"); box.style.setProperty("--fx-r", Math.round(r.width * 0.2) + "px");
        box.classList.toggle("is-lens", hit);
        return hit;
      }
      box.addEventListener("pointermove", function (e) { if (e.pointerType === "touch") return; place(e); });
      box.addEventListener("pointerleave", function () { box.classList.remove("is-lens"); });
      // touch: a tap on the pump shows the whole cutaway, another tap puts it away
      box.addEventListener("click", function (e) { if (e.pointerType === "mouse" || !e.pointerType && e.detail === 0) return; if (place(e) || box.classList.contains("is-full")) box.classList.toggle("is-full"); box.classList.remove("is-lens"); });
    }
    var cs = [].slice.call(box.querySelectorAll(".fx__c"));
    cs.forEach(function (c) {
      c.querySelector(".fx__dot").addEventListener("click", function (e) {
        e.stopPropagation();
        var on = c.classList.contains("is-open");
        cs.forEach(function (x) { x.classList.remove("is-open"); });
        if (!on) c.classList.add("is-open");
      });
    });
    if (cs.length) document.addEventListener("click", function () { cs.forEach(function (x) { x.classList.remove("is-open"); }); });
  });

  // ---------- products page: machines / material filter ----------
  // Both groups are in the page for search engines and without scripts; the buttons only hide a group. One group always stays on:
  // pressing the only group that is on swaps to the other one (the first slides out, the next slides in).
  [].forEach.call(document.querySelectorAll(".pfilter"), function (bar) {
    var btns = [].slice.call(bar.querySelectorAll(".pfilter__btn")), groups = {}, on = {};
    [].forEach.call(document.querySelectorAll(".pgroup"), function (g) { groups[g.getAttribute("data-g")] = g; });
    btns.forEach(function (b) { on[b.getAttribute("data-g")] = true; });
    // the banner picture of the side that is not selected turns grey
    var banner = document.querySelector(".hero--split");
    function setBanner() {
      if (!banner) return;
      var shown = btns.filter(function (b) { return on[b.getAttribute("data-g")]; });
      banner.setAttribute("data-show", shown.length === 1 ? shown[0].getAttribute("data-g") : "both");
    }
    function paint(keepUrl) {
      btns.forEach(function (b) {
        var k = b.getAttribute("data-g");
        b.setAttribute("aria-pressed", on[k] ? "true" : "false");
        if (groups[k]) groups[k].hidden = !on[k];
      });
      var only = btns.filter(function (b) { return on[b.getAttribute("data-g")]; });
      setBanner();
      if (!keepUrl) try { history.replaceState(null, "", only.length === 1 ? "#" + groups[only[0].getAttribute("data-g")].id : location.pathname + location.search); } catch (e) { /* ignore */ }
    }
    var swapping = false, reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    function swapTo(from, to, dir) {
      var a = groups[from], b = groups[to];
      if (!a || !b) return;
      swapping = true;
      on[from] = false; on[to] = true;
      setBanner();
      btns.forEach(function (x) { var k = x.getAttribute("data-g"); x.setAttribute("aria-pressed", on[k] ? "true" : "false"); });
      try { history.replaceState(null, "", "#" + b.id); } catch (e) { /* ignore */ }
      if (reduce) { a.hidden = true; b.hidden = false; swapping = false; return; }
      a.classList.add("is-out-" + dir);
      setTimeout(function () {
        a.hidden = true; a.classList.remove("is-out-" + dir);
        b.classList.add("is-pre-" + dir); b.hidden = false;
        void b.offsetWidth; // the start position is painted before it moves
        b.classList.remove("is-pre-" + dir); b.classList.add("is-in");
        setTimeout(function () { b.classList.remove("is-in"); swapping = false; }, 340);
      }, 190);
    }
    btns.forEach(function (b, i) {
      b.addEventListener("click", function () {
        if (swapping) return;
        var k = b.getAttribute("data-g"), live = btns.filter(function (x) { return on[x.getAttribute("data-g")]; }).length;
        if (on[k] && live === 1 && btns.length > 1) { // the last group does not go away: the other one takes its place
          var j = (i + 1) % btns.length;
          swapTo(k, btns[j].getAttribute("data-g"), j > i ? "l" : "r");
          return;
        }
        on[k] = !on[k];
        paint();
      });
    });
    var h = location.hash.slice(1);
    btns.forEach(function (b) { var k = b.getAttribute("data-g"); if (groups[k] && groups[k].id === h) btns.forEach(function (x) { on[x.getAttribute("data-g")] = x === b; }); });
    paint(true);
  });

  // ---------- products page: search among the suppliers ----------
  // Type a few letters and only the suppliers that fit stay, best fit first. The ranking is the one of the site search: every page of
  // a supplier (its models, texts, headings) counts towards the supplier's own card. Without the index (still loading) the card text is used.
  [].forEach.call(document.querySelectorAll(".psearch"), function (box) {
    var inp = box.querySelector(".psearch__input"), clr = box.querySelector(".psearch__clear");
    var none = document.querySelector(".psearch__none"), root = document.querySelector(".page-body");
    var cards = [].slice.call(document.querySelectorAll(".page-body .cards > .card")).map(function (li, i) {
      var a = li.querySelector(".card__link"), m = a && /\/produkter\/([^\/?#]+)/.exec(a.getAttribute("href") || "");
      li._i = i; li._brand = m ? m[1] : ""; li._text = fold(li.textContent || "");
      return li;
    });
    function restore() {
      cards.slice().sort(function (a, b) { return a._i - b._i; }).forEach(function (li) { li.hidden = false; li.parentNode.appendChild(li); });
      [].forEach.call(document.querySelectorAll(".pgroup"), function (g) { g.classList.remove("is-empty"); });
      if (none) none.hidden = true;
      root.classList.remove("is-searching");
    }
    function update() {
      var q = inp.value.trim();
      clr.hidden = !inp.value;
      var terms = q.length >= 2 ? parse(q) : [];
      if (!terms.length) { restore(); return; }
      var score = {};
      if (index) {
        rank(terms, terms.map(function (t) { return t.q; }).join(" ")).forEach(function (r) {
          var m = /\/produkter\/([^\/?#]+)/.exec(r.d.u || ""); if (!m) return;
          var o = score[m[1]] || (score[m[1]] = { max: 0, sum: 0 });
          o.max = Math.max(o.max, r.s); o.sum += r.s;
        });
      } else loadIndex(update);
      var any = 0;
      cards.forEach(function (li) {
        var sc = 0;
        if (index) { var o = score[li._brand]; sc = o ? o.max + 0.2 * (o.sum - o.max) : 0; }
        else sc = terms.every(function (t) { return li._text.indexOf(t.q) >= 0; }) ? 1 : 0;
        li._s = sc; li.hidden = !sc; if (sc) any++;
      });
      cards.slice().sort(function (a, b) { return b._s - a._s || a._i - b._i; }).forEach(function (li) { li.parentNode.appendChild(li); });
      [].forEach.call(document.querySelectorAll(".pgroup"), function (g) { g.classList.toggle("is-empty", !g.querySelector(".card:not([hidden])")); });
      root.classList.add("is-searching");
      if (none) { none.hidden = any > 0; none.textContent = (none.getAttribute("data-tpl") || "").replace("{q}", q); }
    }
    inp.addEventListener("focus", function () { loadIndex(null); }, { once: true });
    inp.addEventListener("input", update);
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && inp.value) { inp.value = ""; update(); e.preventDefault(); }
      else if (e.key === "Enter" && inp.value.trim()) {
        var first = cards.filter(function (li) { return !li.hidden; }).sort(function (a, b) { return b._s - a._s; })[0];
        var a = first && first.querySelector(".card__link");
        if (a) { e.preventDefault(); a.click(); }
      }
    });
    clr.addEventListener("click", function () { inp.value = ""; update(); inp.focus(); });
  });

  // ---------- finder: choosing a product family shows its models and brochures ----------
  [].forEach.call(document.querySelectorAll("[data-finder]"), function (box) {
    var cards = [].slice.call(box.querySelectorAll(".finder__card")), panels = [].slice.call(box.querySelectorAll(".finder__panel")), hint = box.querySelector(".finder__hint");
    if (!cards.length) return;
    function show(id, scroll) {
      var found = false;
      cards.forEach(function (c) { var on = c.getAttribute("href") === "#" + id; if (on) found = true; c.classList.toggle("is-on", on); if (on) c.setAttribute("aria-current", "true"); else c.removeAttribute("aria-current"); });
      panels.forEach(function (p) { p.classList.toggle("is-on", p.id === id); });
      if (hint) hint.hidden = found;
      if (found && scroll) { var p = document.getElementById(id); if (p && p.scrollIntoView) p.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" }); }
      if (found) { try { history.replaceState(null, "", "#" + id); } catch (e) { /* ignore */ } }
    }
    cards.forEach(function (c) { c.addEventListener("click", function (e) { e.preventDefault(); show(c.getAttribute("href").slice(1), true); }); });
    var h = (location.hash || "").slice(1);
    show(h, false);
    if (hint && !h) hint.hidden = false;
  });

  // ---------- before / after pictures: drag anywhere on the picture (mouse, finger or pen); vertical swipes still scroll the page ----------
  // A mouse or pen puts the divider where it is pressed; a finger moves it relative to where the divider was, and only once the
  // swipe is clearly sideways, so scrolling past the picture never nudges it. The hidden range input mirrors the value for the keyboard.
  [].forEach.call(document.querySelectorAll("[data-cmp]"), function (fig) {
    var stage = fig.querySelector(".cmp__stage"), input = fig.querySelector(".cmp__range"), raf = 0, stopped = false;
    if (!stage || !input) return;
    var p = 50;
    function set(v) {
      p = Math.max(0, Math.min(100, v)); stage.style.setProperty("--p", p + "%"); input.value = String(p);
      fig.classList.toggle("is-hide-l", p < 26); fig.classList.toggle("is-hide-r", p > 74); // a label gives way when the divider gets close to it
    }
    function stop() { stopped = true; cancelAnimationFrame(raf); }
    var down = null;
    stage.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      stop();
      var r = stage.getBoundingClientRect();
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, p: p, w: r.width, left: r.left, touch: e.pointerType === "touch", on: false };
      if (!down.touch) { down.on = true; set(((e.clientX - r.left) / r.width) * 100); fig.classList.add("is-drag"); try { stage.setPointerCapture(e.pointerId); } catch (x) { /* older browsers */ } }
    });
    stage.addEventListener("pointermove", function (e) {
      if (!down || e.pointerId !== down.id) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.on) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
        down.on = true; down.x = e.clientX; fig.classList.add("is-drag"); try { stage.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
        return;
      }
      set(down.touch ? down.p + ((e.clientX - down.x) / down.w) * 100 : ((e.clientX - down.left) / down.w) * 100);
    });
    function end(e) { if (down && e.pointerId === down.id) { down = null; fig.classList.remove("is-drag"); } }
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    stage.addEventListener("lostpointercapture", end);
    input.addEventListener("input", function () { stop(); set(Number(input.value)); });
    input.addEventListener("keydown", stop, { passive: true });
    set(50);
    // a short nudge the first time the picture comes into view shows that it moves
    if ("IntersectionObserver" in window && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      var io = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return;
        io.disconnect();
        var t0 = 0, DUR = 2200;
        (function frame(t) {
          if (stopped) return;
          if (!t0) t0 = t;
          var q = Math.min(1, (t - t0) / DUR);
          set(q < 1 ? 50 + 22 * Math.sin(q * 2 * Math.PI) * (1 - q * 0.4) : 50);
          if (q < 1) raf = requestAnimationFrame(frame);
        })(performance.now());
      }, { threshold: 0.7 });
      io.observe(stage);
    }
  });

  // ---------- quote band: the underline under the product name starts when the band is mostly in view ----------
  [].forEach.call(document.querySelectorAll(".cta"), function (band) {
    if (!band.querySelector(".cta__name") || !("IntersectionObserver" in window)) { band.classList.add("is-seen"); return; }
    var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); setTimeout(function () { band.classList.add("is-seen"); }, 350); } }, { threshold: 0.6 });
    io.observe(band);
  });

  // ---------- start page: the little arrow under the banner scrolls to the content and fades out once the page moves ----------
  (function () {
    var cue = document.querySelector(".hero__scroll"), target = document.getElementById("start");
    if (!cue) return;
    function fade() { cue.classList.toggle("is-gone", (window.pageYOffset || document.documentElement.scrollTop) > 40); }
    window.addEventListener("scroll", fade, { passive: true });
    fade();
    cue.addEventListener("click", function (e) {
      if (!target || !target.scrollIntoView || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  })();

  // ---------- range chart with a slider: marks the chosen size and lists the models that fit ----------
  [].forEach.call(document.querySelectorAll("[data-rc=selector]"), function (box) {
    var input = box.querySelector("input[type=range]"), out = box.querySelector(".rc__out"), res = box.querySelector(".rc__result"), marker = box.querySelector(".rc__marker");
    var rows = [].slice.call(box.querySelectorAll(".rc__row")), top = Number(box.getAttribute("data-top")) || 100, unit = res.getAttribute("data-unit") || "mm";
    var slider = box.querySelector(".rc__slider");
    // the data table rows and model tiles on this page that belong to the models in the chart follow the slider as well
    function keyOf(s) { return String(s || "").replace(/\s+/g, " ").trim().toUpperCase(); }
    var known = {}, echo = [];
    rows.forEach(function (r) { known[keyOf(r.querySelector(".rc__label").textContent)] = 1; });
    [].forEach.call(document.querySelectorAll("main .table-wrap tbody tr"), function (tr) { var th = tr.querySelector("th"), k = th && keyOf(th.textContent); if (k && known[k]) echo.push({ el: tr, key: k }); });
    [].forEach.call(document.querySelectorAll("main .module, main .card"), function (m) { var t = m.querySelector(".module__title, .card__title"), k = t && keyOf(t.textContent); if (k && known[k]) echo.push({ el: m, key: k }); });
    // the masts under the chart light up for the machines that cover the chosen size
    var masts = [].slice.call(box.querySelectorAll(".rc__mast")), mbox = box.querySelector("[data-masts]"), mhint = mbox && mbox.querySelector(".rc__mhint");
    function lightMasts(fits) {
      if (!mbox) return;
      var any = false;
      masts.forEach(function (m) {
        var take = (m.getAttribute("data-for") || "").split(" "), hit = fits.filter(function (f) { return take.indexOf(keyOf(f)) >= 0 || take.indexOf(f) >= 0; });
        var on = hit.length > 0; if (on) any = true;
        m.classList.toggle("is-rec", on); m.classList.toggle("is-dim", fits.length > 0 && !on);
        var line = m.querySelector(".rc__mfor"); if (line) line.textContent = on ? (mbox.getAttribute("data-for-label") || "") + " " + hit.join(", ") : "";
      });
      if (mhint) mhint.textContent = !fits.length ? mbox.getAttribute("data-hint") : any ? mbox.getAttribute("data-more") + " " + fits.join(", ") : mbox.getAttribute("data-none");
    }
    // the sentence under the slider is different for every size; the box keeps the height of the longest one
    // (measured per screen width), so nothing below it moves while the slider is dragged
    function sentenceFor(v) {
      var fits = rows.filter(function (r) { return v >= Number(r.getAttribute("data-min")) && v <= Number(r.getAttribute("data-max")); }).map(function (r) { return r.querySelector(".rc__label").textContent; });
      return fits.length ? res.getAttribute("data-fits") + ": " + fits.join(", ") : res.getAttribute("data-none");
    }
    function reserve() {
      var keep = res.textContent, seen = {}, tallest = 0, min = Number(input.min), max = Number(input.max), stp = Number(input.step) || 1;
      res.style.minHeight = "0";
      for (var v = min; v <= max; v += stp) {
        var t = sentenceFor(v);
        if (seen[t]) continue;
        seen[t] = 1; res.textContent = t;
        tallest = Math.max(tallest, Math.ceil(res.getBoundingClientRect().height));
      }
      res.textContent = keep;
      res.style.minHeight = tallest + "px";
    }
    function sync() {
      var v = Number(input.value), fits = [], fitKeys = {};
      box.style.setProperty("--pos", String(v / top));
      slider.style.setProperty("--hp", String((v - Number(input.min)) / Math.max(1, Number(input.max) - Number(input.min))));
      out.textContent = v + " " + unit;
      rows.forEach(function (r) {
        var ok = v >= Number(r.getAttribute("data-min")) && v <= Number(r.getAttribute("data-max"));
        r.classList.toggle("is-in", ok); r.classList.toggle("is-out", !ok);
        if (ok) { fits.push(r.querySelector(".rc__label").textContent); fitKeys[keyOf(r.querySelector(".rc__label").textContent)] = 1; }
      });
      echo.forEach(function (x) { var on = !!fitKeys[x.key]; x.el.classList.toggle("is-fit", fits.length > 0 && on); x.el.classList.toggle("is-dim", fits.length > 0 && !on); });
      res.textContent = fits.length ? res.getAttribute("data-fits") + ": " + fits.join(", ") : res.getAttribute("data-none");
      lightMasts(fits);
    }
    // the finger: shown once, when the chart comes into view; any touch of the slider ends it
    // shown once, then remembered in this browser for a week (only the time it was last shown, nothing about the person), so a reload
    // or another chart does not repeat it but a returning visitor gets the reminder again; a visitor who reaches for the slider first
    // never gets it. Adding ?hint=1 to the address shows it regardless (handy for checking it).
    var HINT_KEY = "bk_rc_hint", WEEK = 7 * 864e5, stopped = false, raf = 0, forced = /[?&]hint=1(&|$)/.test(location.search);
    function seen() { if (forced) return false; try { var t = Number(sessionStorage.getItem(HINT_KEY)); return t > 1e12 && Date.now() - t < WEEK; } catch (e) { return false; } }
    function mark() { try { sessionStorage.setItem(HINT_KEY, String(Date.now())); } catch (e) { /* private mode: the hint may show again, nothing breaks */ } }
    function stopHint() { mark(); if (stopped) return; stopped = true; cancelAnimationFrame(raf); slider.classList.remove("is-demo"); }
    if (seen()) stopped = true;
    // the finger really moves the dial: out to the right and back, twice, then the slider is left where it started
    function demo() {
      var min = Number(input.min), max = Number(input.max), stp = Number(input.step) || 1, start = Number(input.value), span = (max - min) * 0.3, t0 = 0, CYCLE = 2600, N = 2, LEAD = 500;
      slider.classList.add("is-demo");
      function frame(t) {
        if (stopped) return;
        if (!t0) t0 = t;
        var el = t - t0 - LEAD;
        if (el >= CYCLE * N) { input.value = start; sync(); stopped = true; slider.classList.remove("is-demo"); return; }
        var p = el < 0 ? 0 : (el % CYCLE) / CYCLE;
        var e = p < 0.12 ? 0 : (1 - Math.cos(((p - 0.12) / 0.88) * 2 * Math.PI)) / 2;
        input.value = String(Math.round((start + span * e) / stp) * stp);
        sync();
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    }
    input.addEventListener("input", function () { stopHint(); sync(); if (window.bkHole) window.bkHole.set(Number(input.value)); });
    ["pointerenter", "pointerdown", "keydown", "touchstart", "focus"].forEach(function (ev) { box.querySelector(".rc__pick").addEventListener(ev, stopHint, { passive: true, capture: true }); });
    sync();
    reserve();
    var rw = 0, rt = 0;
    window.addEventListener("resize", function () { if (window.innerWidth === rw) return; rw = window.innerWidth; clearTimeout(rt); rt = setTimeout(reserve, 150); });
    rw = window.innerWidth;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(reserve);
    if (!stopped && "IntersectionObserver" in window && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); if (!stopped) { mark(); demo(); } } }, { threshold: 0.6 });
      io.observe(slider);
    }
  });

  // ---------- performance charts: switch curves on and off, read the values at any pressure ----------
  [].forEach.call(document.querySelectorAll("[data-pc]"), function (box) {
    var node = box.querySelector(".pc__data"), svg = box.querySelector(".pc__svg"), read = box.querySelector(".pc__read");
    if (!node || !svg) return;
    var d; try { d = JSON.parse(node.textContent); } catch (e) { return; }
    var g = d.geo, plot = box.querySelector(".pc__plot"), tip = box.querySelector(".pc__tip"), sr = box.querySelector(".pc__sr"), on = d.series.map(function () { return true; }), pos = null;
    var cursor = svg.querySelector(".pc__cursor"), dots = [].slice.call(svg.querySelectorAll(".pc__dot")), lines = [].slice.call(svg.querySelectorAll(".pc__line"));
    var chips = [].slice.call(box.querySelectorAll(".pc__chip"));
    function num(v) { var s = (Math.round(v * 10) / 10).toString(); return LANG === "en" ? s : s.replace(".", ","); }
    // y of the curve at pressure px: the lowest point of a steep fall, nothing beyond the end of the curve
    function at(s, px) {
      var p = s.p, best = null;
      for (var i = 1; i < p.length; i++) {
        var a = p[i - 1], b = p[i], lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
        if (px < lo - 1e-9 || px > hi + 1e-9) continue;
        var y = hi - lo < 1e-9 ? Math.min(a[1], b[1]) : a[1] + (b[1] - a[1]) * (px - a[0]) / (b[0] - a[0]);
        if (best === null || y < best) best = y;
      }
      return best;
    }
    function xOf(v) { return g.ml + (v - d.x.min) / (d.x.max - d.x.min) * g.pw; }
    function yOf(v) { return g.mt + g.ph - (v - d.y.min) / (d.y.max - d.y.min) * g.ph; }
    // The box goes where it covers no curve: beside the cursor line, on either side, at several heights inside the plot; the spot
    // with the fewest curve points under it wins (the first choice is the top, right of the cursor). Curves that end near the
    // x axis leave the upper part free, curves that start high leave the lower part free.
    function placeTip() {
      var pr = plot.getBoundingClientRect(), k = pr.width / g.W, tw = tip.offsetWidth / k, th = tip.offsetHeight / k;
      var cx = xOf(pos), x0 = g.ml + 3, x1 = g.ml + g.pw - 3, y0 = g.mt + 3, y1 = g.mt + g.ph - 3, pts = [];
      d.series.forEach(function (s, i) {
        if (!on[i]) return;
        for (var j = 1; j < s.p.length; j++) {
          var ax = xOf(s.p[j - 1][0]), ay = yOf(s.p[j - 1][1]), bx = xOf(s.p[j][0]), by = yOf(s.p[j][1]), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 3));
          for (var q = 0; q <= n; q++) pts.push([ax + (bx - ax) * q / n, ay + (by - ay) * q / n]);
        }
      });
      var best = null, sides = [cx + 10, cx - 10 - tw];
      for (var si = 0; si < 2; si++) {
        var left = sides[si];
        if (left < x0 || left + tw > x1) continue;
        for (var r = 0; r <= 8; r++) {
          var top = y0 + (y1 - y0 - th) * r / 8, hit = 0;
          for (var p = 0; p < pts.length; p++) if (pts[p][0] > left - 4 && pts[p][0] < left + tw + 4 && pts[p][1] > top - 4 && pts[p][1] < top + th + 4) hit++;
          var score = hit * 1000 + r * 3 + si * 2;
          if (!best || score < best.score) best = { score: score, left: left, top: top };
        }
      }
      if (!best) best = { left: Math.max(x0, Math.min(x1 - tw, cx + 10)), top: y0 };
      tip.style.left = (best.left * k) + "px"; tip.style.top = (best.top * k) + "px";
    }
    function show(px) {
      pos = Math.max(d.x.min, Math.min(d.x.max, px));
      cursor.setAttribute("x1", xOf(pos)); cursor.setAttribute("x2", xOf(pos));
      var out = '<span class="pc__at">' + num(pos) + " " + d.x.unit + '</span><ul class="pc__list">', spoken = num(pos) + " " + d.x.unit;
      d.series.forEach(function (s, i) {
        var y = on[i] ? at(s, pos) : null;
        if (y === null) { dots[i].setAttribute("cx", -20); dots[i].setAttribute("cy", -20); }
        else { dots[i].setAttribute("cx", xOf(pos)); dots[i].setAttribute("cy", yOf(y)); }
        if (on[i]) spoken += ", " + (d.series.length > 1 ? s.n : d.y.name) + " " + (y === null ? "-" : num(y) + " " + d.y.unit);
        if (on[i]) out += '<li><i style="background:' + s.c + '"></i><span class="pc__n">' + (d.series.length > 1 ? s.n : d.y.name) + '</span><b class="pc__v">' + (y === null ? "-" : num(y) + " " + d.y.unit) + "</b></li>";
      });
      out += "</ul>";
      // the values float inside the chart, beside the cursor, so they stay in view however tall the chart is
      tip.innerHTML = out; tip.hidden = false;
      placeTip();
      sr.textContent = spoken;
    }
    function clear() { pos = null; cursor.setAttribute("x1", -20); cursor.setAttribute("x2", -20); dots.forEach(function (c) { c.setAttribute("cx", -20); c.setAttribute("cy", -20); }); tip.hidden = true; sr.textContent = ""; }
    function fromEvent(e) { var r = svg.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * g.W; return d.x.min + (vx - g.ml) / g.pw * (d.x.max - d.x.min); }
    svg.addEventListener("pointermove", function (e) { if (e.pointerType === "touch" && !(e.buttons & 1)) return; show(fromEvent(e)); });
    svg.addEventListener("pointerdown", function (e) { show(fromEvent(e)); });
    svg.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") clear(); });
    svg.addEventListener("keydown", function (e) {
      var step = (d.x.max - d.x.min) / 44;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); show((pos === null ? d.x.min : pos) + (e.key === "ArrowRight" ? step : -step)); }
      else if (e.key === "Home") { e.preventDefault(); show(d.x.min); }
      else if (e.key === "End") { e.preventDefault(); show(d.x.max); }
      else if (e.key === "Escape") clear();
    });
    chips.forEach(function (c) {
      c.addEventListener("click", function () {
        var i = Number(c.getAttribute("data-s")), now = on.filter(Boolean).length;
        if (on[i] && now === 1) return; // one curve always stays
        on[i] = !on[i];
        c.setAttribute("aria-pressed", on[i] ? "true" : "false");
        lines[i].classList.toggle("is-off", !on[i]);
        if (pos !== null) show(pos);
      });
      // double click / long press: only this one
      c.addEventListener("dblclick", function () {
        var i = Number(c.getAttribute("data-s"));
        on = on.map(function (_, k) { return k === i; });
        chips.forEach(function (o, k) { o.setAttribute("aria-pressed", on[k] ? "true" : "false"); lines[k].classList.toggle("is-off", !on[k]); });
        if (pos !== null) show(pos);
      });
    });
    // a plunger size chosen in the size selector shows only that curve (the others come back with "all")
    document.addEventListener("bk-size", function (e) {
      var k = e.detail.index, want = k < 0 ? "" : String(e.detail.sizes[k]), hit = 0;
      var next = d.series.map(function (s) { var m = k < 0 || new RegExp("(^|\\D)" + want + "(\\D|$)").test(s.n); if (m) hit++; return m; });
      if (!hit) next = d.series.map(function () { return true; });
      on = next;
      chips.forEach(function (c, i) { c.setAttribute("aria-pressed", on[i] ? "true" : "false"); lines[i].classList.toggle("is-off", !on[i]); });
      if (pos !== null) show(pos); else clear();
    });
    var alt = box.querySelector(".pc__alt"), tpl = box.querySelector(".pc__tpl"), shown = null;
    if (alt && tpl && tpl.content) {
      alt.addEventListener("click", function (e) {
        e.preventDefault();
        if (!shown) { shown = document.createElement("div"); shown.className = "pc__origbox"; shown.appendChild(tpl.content.cloneNode(true)); alt.parentNode.insertBefore(shown, alt.nextSibling); alt.textContent = alt.getAttribute("data-hide") || alt.textContent; alt.setAttribute("aria-expanded", "true"); return; }
        var open = !shown.hidden; shown.hidden = open;
        alt.textContent = (open ? alt.getAttribute("data-show") : alt.getAttribute("data-hide")) || alt.textContent;
        alt.setAttribute("aria-expanded", open ? "false" : "true");
      });
      alt.setAttribute("role", "button"); alt.setAttribute("aria-expanded", "false");
    }
  });

  // ---------- drawings: a 2x magnifying glass beside a small crosshair ----------
  // The crosshair marks the point under the pointer; the lens shows that point at twice the size and sits a little way off, up and to the
  // right of the crosshair (or on the other side near an edge), so it never covers it. Mouse: hover. Touch: touch and drag sideways.
  [].forEach.call(document.querySelectorAll(".modules--zoom .module__media"), function (media) {
    var img = media.querySelector("img");
    if (!img) return;
    var LENS = 150, GAP = 26, hideTimer = 0;
    var cross = document.createElement("span"); cross.className = "zoom__cross"; cross.hidden = true; cross.setAttribute("aria-hidden", "true");
    var lens = document.createElement("div"); lens.className = "zoom__lens"; lens.hidden = true; lens.setAttribute("aria-hidden", "true");
    var pic = null, at = null, raf = 0; // the lens holds the big picture once; moving it is only a transform
    media.appendChild(cross); document.body.appendChild(lens);
    function big() {
      var best = img.currentSrc || img.src, w = 0;
      String(img.getAttribute("srcset") || "").split(",").forEach(function (p) { var m = /(\S+)\s+(\d+)w/.exec(p.trim()); if (m && Number(m[2]) > w) { w = Number(m[2]); best = m[1]; } });
      return best;
    }
    function load() { if (pic) return; pic = new Image(); pic.alt = ""; pic.decoding = "async"; pic.src = big(); lens.appendChild(pic); }
    function hide() { at = null; cross.hidden = true; lens.hidden = true; }
    // one update per frame, however often the pointer reports
    function show(e) { clearTimeout(hideTimer); load(); at = { clientX: e.clientX, clientY: e.clientY }; if (!raf) raf = requestAnimationFrame(draw); }
    function draw() {
      raf = 0; var e = at; if (!e) return;
      var r = img.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) { hide(); return; }
      var mr = media.getBoundingClientRect();
      cross.style.transform = "translate3d(" + Math.round(e.clientX - mr.left - media.clientLeft) + "px," + Math.round(e.clientY - mr.top - media.clientTop) + "px,0)"; cross.hidden = false;
      var w = Math.round(r.width * 2), h = Math.round(r.height * 2), mid = lens.clientWidth / 2 || LENS / 2 - 3;
      if (pic.width !== w || pic.height !== h) { pic.style.width = w + "px"; pic.style.height = h + "px"; pic.style.objectFit = getComputedStyle(img).objectFit; }
      pic.style.transform = "translate3d(" + Math.round(mid - x * 2) + "px," + Math.round(mid - y * 2) + "px,0)";
      var left = e.clientX + GAP, top = e.clientY - GAP - LENS;
      if (left + LENS > window.innerWidth - 8) left = e.clientX - GAP - LENS;
      if (top < 8) top = e.clientY + GAP;
      lens.style.transform = "translate3d(" + Math.round(Math.max(8, left)) + "px," + Math.round(top) + "px,0)"; lens.hidden = false;
    }
    // mouse and pen: the lens follows the pointer
    media.addEventListener("pointerenter", load);
    media.addEventListener("pointermove", function (e) { if (e.pointerType !== "touch") show(e); });
    media.addEventListener("pointerleave", function (e) { if (e.pointerType !== "touch") hide(); });
    // touch: a tap shows the lens there for a moment. Dragging sideways (or holding still a moment, then dragging) moves the lens
    // and keeps the page still; a mostly vertical swipe is left to the page, so scrolling past the drawing works as usual.
    img.setAttribute("draggable", "false");
    var tch = null;
    function pt(t) { return { clientX: t.clientX, clientY: t.clientY }; }
    media.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) { tch = null; hide(); return; }
      var t = e.touches[0]; tch = { x: t.clientX, y: t.clientY, mode: "", hold: setTimeout(function () { if (tch && !tch.mode) { tch.mode = "lens"; show(pt(t)); } }, 260) };
      clearTimeout(hideTimer);
    }, { passive: true });
    media.addEventListener("touchmove", function (e) {
      if (!tch) return;
      var t = e.touches[0], dx = t.clientX - tch.x, dy = t.clientY - tch.y;
      if (!tch.mode && Math.hypot(dx, dy) > 6) { clearTimeout(tch.hold); tch.mode = Math.abs(dx) > Math.abs(dy) * 0.8 ? "lens" : "page"; if (tch.mode === "page") hide(); }
      if (tch.mode === "lens") { if (e.cancelable) e.preventDefault(); show(pt(t)); }
    }, { passive: false });
    function tend() {
      if (!tch) return;
      clearTimeout(tch.hold);
      if (!tch.mode) show({ clientX: tch.x, clientY: tch.y }); // a tap
      if (tch.mode !== "page") hideTimer = setTimeout(hide, 1600);
      tch = null;
    }
    media.addEventListener("touchend", tend); media.addEventListener("touchcancel", function () { if (tch) clearTimeout(tch.hold); tch = null; hide(); });
    media.addEventListener("contextmenu", function (e) { if (tch || !lens.hidden) e.preventDefault(); });
  });

  // ---------- tables: select rows or columns, the rest fades, and the selection is compared in place ----------
  // A table marked data-compare lets you click a heading (a small tick shows on hover, and on every heading once something is selected). The first
  // click decides what the items are (rows or columns, see axes()); the unselected ones fade. "Compare" removes the unselected rows or columns so the
  // selection sits side by side in the table itself, marks what differs and can hide what is equal. Nothing opens on top of the page.
  (function () {
    var wraps = [].slice.call(document.querySelectorAll("[data-compare]"));
    if (!wraps.length) return;
    var tables = [], bar, active = null;
    function fmt(s, o) { return String(s || "").replace(/\{(\w+)\}/g, function (m, k) { return o && o[k] != null ? o[k] : m; }); }
    function txt(el) { var c = el.cloneNode(true); [].forEach.call(c.querySelectorAll(".tc__tog"), function (x) { x.remove(); }); return c.textContent.replace(/\s+/g, " ").trim(); }
    function ensureBar() {
      if (bar) return;
      bar = document.createElement("div"); bar.className = "tc__bar"; bar.hidden = true; bar.setAttribute("role", "region");
      bar.innerHTML = '<span class="tc__count" aria-live="polite"></span><button type="button" class="btn btn--sm tc__go"></button>' +
        '<label class="tc__diff" hidden><input type="checkbox"><span></span></label><button type="button" class="tc__clear"></button>';
      document.body.appendChild(bar);
      bar.querySelector(".tc__go").addEventListener("click", function () {
        if (!active) return;
        active.only = !active.only; paint(active); refresh();
        if (active.only && active.w.scrollIntoView) { var r = active.w.getBoundingClientRect(); if (r.top < 70 || r.bottom > window.innerHeight) active.w.scrollIntoView({ behavior: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); }
      });
      bar.querySelector("input").addEventListener("change", function (e) { if (active) { active.diffOnly = e.target.checked; paint(active); } });
      bar.querySelector(".tc__clear").addEventListener("click", function () { if (active) { active.sel = []; active.mode = null; active.only = false; active.diffOnly = false; paint(active); refresh(); } });
    }
    function parse(w) {
      var table = w.querySelector("table"), headRow = table && table.querySelector("thead tr:last-child");
      if (!table || !headRow) return null;
      var rows = [].slice.call(table.querySelectorAll("tbody tr"));
      if (rows.length < 3) return null;
      var ui = {}; try { ui = JSON.parse(w.getAttribute("data-cmp") || "{}"); } catch (e) { /* defaults */ }
      return { w: w, table: table, headRow: headRow, rows: rows, ui: ui, mode: null, sel: [], only: false, diffOnly: false, visible: false, cols: headRow.children.length };
    }
    function names(t) {
      return {
        col: [].map.call(t.headRow.children, function (c, i) { return i ? txt(c) : ""; }),
        row: t.rows.map(function (r) { var h = r.querySelector("th"); return h ? txt(h) : ""; })
      };
    }
    // Which axis holds the items: the one whose headings look like model names (MME, ZMP 712, IC 650/710); the other holds attributes
    var CODE = /^(?:[A-ZÅÄÖ0-9][A-ZÅÄÖ0-9 \/.+\-]{1,16}|.{1,20}\d.{0,10})$/;
    function axes(t) {
      var nm = names(t), share = function (a) { var v = a.filter(Boolean); return v.length ? v.filter(function (x) { return CODE.test(x); }).length / v.length : 0; };
      var c = share(nm.col), r = share(nm.row);
      if (c >= 0.6 && c > r) return { col: true, row: false };
      if (r >= 0.6 && r > c) return { col: false, row: true };
      return { col: true, row: true };
    }
    function toggle(t, mode, i) {
      if (t.mode !== mode) { t.mode = mode; t.sel = []; t.only = false; }
      var k = t.sel.indexOf(i); if (k >= 0) t.sel.splice(k, 1); else t.sel.push(i);
      if (!t.sel.length) { t.mode = null; t.only = false; }
      if (t.sel.length < 2) t.only = false;
      active = t; paint(t); refresh();
    }
    function same(vals) { return vals.every(function (v) { return v === vals[0]; }); }
    function paint(t) {
      var on = t.sel.length > 0, cmp = t.only && t.sel.length > 1, i;
      t.w.classList.toggle("tc--on", on); t.w.classList.toggle("tc--only", cmp);
      [].forEach.call(t.table.querySelectorAll("tr, th, td"), function (c) { c.classList.remove("is-sel", "is-off", "tc-hide", "tc-same", "tc-diff"); });
      if (on) {
        if (t.mode === "row") t.rows.forEach(function (r, ri) { var s = t.sel.indexOf(ri) >= 0; [].forEach.call(r.children, function (c) { c.classList.add(s ? "is-sel" : "is-off"); }); if (cmp && !s) r.classList.add("tc-hide"); });
        else {
          [].forEach.call(t.headRow.children, function (c, ci) { if (ci) { c.classList.add(t.sel.indexOf(ci) >= 0 ? "is-sel" : "is-off"); if (cmp && t.sel.indexOf(ci) < 0) c.classList.add("tc-hide"); } });
          t.rows.forEach(function (r) { [].forEach.call(r.children, function (c, ci) { if (ci) { var s = t.sel.indexOf(ci) >= 0; c.classList.add(s ? "is-sel" : "is-off"); if (cmp && !s) c.classList.add("tc-hide"); } }); });
        }
      }
      if (cmp) {
        if (t.mode === "col") {
          t.rows.forEach(function (r) {
            var vals = t.sel.map(function (ci) { return r.children[ci] ? txt(r.children[ci]) : ""; }), eq = same(vals);
            r.classList.add(eq ? "tc-same" : "tc-diff"); if (eq && t.diffOnly) r.classList.add("tc-hide");
          });
        } else {
          for (i = 1; i < t.cols; i++) {
            var vals = t.sel.map(function (ri) { return t.rows[ri].children[i] ? txt(t.rows[ri].children[i]) : ""; }), eq = same(vals);
            (function (ci) {
              [t.headRow.children[ci]].concat(t.rows.map(function (r) { return r.children[ci]; })).forEach(function (c) { if (!c) return; c.classList.add(eq ? "tc-same" : "tc-diff"); if (eq && t.diffOnly) c.classList.add("tc-hide"); });
            })(i);
          }
        }
      }
      [].forEach.call(t.table.querySelectorAll(".tc__tog"), function (b) {
        b.setAttribute("aria-pressed", t.mode === b.getAttribute("data-m") && t.sel.indexOf(Number(b.getAttribute("data-i"))) >= 0 ? "true" : "false");
      });
    }
    function refresh() {
      ensureBar();
      var pick = (active && active.sel.length && active.visible) ? active : tables.filter(function (t) { return t.sel.length && t.visible; })[0];
      if (!pick) { bar.hidden = true; return; }
      active = pick;
      var n = pick.sel.length, ui = pick.ui, go = bar.querySelector(".tc__go"), lab = bar.querySelector(".tc__diff");
      bar.setAttribute("aria-label", ui.cmp_title || "");
      bar.querySelector(".tc__count").textContent = fmt(ui.cmp_selected, { n: n }) + (n < 2 ? " · " + (ui.cmp_pick_more || "") : "");
      go.textContent = pick.only ? (ui.cmp_all || "Show all") : (ui.cmp_compare || "Compare"); go.disabled = n < 2;
      lab.hidden = !pick.only; lab.querySelector("span").textContent = ui.cmp_only_diff || ""; lab.querySelector("input").checked = pick.diffOnly;
      bar.querySelector(".tc__clear").textContent = ui.cmp_clear || "Clear";
      bar.hidden = false;
    }
    // a plunger size picked elsewhere on the page changes the text of the cells: the comparison is worked out again
    document.addEventListener("bk-size", function () { tables.forEach(function (t) { if (t.sel.length) paint(t); }); });

    wraps.forEach(function (w) {
      var t = parse(w); if (!t) return;
      tables.push(t);
      var nm = names(t), ax = axes(t);
      function addTog(th, mode, i, name) {
        var b = document.createElement("button"); b.type = "button"; b.className = "tc__tog"; b.setAttribute("data-m", mode); b.setAttribute("data-i", i);
        b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", fmt(t.ui.cmp_select, { name: name })); b.innerHTML = "<i></i>";
        th.insertBefore(b, th.firstChild); th.classList.add("tc__pick");
        th.addEventListener("click", function (e) { if (e.target.closest("a") || e.target.closest(".tc__tog")) return; toggle(t, mode, i); });
        b.addEventListener("click", function () { toggle(t, mode, i); });
      }
      if (ax.col) [].forEach.call(t.headRow.children, function (th, ci) { if (ci && nm.col[ci]) addTog(th, "col", ci, nm.col[ci]); });
      if (ax.row) t.rows.forEach(function (r, ri) { var th = r.querySelector("th"); if (th && nm.row[ri]) addTog(th, "row", ri, nm.row[ri]); });
      var hint = document.createElement("p"); hint.className = "tc__hint"; hint.textContent = t.ui.cmp_hint || "";
      w.parentNode.insertBefore(hint, w);
      if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { t.visible = en[0].isIntersecting; refresh(); }, { rootMargin: "0px 0px -10% 0px" }).observe(w); else t.visible = true;
    });
  })();

  // ---------- plunger size: show all sizes, or the values of one ----------
  // A pump with several plunger sizes writes its values as "85 / 105 / 120 mm". The selector shows all of them (default) or only the value of one size
  // in every table cell of the page that has that many values, and tells the performance chart to show only that curve.
  (function () {
    var boxes = [].slice.call(document.querySelectorAll("[data-sizesel]"));
    if (!boxes.length) return;
    var cells = [].slice.call(document.querySelectorAll("main .spec td, main .table-wrap td")).map(function (td) {
      var m = /^(-?\d[\d.,]*(?: \/ -?\d[\d.,]*)+)(\s*[^\d\s\/].*)?$/.exec(td.textContent.trim());
      return m ? { td: td, parts: m[1].split(" / "), unit: m[2] || "", orig: td.textContent } : null;
    }).filter(Boolean);
    function apply(sizes, k) {
      cells.forEach(function (x) { if (x.parts.length === sizes.length) { x.td.textContent = k < 0 ? x.orig : x.parts[k] + x.unit; x.td.classList.toggle("is-sized", k >= 0); } });
      boxes.forEach(function (b) { if (b.getAttribute("data-sizesel").split(",").length === sizes.length) [].forEach.call(b.querySelectorAll("[role=radio]"), function (r) { r.setAttribute("aria-checked", String(Number(r.getAttribute("data-k")) === k)); }); });
      document.dispatchEvent(new CustomEvent("bk-size", { detail: { index: k, sizes: sizes } }));
    }
    boxes.forEach(function (b) {
      var sizes = b.getAttribute("data-sizesel").split(",");
      [].forEach.call(b.querySelectorAll("[role=radio]"), function (r) { r.addEventListener("click", function () { apply(sizes, Number(r.getAttribute("data-k"))); }); });
    });
  })();

  // ---------- product pages: the slim quote bar slides up after the first screen and steps aside for the closing quote band ----------
  [].forEach.call(document.querySelectorAll("[data-stickycta]"), function (bar) {
    var band = document.querySelector(".cta"), end = false;
    function upd() { bar.classList.toggle("is-on", window.scrollY > 520 && !end); }
    window.addEventListener("scroll", upd, { passive: true });
    if (band && "IntersectionObserver" in window) new IntersectionObserver(function (es) { end = es[0].isIntersecting; upd(); }).observe(band);
    upd();
  });

  // ---------- articles: search and tag filter (the chips are real links to the tag pages; here they become an instant filter) ----------
  // "more tags": the tags used once are folded away until asked for
  [].forEach.call(document.querySelectorAll(".tagbar__more"), function (b) {
    var more = b.textContent, less = b.getAttribute("data-less") || more, bar = b.closest(".tagbar");
    b.addEventListener("click", function () { var open = !bar.classList.contains("is-open"); bar.classList.toggle("is-open", open); b.setAttribute("aria-expanded", open ? "true" : "false"); b.textContent = open ? less : more; });
  });
  [].forEach.call(document.querySelectorAll("[data-articles]"), function (box) {
    var inp = box.querySelector(".asearch__input"), clr = box.querySelector(".asearch__clear"), cnt = box.querySelector(".articles__count"), none = box.querySelector(".articles__none");
    var chips = [].slice.call(box.querySelectorAll(".tagchip")), cards = [].slice.call(box.querySelectorAll(".acard"));
    var one = box.getAttribute("data-one") || "{n}", many = box.getAttribute("data-many") || "{n}", on = {}, q = "";
    function norm(s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/æ/g, "ae").replace(/ø/g, "o"); }
    var t0 = box.getAttribute("data-tag"); if (t0) on[t0] = true;
    function readHash() {
      var m = /[#&]tagg=([^&]*)/.exec(location.hash), s = /[#&]q=([^&]*)/.exec(location.hash);
      if (m) { try { var list = decodeURIComponent(m[1]).split(","); on = {}; list.forEach(function (t) { if (t) on[t] = true; }); } catch (e) { /* a broken address: no filter */ } }
      if (s) { try { q = decodeURIComponent(s[1].replace(/\+/g, " ")); } catch (e) { q = ""; } inp.value = q; }
    }
    function writeHash() {
      var tags = Object.keys(on).filter(function (k) { return on[k]; }), h = [];
      if (tags.length) h.push("tagg=" + tags.map(encodeURIComponent).join(","));
      if (q.trim()) h.push("q=" + encodeURIComponent(q.trim()));
      try { history.replaceState(null, "", location.pathname + location.search + (h.length ? "#" + h.join("&") : "")); } catch (e) { /* ignore */ }
    }
    function apply() {
      var words = norm(q).split(/\s+/).filter(Boolean), tags = Object.keys(on).filter(function (k) { return on[k]; }), n = 0;
      cards.forEach(function (c) {
        var ct = " " + c.getAttribute("data-tags") + " ", dq = c.getAttribute("data-q") || "";
        var ok = tags.every(function (t) { return ct.indexOf(" " + t + " ") >= 0; }) && words.every(function (w) { return dq.indexOf(w) >= 0; });
        c.hidden = !ok; if (ok) n++;
      });
      chips.forEach(function (ch) { var t = ch.getAttribute("data-tag"), a = t ? !!on[t] : tags.length === 0; ch.classList.toggle("is-on", a); ch.setAttribute("aria-pressed", a ? "true" : "false"); });
      cnt.textContent = (n === 1 ? one : many).replace("{n}", n); none.hidden = n > 0; clr.hidden = !inp.value;
    }
    chips.forEach(function (ch) {
      ch.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
        e.preventDefault();
        var t = ch.getAttribute("data-tag");
        if (!t) on = {}; else on[t] = !on[t];
        apply(); writeHash();
      });
    });
    inp.addEventListener("input", function () { q = inp.value; apply(); writeHash(); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Escape" && inp.value) { inp.value = ""; q = ""; apply(); writeHash(); e.preventDefault(); } });
    clr.addEventListener("click", function () { inp.value = ""; q = ""; apply(); writeHash(); inp.focus(); });
    readHash(); apply();
  });

  // ---------- map of Europe (our own drawing, an SVG in the page): drag to move, + / - and double click to zoom, click a pin for its card ----------
  [].forEach.call(document.querySelectorAll(".map[data-map]"), function (box) {
    var cfg; try { cfg = JSON.parse(box.getAttribute("data-map")); } catch (e) { return; }
    var view = box.querySelector(".map__view"), svg = box.querySelector(".map__svg"), pop = box.querySelector(".map__pop");
    var zin = box.querySelector(".map__zin"), zout = box.querySelector(".map__zout"), pins = [].slice.call(box.querySelectorAll(".map__pin"));
    var STEP = 1.8, F = cfg.f, lvl = 0, k = 1, W = 0, H = 0, cx = cfg.c[0], cy = cfg.c[1], open = null, raf = 0;
    var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    function kAt(l) { return (W / cfg.w) * Math.pow(STEP, l); }
    function clampC(x, y, kk) {
      var vw = W / kk, vh = H / kk;
      return [vw >= F[2] ? F[0] + F[2] / 2 : Math.min(F[0] + F[2] - vw / 2, Math.max(F[0] + vw / 2, x)), vh >= F[3] ? F[1] + F[3] / 2 : Math.min(F[1] + F[3] - vh / 2, Math.max(F[1] + vh / 2, y))];
    }
    function paint() {
      var vw = W / k, vh = H / k;
      svg.setAttribute("viewBox", (cx - vw / 2).toFixed(2) + " " + (cy - vh / 2).toFixed(2) + " " + vw.toFixed(2) + " " + vh.toFixed(2));
      svg.style.setProperty("--ps", (1 / k).toFixed(5));
      placePop();
    }
    function showPop(p) {
      pins.forEach(function (q) { q.classList.toggle("is-open", q === p); });
      open = p;
      if (!p) { pop.hidden = true; return; }
      pop.textContent = p.getAttribute("data-t"); pop.hidden = false; placePop();
    }
    function placePop() {
      if (!open) return;
      var tr = open.getAttribute("transform"), m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(tr || ""); if (!m) return;
      var x = (parseFloat(m[1]) - (cx - W / (2 * k))) * k, y = (parseFloat(m[2]) - (cy - H / (2 * k))) * k, w = pop.offsetWidth, h = pop.offsetHeight;
      var up = open.classList.contains("map__pin--w") ? 42 : 48;
      var left = Math.min(W - w - 8, Math.max(8, x - w / 2)), top = y - up - h;
      if (top < 8) top = y + 12;
      pop.style.transform = "translate(" + Math.round(left) + "px," + Math.round(top) + "px)";
    }
    function setLevel(l) { box.setAttribute("data-lvl", String(l)); view.classList.toggle("is-zoomed", l > 0); zin.disabled = l >= cfg.zi; zout.disabled = l <= -cfg.zo; }
    function go(l, mx, my) {
      l = Math.max(-cfg.zo, Math.min(cfg.zi, l)); if (l === lvl) return;
      mx = mx == null ? W / 2 : mx; my = my == null ? H / 2 : my;
      var wx = cx - W / (2 * k) + mx / k, wy = cy - H / (2 * k) + my / k, k1 = kAt(l);
      var c1 = clampC(wx - mx / k1 + W / (2 * k1), wy - my / k1 + H / (2 * k1), k1);
      lvl = l; setLevel(l);
      if (still) { k = k1; cx = c1[0]; cy = c1[1]; paint(); return; }
      var k0 = k, x0 = cx, y0 = cy, t0 = performance.now(), D = 320;
      cancelAnimationFrame(raf);
      (function step(t) {
        var u = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - u, 3);
        k = k0 + (k1 - k0) * e; cx = x0 + (c1[0] - x0) * e; cy = y0 + (c1[1] - y0) * e; paint();
        if (u < 1) raf = requestAnimationFrame(step);
      })(t0);
    }
    function measure() {
      var r = view.getBoundingClientRect(); if (!r.width) return;
      W = r.width; H = r.height; k = kAt(lvl);
      var c = clampC(cx, cy, k); cx = c[0]; cy = c[1]; paint();
    }
    zin.addEventListener("click", function (e) { e.stopPropagation(); go(lvl + 1); });
    zout.addEventListener("click", function (e) { e.stopPropagation(); go(lvl - 1); });
    view.addEventListener("dblclick", function (e) { if (e.target.closest(".map__pin, .map__zoom")) return; var r = view.getBoundingClientRect(); go(lvl + 1, e.clientX - r.left, e.clientY - r.top); });
    var drag = null, dragged = false;
    view.addEventListener("pointerdown", function (e) { if (e.button > 0 || e.target.closest(".map__pin, .map__zoom")) return; drag = { x: e.clientX, y: e.clientY, cx: cx, cy: cy, id: e.pointerId, moved: false }; });
    view.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) { if (Math.abs(dx) + Math.abs(dy) < 5) return; drag.moved = true; try { view.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } view.classList.add("is-drag"); }
      var c = clampC(drag.cx - dx / k, drag.cy - dy / k, k); cx = c[0]; cy = c[1]; paint();
    });
    function endDrag() { if (drag && drag.moved) { dragged = true; setTimeout(function () { dragged = false; }, 0); } drag = null; view.classList.remove("is-drag"); }
    view.addEventListener("pointerup", endDrag); view.addEventListener("pointercancel", endDrag);
    view.addEventListener("click", function (e) { if (dragged) return; var p = e.target.closest && e.target.closest(".map__pin"); showPop(p && p !== open ? p : null); });
    pins.forEach(function (p) { p.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showPop(open === p ? null : p); } }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && open) showPop(null); });
    setLevel(0);
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(view); else window.addEventListener("resize", measure);
    measure();
  });

  // ---------- home banner look (a to d): ?hero=c in the address, kept for this tab only; the preview pill offers the choice ----------
  (function () {
    var h = document.querySelector(".hero--home[data-v]"); if (!h) return;
    var m = /[?&]hero=([a-d])/.exec(location.search), v = m && m[1];
    try { if (v) sessionStorage.setItem("bk-hero", v); else v = sessionStorage.getItem("bk-hero"); } catch (e) {}
    if (v) h.setAttribute("data-v", v);
    window.__bkHero = function (x) { h.setAttribute("data-v", x); try { sessionStorage.setItem("bk-hero", x); } catch (e) {} window.dispatchEvent(new Event("resize")); };
    // four takes on look A (1 to 4, none = the current A): ?ha=2 in the address, kept for this tab only
    var ma = /[?&]ha=([0-4])/.exec(location.search), a = ma && ma[1];
    try { if (a) sessionStorage.setItem("bk-ha", a); else a = sessionStorage.getItem("bk-ha"); } catch (e) {}
    if (a && a !== "0") h.setAttribute("data-a", a);
    window.__bkHeroA = function (x) { if (x === "0") h.removeAttribute("data-a"); else h.setAttribute("data-a", x); try { sessionStorage.setItem("bk-ha", x); } catch (e) {} window.dispatchEvent(new Event("resize")); };
  })();

  // ---------- preview switcher: on the GitHub preview (and with ?preview=1) a small pill flips between the current site and the redesign at /next ----------
  (function () {
    if (!/\.github\.io$/.test(location.hostname) && !/[?&]preview=1/.test(location.search)) return;
    var css = document.querySelector('link[rel="stylesheet"][href*="/css/site.css"]'), m = css && /^(.*?)\/css\/site\.css/.exec(css.getAttribute("href") || "");
    if (!m) return;
    var base = m[1], isNext = /\/next$/.test(base), root = isNext ? base.slice(0, -5) : base;
    var rel = location.pathname.indexOf(base) === 0 ? location.pathname.slice(base.length) : location.pathname;
    var sv = (document.documentElement.lang || "sv").slice(0, 2) === "sv";
    var box = document.createElement("div");
    box.className = "pv"; box.setAttribute("role", "group"); box.setAttribute("aria-label", sv ? "Förhandsvisning" : "Preview");
    // three versions: the current site, the new version (/next, the one being worked on; light or dark) and the "Futuristisk" experiment (/next?look=future)
    var looks = { next: "0", fut: "future" }, curLook = document.documentElement.getAttribute("data-look") || "0";
    var q = location.search.replace(/([?&])look=[^&]*&?/, "$1").replace(/[?&]$/, "");
    function link(mode, label) {
      var toNext = mode !== "cur", a = document.createElement("a"), here = mode === "cur" ? !isNext : isNext && looks[mode] === curLook;
      var lk = mode === "cur" ? "" : "look=" + looks[mode];
      a.textContent = label; a.href = (toNext ? root + "/next" : root) + rel + (lk ? q + (q ? "&" : "?") + lk : q) + location.hash;
      if (here) { a.className = "is-on"; a.setAttribute("aria-current", "true"); }
      else a.addEventListener("click", function (e) {
        e.preventDefault();
        // the same page may not exist in the other version: then go to its start page
        fetch(a.href, { method: "HEAD" }).then(function (r) { location.href = r.ok ? a.href : (toNext ? root + "/next/" + (lk ? "?" + lk : "") : root + "/"); }).catch(function () { location.href = a.href; });
      });
      return a;
    }
    var tag = document.createElement("span"); tag.textContent = sv ? "Förhandsvisning" : "Preview";
    box.appendChild(tag); box.appendChild(link("cur", sv ? "Nuvarande" : "Current")); box.appendChild(link("next", sv ? "Ny version" : "New version")); box.appendChild(link("fut", sv ? "Futuristisk" : "Futuristic"));
    if (curLook !== "future" && (isNext || !base)) {
      // light or dark, for the new version only: same page, same place, other colours
      var isDark = document.documentElement.getAttribute("data-theme") === "dark", dk = document.createElement("span"), db = document.createElement("button");
      dk.className = "pv__v pv__v--theme"; db.type = "button"; db.textContent = sv ? "Mörk" : "Dark"; db.setAttribute("aria-pressed", isDark ? "true" : "false"); if (isDark) db.className = "is-on";
      db.addEventListener("click", function () { location.href = location.pathname + q + (q ? "&" : "?") + "look=" + (isDark ? "0" : "dark") + location.hash; });
      dk.appendChild(db); box.appendChild(dk);
    }
    var hh = document.querySelector(".hero--home[data-v]");
    if (hh && window.__bkHeroA) {
      // look A is chosen: the pill now compares the current A with four new takes on it
      var vg = document.createElement("span"); vg.className = "pv__v"; vg.innerHTML = "<b>Banner</b>";
      ["0", "1", "2", "3", "4"].forEach(function (x) {
        var cur = hh.getAttribute("data-a") || "0", bt = document.createElement("button"); bt.type = "button"; bt.textContent = x === "0" ? "A" : "A" + x; bt.setAttribute("aria-pressed", cur === x ? "true" : "false"); if (cur === x) bt.className = "is-on";
        bt.addEventListener("click", function () { window.__bkHero("a"); window.__bkHeroA(x); [].forEach.call(vg.querySelectorAll("button"), function (o) { var on = o === bt; o.className = on ? "is-on" : ""; o.setAttribute("aria-pressed", on ? "true" : "false"); }); });
        vg.appendChild(bt);
      });
      box.appendChild(vg);
    }
    var hr = document.querySelector(".rent[data-v]:not(.rent--min)");
    if (hr && window.__bkHyr) {
      var NAMES = sv ? { a: "Rutnät", b: "Lista", c: "Tabell", d: "Katalog", e: "Galleri" } : { a: "Grid", b: "List", c: "Table", d: "Catalogue", e: "Gallery" };
      var hg = document.createElement("span"); hg.className = "pv__v"; hg.innerHTML = "<b>" + (sv ? "Hyrespark" : "Rental") + "</b>";
      ["a", "b", "c", "d", "e"].forEach(function (x) {
        var bt = document.createElement("button"); bt.type = "button"; bt.textContent = x.toUpperCase(); bt.title = NAMES[x]; bt.setAttribute("aria-label", x.toUpperCase() + ": " + NAMES[x]);
        var on0 = hr.getAttribute("data-v") === x; bt.setAttribute("aria-pressed", on0 ? "true" : "false"); if (on0) bt.className = "is-on";
        bt.addEventListener("click", function () { window.__bkHyr(x); [].forEach.call(hg.querySelectorAll("button"), function (o) { var on = o === bt; o.className = on ? "is-on" : ""; o.setAttribute("aria-pressed", on ? "true" : "false"); }); });
        hg.appendChild(bt);
      });
      box.appendChild(hg);
    }
    document.body.appendChild(box);
  })();

  // ---------- Häny logo with the 150 years reveal: armed when its pictures are ready, played once when it is in view ----------
  [].forEach.call(document.querySelectorAll(".logo150"), function (f) {
    if (!("IntersectionObserver" in window) || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    var imgs = [].slice.call(f.querySelectorAll("img")), fin = f.querySelector(".logo150__final"), shine = f.querySelector(".logo150__shine");
    imgs.forEach(function (im) { im.loading = "eager"; });
    Promise.all(imgs.map(function (im) { return im.decode ? im.decode().catch(function () {}) : Promise.resolve(); })).then(function () {
      if (shine && fin && fin.currentSrc) shine.style.setProperty("--m", 'url("' + fin.currentSrc + '")');
      f.classList.add("is-armed");
      var io = new IntersectionObserver(function (es) {
        if (es.some(function (e) { return e.isIntersecting; })) { f.classList.add("is-play"); io.disconnect(); }
      }, { threshold: 0.6 });
      io.observe(f);
    });
  });

  // ---------- "Product of ...": tap to open (hover opens it in CSS) ----------
  [].forEach.call(document.querySelectorAll(".origin__btn"), function (b) {
    b.addEventListener("click", function () { var o = !b.classList.contains("is-open"); b.classList.toggle("is-open", o); b.setAttribute("aria-expanded", String(o)); });
    document.addEventListener("click", function (e) { if (!b.contains(e.target)) { b.classList.remove("is-open"); b.setAttribute("aria-expanded", "false"); } });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && b.classList.contains("is-open")) { b.classList.remove("is-open"); b.setAttribute("aria-expanded", "false"); } });
  });

  // ---------- pictures about to come into view: start loading them well before they are reached (top to bottom) ----------
  (function () {
    if (!("IntersectionObserver" in window)) return;
    var conn = navigator.connection || {};
    if (conn.saveData) return;
    var io = new IntersectionObserver(function (en) {
      en.filter(function (x) { return x.isIntersecting; }).sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left; })
        .forEach(function (x) { io.unobserve(x.target); x.target.loading = "eager"; });
    }, { rootMargin: "150% 0px 150% 0px" });
    [].forEach.call(document.querySelectorAll("main img[loading=lazy]"), function (im) { io.observe(im); });
  })();

  // ---------- pictures further down: fetched top to bottom once the page has settled ----------
  // The top of the page is what the visitor sees first, so its pictures load first (eager in the HTML); the rest stay lazy for the
  // scroll position, and in quiet time they are also fetched in page order, a few at a time, nearest to the top first.
  (function () {
    var conn = navigator.connection || {};
    if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "")) return;
    function go() {
      var list = [].slice.call(document.querySelectorAll("main img[loading=lazy]")).filter(function (im) { return !im.closest(".mega, .site-header, .site-footer") && !im.complete; }).slice(0, 24);
      var i = 0, active = 0;
      function next() {
        while (active < 2 && i < list.length) {
          var im = list[i++];
          active++;
          var done = function () { active--; next(); };
          im.addEventListener("load", done, { once: true });
          im.addEventListener("error", done, { once: true });
          im.loading = "eager";
        }
      }
      next();
    }
    function later() { if (document.hidden) document.addEventListener("visibilitychange", function once() { if (!document.hidden) { document.removeEventListener("visibilitychange", once); go(); } }); else go(); }
    function kick() { if (window.requestIdleCallback) window.requestIdleCallback(later, { timeout: 4000 }); else setTimeout(later, 2000); }
    if (document.readyState === "complete") onActive(kick); else window.addEventListener("load", function () { onActive(kick); }, { once: true });
  })();

  // ---------- preloading: the page you are most likely to open next is already in the cache ----------
  // Pointing at a link (or touching it) fetches that page in the background, together with its first pictures;
  // pointing at a manufacturer in the products menu also fetches that manufacturer's range pages. After the page
  // has loaded, the main menu pages and the cards that stay in view are fetched in quiet moments. Same site only,
  // nothing for visitors who asked their browser to save data, small fixed budget per page view.
  (function () {
    var conn = navigator.connection || {};
    if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "") || !window.fetch || !window.URL) return;
    var seen = {}, queue = [], active = 0, spent = 0, BUDGET = 34, PARALLEL = 2;
    var here = location.href.split("#")[0];

    function target(a) {
      if (!a || !a.getAttribute) return null;
      var raw = a.getAttribute("href");
      if (!raw || raw.charAt(0) === "#" || a.hasAttribute("download") || (a.target && a.target !== "_self")) return null;
      var u;
      try { u = new URL(a.href, location.href); } catch (e) { return null; }
      if (u.origin !== location.origin || !/^https?:$/.test(u.protocol)) return null;
      if (/\.[a-z0-9]{2,5}$/i.test(u.pathname) && !/\.html?$/i.test(u.pathname)) return null; // pdf, images, archives
      if (/\/(cms|admin)(\/|$)/.test(u.pathname)) return null;
      u.hash = "";
      return u.href === here ? null : u.href;
    }
    // the first pictures of the fetched page (banner first), picked with the same srcset/sizes the page itself uses
    function warmImages(html, base) {
      var doc;
      try { doc = new DOMParser().parseFromString(html, "text/html"); } catch (e) { return; }
      var list = doc.querySelectorAll(".hero img, main img"), n = 0, done = {};
      for (var i = 0; i < list.length && n < 3; i++) {
        var im = list[i], src = im.getAttribute("src");
        if (!src || /^data:/.test(src) || done[src] || im.closest(".site-header, .mega, .site-footer")) continue;
        done[src] = 1; n++;
        var p = new Image();
        p.decoding = "async";
        if (im.getAttribute("sizes")) p.sizes = im.getAttribute("sizes");
        if (im.getAttribute("srcset")) p.srcset = window.bkDark ? bkDark.set(im.getAttribute("srcset")) : im.getAttribute("srcset");
        p.src = new URL(window.bkDark ? bkDark.url(src) : src, base).href;
      }
    }
    function pump() {
      while (active < PARALLEL && queue.length) {
        var job = queue.shift();
        active++;
        (function (j) {
          fetch(j.url, { credentials: "same-origin", priority: "low" })
            .then(function (r) { return r.ok && /text\/html/.test(r.headers.get("content-type") || "") ? r.text() : null; })
            .then(function (html) { if (html && j.img) warmImages(html, j.url); })
            .catch(function () { /* offline: nothing lost */ })
            .then(function () { active--; pump(); });
        })(job);
      }
    }
    function fetchPage(url, withImages) {
      if (!url || seen[url] || spent >= BUDGET || document.hidden) return;
      seen[url] = 1; spent++;
      queue.push({ url: url, img: withImages !== false });
      pump();
    }
    // a manufacturer in the menu: its page now, its ranges a moment later
    function menuIntent(a) {
      var id = a.getAttribute("data-panel"), panel = id && document.getElementById(id);
      if (!panel) return;
      [].slice.call(panel.querySelectorAll(".mega__cat-title")).slice(0, 4).forEach(function (c, i) {
        setTimeout(function () { fetchPage(target(c), i === 0); }, 250 + i * 150);
      });
    }
    var timer = 0, last = null;
    function intent(a, delay) {
      var url = target(a);
      if (!url) return;
      clearTimeout(timer);
      last = a;
      timer = setTimeout(function () { fetchPage(url, true); if (a.hasAttribute("data-panel")) menuIntent(a); }, delay);
    }
    function cancel(a) { if (a === last) { clearTimeout(timer); last = null; } }
    var link = function (e) { return e.target && e.target.closest ? e.target.closest("a[href]") : null; };
    document.addEventListener("pointerover", function (e) {
      if (e.pointerType === "touch") return;
      var a = link(e); if (a) intent(a, 180);
    }, { passive: true });
    document.addEventListener("pointerout", function (e) { var a = link(e); if (a) cancel(a); }, { passive: true });
    document.addEventListener("focusin", function (e) { var a = link(e); if (a) intent(a, 120); });
    // touch: the finger is already down, the page can start loading now
    document.addEventListener("touchstart", function (e) { var a = link(e); if (a) intent(a, 0); }, { passive: true });
    // opening the products list: its own page is the most likely next step after the brand pages
    document.querySelectorAll(".nav__item--mega").forEach(function (li) {
      var a = li.querySelector(":scope > a");
      ["pointerenter", "focusin"].forEach(function (ev) { li.addEventListener(ev, function () { setTimeout(function () { fetchPage(target(a), false); }, 150); }, { once: true, passive: true }); });
    });

    // quiet moment after load: the main menu pages, then cards that have been in view for a moment
    function idle(fn) { if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 6000 }); else setTimeout(fn, 3000); }
    // The start page is where visitors come back to (logo, "Startsida", the browser's back button after Contact or Products),
    // so it is always warmed first, with its banner; then the page one level up in the breadcrumb, then the main menu.
    function afterLoad() {
      idle(function () {
        var home = document.querySelector("a.logo"), crumbs = document.querySelectorAll(".breadcrumbs li a"), parent = crumbs.length ? crumbs[crumbs.length - 1] : null;
        fetchPage(target(home), true);
        setTimeout(function () { fetchPage(target(parent), false); }, 300);
        [].forEach.call(document.querySelectorAll(".nav__list > .nav__item > a"), function (a, i) { setTimeout(function () { fetchPage(target(a), false); }, 600 + i * 400); });
      });
      speculate();
      if (!("IntersectionObserver" in window)) return;
      var dwell = new WeakMap();
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var a = en.target;
          if (en.isIntersecting) {
            dwell.set(a, setTimeout(function () { io.unobserve(a); fetchPage(target(a), false); }, 900));
          } else { clearTimeout(dwell.get(a)); }
        });
      }, { threshold: 0.6 });
      idle(function () {
        [].slice.call(document.querySelectorAll("main .card__link, main .module a[href], .subnav a[href]")).slice(0, 40).forEach(function (a) { if (target(a)) io.observe(a); });
      });
    }
    // Browsers that support it (Chrome, Edge) are also told to keep the start page ready and to prepare a page completely
    // (prerender) as soon as the pointer has rested on its link for a moment, so opening it is instant. Same site only; the
    // pdf links, downloads, other tabs and the CMS are left out.
    function speculate() {
      try {
        if (!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports("speculationrules"))) return;
        var home = document.querySelector("a.logo"), homeUrl = target(home);
        var rules = {
          prerender: [{ where: { and: [{ selector_matches: "a[href^='/']" }, { not: { selector_matches: "[download], [target=_blank], [href$='.pdf'], [href*='/cms/'], [href*='/assets/'], [href*='#']" } }] }, eagerness: "moderate" }]
        };
        if (homeUrl) rules.prefetch = [{ urls: [homeUrl], eagerness: "immediate" }];
        var s = document.createElement("script");
        s.type = "speculationrules";
        s.textContent = JSON.stringify(rules);
        document.head.appendChild(s);
      } catch (e) { /* not supported: the fetch based warming above still works */ }
    }
    if (document.readyState === "complete") onActive(afterLoad); else window.addEventListener("load", function () { onActive(afterLoad); }, { once: true });
  })();

  // ---------- language suggestion (Baltic states) ----------
  // The country comes from the time zone of the browser: nothing is sent to anyone and nothing is stored about the visitor.
  // (cfg.suggest.geoEndpoint may name a lookup service instead: it is then asked for a country code only and the answer is not kept.)
  // Effects: (1) languages limited to some countries (data-geo) appear in the language menu; (2) a small prompt offers the local language and Russian.
  (function () {
    var sg = cfg.suggest;
    if (!sg) return;
    var KEY = "bk-lang-suggest";
    // Where is the visitor? No single browser signal is trusted: each adds points to a country and the best country wins when it reaches the threshold.
    //   time zone Europe/Vilnius, Riga, Tallinn ........ +3   (a zone of another country or place counts -3: the browser says the visitor is elsewhere)
    //   region of the language or regional setting (lt-LT) +2  (browser language list, and the regional format of the system)
    //   the language itself (lt, lv, et) ............... +1.5 if it is the first language, +0.5 further down (people abroad speak it too)
    //   the page they came from ends in .lt/.lv/.ee .... +2   (for example google.lt)
    //   ?geo=LT in the address ......................... decides (for trying it out)
    // A hardened browser that hides its time zone (UTC) and its languages simply gives no answer.
    function score(input, countries, threshold) {
      var pts = {}, elsewhere = false, k;
      function add(c, n) { pts[c] = (pts[c] || 0) + n; }
      if (input.forced && countries[input.forced]) return input.forced;
      var zone = input.zone || "";
      var zoneOf = "";
      for (k in countries) if ((countries[k].zones || []).indexOf(zone) >= 0) zoneOf = k;
      if (zoneOf) add(zoneOf, 3);
      else if (zone && !/^(UTC|GMT|Etc\/)/i.test(zone)) elsewhere = true;
      var seenRegion = {};
      (input.tags || []).forEach(function (tag, i) {
        var m = /^([a-z]{2,3})(?:-[a-z]{4})?(?:-([a-z]{2}|\d{3}))?(?:-|$)/i.exec(String(tag || ""));
        if (!m) return;
        var lang = m[1].toLowerCase(), region = (m[2] || "").toUpperCase();
        for (var c in countries) {
          if (region === c && !seenRegion[c]) { seenRegion[c] = 1; add(c, 2); }
          if (countries[c].language === lang && !seenRegion["l" + c]) { seenRegion["l" + c] = 1; add(c, i === 0 ? 1.5 : 0.5); }
        }
      });
      var host = String(input.referrerHost || "").toLowerCase();
      if (host) for (var t in countries) if (countries[t].tld && host.slice(-(countries[t].tld.length + 1)) === "." + countries[t].tld) add(t, 2);
      var best = "", top = 0;
      for (var p in pts) { var v = pts[p] - (elsewhere ? 3 : 0); if (v > top) { top = v; best = p; } }
      return top >= (threshold || 3) ? best : "";
    }
    function fromBrowser() {
      var tags = [], zone = "", host = "", forced = "";
      try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* no Intl */ }
      try { tags = (navigator.languages && navigator.languages.length ? [].slice.call(navigator.languages) : [navigator.language || ""]); } catch (e) { /* none */ }
      try { tags.push(Intl.DateTimeFormat().resolvedOptions().locale, Intl.NumberFormat().resolvedOptions().locale); } catch (e) { /* none */ }
      try { var r = document.referrer && new URL(document.referrer); if (r && r.hostname !== location.hostname) host = r.hostname; } catch (e) { /* none */ }
      try { var q = /[?&]geo=([A-Za-z]{2})(?:&|#|$)/.exec(location.search); if (q) forced = q[1].toUpperCase(); } catch (e) { /* none */ }
      return score({ zone: zone, tags: tags, referrerHost: host, forced: forced }, sg.countries || {}, sg.threshold);
    }
    function lookup(done) {
      if (!sg.geoEndpoint || !window.fetch) return done(fromBrowser());
      fetch(sg.geoEndpoint, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) { return r.json(); })
        .then(function (j) { done(String(j.country || j.country_code || j.countryCode || "").toUpperCase() || fromBrowser()); })
        .catch(function () { done(fromBrowser()); });
    }
    function reveal(country) {
      document.querySelectorAll("[data-geo]").forEach(function (li) {
        if ((" " + li.getAttribute("data-geo") + " ").indexOf(" " + country + " ") >= 0) li.removeAttribute("hidden");
      });
    }
    function suggest(country) {
      var want = (sg.regions || {})[country];
      if (!want || document.querySelector(".lsug")) return;
      try { if (sessionStorage.getItem(KEY)) return; } catch (e) { /* no storage: the prompt simply shows every time */ }
      var cur = (document.documentElement.lang || "").slice(0, 2);
      if (want.indexOf(cur) >= 0) return; // already reading one of the offered languages
      var links = [];
      want.forEach(function (code) {
        var a = document.querySelector('.lang__list a[lang="' + code + '"], .nav__langs a[lang="' + code + '"]');
        if (!a) return;
        var img = a.querySelector("img");
        links.push({ code: code, href: a.getAttribute("href"), flag: img ? img.getAttribute("src") : "" });
      });
      if (!links.length) return;
      var box = document.createElement("div");
      box.className = "lsug";
      box.setAttribute("role", "region");
      box.setAttribute("aria-label", ui.language || "Language");
      box.innerHTML = '<svg class="lsug__globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.8 3.9 5.8 3.9 9s-1.3 6.2-3.9 9c-2.6-2.8-3.9-5.8-3.9-9s1.3-6.2 3.9-9z"/></svg>' +
        '<button type="button" class="lsug__x" aria-label="' + esc((sg.close || {})[links[0].code] || "x") + '">&times;</button>' +
        '<ul class="lsug__list">' + links.map(function (l) {
          return '<li><a href="' + esc(l.href) + '" hreflang="' + esc(l.code) + '" lang="' + esc(l.code) + '" data-lsug="' + esc(l.code) + '">' +
            (l.flag ? '<img src="' + esc(l.flag) + '" alt="" width="22" height="15">' : "") + "<span>" + esc((sg.read || {})[l.code] || l.code) + "</span></a></li>";
        }).join("") + "</ul>";
      function remember() { try { sessionStorage.setItem(KEY, "1"); } catch (e) { /* ignore */ } }
      box.addEventListener("click", function (e) {
        if (e.target.closest(".lsug__x")) { remember(); box.classList.remove("is-in"); setTimeout(function () { box.remove(); }, 300); }
        else if (e.target.closest("[data-lsug]")) remember();
      });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && box.parentNode) { remember(); box.remove(); } });
      document.body.appendChild(box);
      requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add("is-in"); }); });
    }
    onActive(function () { lookup(function (country) { if (!country) return; reveal(country); setTimeout(function () { suggest(country); }, 900); }); });
  })();

  // ---------- consent + analytics (off unless configured; nothing stored otherwise) ----------
  var a = cfg.analytics;
  if (!a || !a.id) return;
  var KEY = "bk_consent_v1";
  function read() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function write(v) { try { localStorage.setItem(KEY, JSON.stringify({ analytics: v, ts: Date.now() })); } catch (e) { /* private mode */ } }
  function loadGA() {
    if (window.__bkGA) return;
    window.__bkGA = true;
    window["ga-disable-" + a.id] = false;
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
    gtag("js", new Date());
    gtag("config", a.id, { anonymize_ip: true, allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(a.id);
    document.head.appendChild(s);
  }
  function revoke() {
    window["ga-disable-" + a.id] = true;
    document.cookie.split(";").forEach(function (c) {
      var n = c.split("=")[0].trim();
      if (/^_ga/.test(n) || n === "_gid") {
        document.cookie = n + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
        document.cookie = n + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=." + location.hostname.replace(/^www\./, "");
      }
    });
  }
  var banner;
  function hide() { if (banner) { banner.remove(); banner = null; } }
  function show() {
    if (banner) return;
    banner = document.createElement("section");
    banner.className = "consent";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-labelledby", "consent-title");
    banner.innerHTML = '<h2 id="consent-title">' + esc(ui.title || "Cookies") + "</h2><p>" + esc(ui.text || "") +
      (cfg.privacy ? ' <a href="' + esc(cfg.privacy) + '">' + esc(ui.policy || "") + "</a>" : "") + '</p><div class="consent__actions">' +
      '<button type="button" class="btn" data-c="reject">' + esc(ui.reject || "Avvisa") + '</button>' +
      '<button type="button" class="btn" data-c="accept">' + esc(ui.accept || "Godkänn") + "</button></div>";
    banner.addEventListener("click", function (e) {
      var c = e.target.getAttribute && e.target.getAttribute("data-c");
      if (!c) return;
      if (c === "accept") { write(true); loadGA(); } else { write(false); revoke(); }
      hide();
    });
    document.body.appendChild(banner);
  }
  var saved = read();
  if (saved && saved.analytics === true) onActive(loadGA);
  else if (!saved) show();
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-consent-open]")) show();
  });
})();

// ---------- live page head: a quiet graphite field with formwork tie points; a few small orange squares (the logo's square) light up and fade, one faint warm glow drifts, scrolling adds a little parallax. Nothing is loaded and it pauses out of view ----------
(function () {
  var heads = document.querySelectorAll(".page-head:not(.page-head--center), .hero--home");
  if (!heads.length || !window.HTMLCanvasElement) return;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  [].forEach.call(heads, function (head) {
    var cv = document.createElement("canvas"); cv.className = "page-head__fx"; cv.setAttribute("aria-hidden", "true"); head.insertBefore(cv, head.firstChild);
    var ctx = cv.getContext("2d"); if (!ctx) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = 0, H = 0, G = 28, cols = 0, rows = 0, lit = [], on = true, last = 0, raf = 0, T = 0, sy = 0;
    function ease(x) { return x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x); }
    // a lit square lives on a grid node in the right-hand part, fades in, holds and fades out over 5 to 9 seconds
    function spark(any) { var c = Math.floor(cols * (0.62 + Math.random() * 0.36)), r = Math.floor(Math.random() * rows); return { c: c, r: r, t: any ? Math.random() : 0, d: 5000 + Math.random() * 4000, s: Math.random() < 0.25 ? 6 : 4 }; }
    function size() {
      var r = head.getBoundingClientRect(); W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px"; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      G = W < 640 ? 22 : 28; cols = Math.ceil(W / G) + 1; rows = Math.ceil(H / G) + 2;
      var n = Math.max(3, Math.min(9, Math.round(W / 170))); while (lit.length < n) lit.push(spark(true)); lit.length = n;
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      // one faint warm glow, drifting very slowly in the upper right
      var gx = W * (0.8 + 0.05 * Math.sin(T / 9000)), gyy = H * (0.1 + 0.12 * Math.cos(T / 11000)) - sy * 0.15, gr = Math.max(W, H) * 0.55;
      var g = ctx.createRadialGradient(gx, gyy, 0, gx, gyy, gr);
      g.addColorStop(0, "rgba(243,125,3,0.13)"); g.addColorStop(0.45, "rgba(243,125,3,0.05)"); g.addColorStop(1, "rgba(243,125,3,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // formwork tie points: quiet behind the text on the left, a little clearer to the right
      var off = (sy * 0.12) % G;
      for (var c = 0; c < cols; c++) {
        var x = c * G + G / 2, fx = ease((x / W - 0.25) / 0.6);
        if (fx <= 0.02) continue;
        ctx.fillStyle = "rgba(255,255,255," + (0.11 * fx).toFixed(3) + ")";
        for (var r = -1; r < rows; r++) { var y = r * G + G / 2 - off; ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5); }
      }
      // the lit squares
      for (var i = 0; i < lit.length; i++) {
        var s = lit[i], p = s.t, a = p < 0.3 ? ease(p / 0.3) : p > 0.7 ? ease((1 - p) / 0.3) : 1;
        var lx = s.c * G + G / 2, ly = s.r * G + G / 2 - off;
        ctx.fillStyle = "rgba(243,125,3," + (0.18 * a).toFixed(3) + ")"; ctx.fillRect(lx - s.s * 1.6, ly - s.s * 1.6, s.s * 3.2, s.s * 3.2);
        ctx.fillStyle = "rgba(243,125,3," + (0.9 * a).toFixed(3) + ")"; ctx.fillRect(lx - s.s / 2, ly - s.s / 2, s.s, s.s);
      }
    }
    function frame(t) {
      var dt = Math.min(48, t - (last || t)) || 16; last = t; T += dt; sy = window.scrollY;
      if (!cv.offsetWidth) { if (on && !reduce) raf = requestAnimationFrame(frame); return; }
      for (var i = 0; i < lit.length; i++) { lit[i].t += dt / lit[i].d; if (lit[i].t >= 1) lit[i] = spark(false); }
      draw();
      if (on && !reduce) raf = requestAnimationFrame(frame);
    }
    size();
    if (reduce) { lit.forEach(function (s) { s.t = 0.5; }); draw(); }
    else if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { on = e[0].isIntersecting; cancelAnimationFrame(raf); if (on) { last = 0; raf = requestAnimationFrame(frame); } }).observe(head);
    else raf = requestAnimationFrame(frame);
    window.addEventListener("resize", function () { if (cv.offsetWidth) { size(); draw(); } });
  });
})();

// ---------- article reading bar: appears under the header once the title has scrolled away; shows the current section,
// a contents menu, print and an eased progress line that measures the article text only and runs a little ahead of the reader ----------
(function () {
  var page = document.querySelector(".page--article"), prose = page && page.querySelector(".prose"), head = document.querySelector(".ahead");
  if (!prose || !head) return;
  var header = document.querySelector(".site-header"), L = { c: head.getAttribute("data-l-contents") || "Innehåll", ok: head.getAttribute("data-l-copied") || "Kopierad", p: head.getAttribute("data-l-print") || "Skriv ut" };
  var hs = [].filter.call(prose.children, function (n) { return n.tagName === "H2" && n.id; });
  var title = (head.querySelector(".ahead__h") || {}).textContent || "";
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target : null; if (!t) return;
    if (t.closest("[data-print]")) { e.preventDefault(); window.print(); return; }
    var c = t.closest("[data-copy]");
    if (c) {
      e.preventDefault();
      var url = location.href.split("#")[0], lab = c.querySelector("span"), old = lab ? lab.textContent : "";
      var done = function () { if (lab) { lab.textContent = L.ok; setTimeout(function () { lab.textContent = old; }, 1800); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () {}); else { var ta = document.createElement("textarea"); ta.value = url; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (x) {} ta.remove(); }
    }
  });
  var bar = document.createElement("div"); bar.className = "rbar"; bar.setAttribute("role", "navigation"); bar.setAttribute("aria-label", L.c);
  bar.innerHTML = '<div class="container rbar__in"><p class="rbar__t"><span class="rbar__title"></span><span class="rbar__sec"></span></p><div class="rbar__act"><button type="button" class="abtn rbar__toc" aria-expanded="false">' + L.c + '</button><button type="button" class="abtn" data-print aria-label="' + L.p + '"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="9"/><path d="M7 14h10v7H7z"/></svg></button></div></div><ol class="rbar__menu" hidden></ol><i class="rbar__prog"><b></b></i>';
  document.body.appendChild(bar);
  bar.querySelector(".rbar__title").textContent = title;
  var sec = bar.querySelector(".rbar__sec"), menu = bar.querySelector(".rbar__menu"), tocBtn = bar.querySelector(".rbar__toc"), fill = bar.querySelector(".rbar__prog b"), links = [];
  hs.forEach(function (h) { var li = document.createElement("li"), a = document.createElement("a"); a.href = "#" + h.id; a.textContent = h.textContent; li.appendChild(a); menu.appendChild(li); links.push(a); });
  if (!hs.length) tocBtn.hidden = true;
  tocBtn.addEventListener("click", function () { var open = menu.hidden; menu.hidden = !open; tocBtn.setAttribute("aria-expanded", open ? "true" : "false"); });
  menu.addEventListener("click", function (e) { if (e.target.closest("a")) { menu.hidden = true; tocBtn.setAttribute("aria-expanded", "false"); } });
  var ticking = false;
  function upd() {
    ticking = false;
    var top = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0; bar.style.top = top + "px";
    var hb = head.getBoundingClientRect().bottom, on = hb < top + 10;
    bar.classList.toggle("is-on", on); if (!on && !menu.hidden) { menu.hidden = true; tocBtn.setAttribute("aria-expanded", "false"); }
    var cur = -1; hs.forEach(function (h, i) { if (h.getBoundingClientRect().top < top + 110) cur = i; });
    sec.textContent = cur >= 0 ? hs[cur].textContent : ""; links.forEach(function (a, i) { a.classList.toggle("is-on", i === cur); });
    var r = prose.getBoundingClientRect(), stop = prose.querySelector(".cta"), end = stop ? stop.getBoundingClientRect().top : r.bottom;
    var line = top + (window.innerHeight - top) * 0.55, total = end - r.top, p = total > 0 ? Math.min(1, Math.max(0, (line - r.top) / total)) : 1;
    fill.style.transform = "scaleX(" + (Math.log(1 + 9 * p) / Math.log(10)).toFixed(4) + ")";
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
  window.addEventListener("resize", upd);
  upd();
})();

// ---------- gentle entrances: sections fade up as they come into view (skipped with reduced motion or without IntersectionObserver) ----------
(function () {
  if (!("IntersectionObserver" in window) || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
  var els = document.querySelectorAll(".page-body .prose > *:not(.pgroup):not(.pfilter), .intro__inner, section.logorow, .cta > .container");
  if (!els.length) return;
  document.documentElement.classList.add("js-rv");
  var io = new IntersectionObserver(function (entries) { entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("rv-in"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });
  [].forEach.call(els, function (el) { var r = el.getBoundingClientRect(); el.classList.add("rv"); if (r.top < window.innerHeight * 0.95) el.classList.add("rv-in"); else io.observe(el); });
})();

// printing: open folded answers and details so the printout is complete
window.addEventListener("beforeprint", function () { [].forEach.call(document.querySelectorAll(".page--article details:not([open])"), function (d) { d.setAttribute("open", ""); d.setAttribute("data-print-opened", ""); }); });
window.addEventListener("afterprint", function () { [].forEach.call(document.querySelectorAll("details[data-print-opened]"), function (d) { d.removeAttribute("open"); d.removeAttribute("data-print-opened"); }); });

// ---------- history timeline: the line fills as you scroll, each step lights up when it reaches the middle of the screen ----------
(function () {
  var lists = document.querySelectorAll(".tline__list");
  if (!lists.length) return;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && "IntersectionObserver" in window) document.documentElement.classList.add("js-tl");
  [].forEach.call(lists, function (list) {
    var items = [].slice.call(list.querySelectorAll(".tline__i")), fill = list.querySelector(".tline__fill");
    items.forEach(function (it) { [].forEach.call(it.querySelectorAll(".tline__brands li"), function (b, k) { b.style.setProperty("--b", k); }); });
    var ticking = false;
    function upd() {
      ticking = false;
      var r = list.getBoundingClientRect(), mid = window.innerHeight * 0.62;
      var p = Math.max(0, Math.min(1, (mid - r.top) / Math.max(1, r.height)));
      if (fill) fill.style.setProperty("--tl", p.toFixed(4));
      items.forEach(function (it) { var n = it.querySelector(".tline__node").getBoundingClientRect(); if (n.top < mid || reduce) it.classList.add("is-on"); });
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    window.addEventListener("resize", upd);
    upd();
  });
})();

// ---------- "what we help with": tabs; without scripts every group is shown ----------
(function () {
  var boxes = document.querySelectorAll(".xpl");
  if (!boxes.length) return;
  document.documentElement.classList.add("js-xpl");
  [].forEach.call(boxes, function (box) {
    var tabs = [].slice.call(box.querySelectorAll(".xpl__tab")), panels = [].slice.call(box.querySelectorAll(".xpl__p"));
    function show(i, focus) {
      tabs.forEach(function (t, k) { var on = k === i; t.classList.toggle("is-on", on); t.setAttribute("aria-selected", on ? "true" : "false"); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
      panels.forEach(function (p, k) { p.classList.toggle("is-on", k === i); });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { show(i); });
      t.addEventListener("keydown", function (e) { var d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); show((i + d + tabs.length) % tabs.length, true); } });
    });
    show(0);
  });
})();

// ---------- home: the spotlight walks through the makers' logos; the lit logo shows in full colour and the photo and text beside it follow ----------
(function () {
  var box = document.querySelector(".lgrid");
  if (!box) return;
  var links = [].slice.call(box.querySelectorAll(".lgrid__a")), show = document.querySelector(".lshow");
  var pics = show ? [].slice.call(show.querySelectorAll(".lshow__pic")) : [], caps = [].slice.call(box.querySelectorAll(".lshow__cap"));
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var k = 0, timer = 0, paused = false, seen = false, STEP = 3200;
  // the field behind the panel (shown by the banner takes A1-A4): one blurred layer per photo, cross-faded, and a tint from the logo colour
  var intro = box.closest(".intro--home"), amb = null, layers = [], tint = null, colours = {};
  if (intro && pics.length) {
    amb = document.createElement("div"); amb.className = "lamb"; amb.setAttribute("aria-hidden", "true");
    layers = pics.map(function (p) {
      var im = p.querySelector("img"), l = document.createElement("span"); l.className = "lamb__l";
      // the smallest version of the photo is enough for a blurred field
      var src = im ? (String(im.getAttribute("srcset") || "").split(",")[0].trim().split(/\s+/)[0] || im.getAttribute("src")) : "";
      if (src) l.setAttribute("data-src", src);
      amb.appendChild(l); return l;
    });
    tint = document.createElement("span"); tint.className = "lamb__tint"; amb.appendChild(tint);
    intro.insertBefore(amb, intro.firstChild); intro.classList.add("has-amb");
  }
  // the main colour of a logo: the average of its clearly coloured pixels (grey, white and black are left out)
  function logoColour(i) {
    if (colours[i] !== undefined) return colours[i];
    var im = links[i] && links[i].querySelector("img"), out = null;
    try {
      if (im && im.complete && im.naturalWidth) {
        var c = document.createElement("canvas"), W = 48, H = Math.max(8, Math.round(48 * im.naturalHeight / im.naturalWidth)); c.width = W; c.height = H;
        var g = c.getContext("2d"); g.drawImage(im, 0, 0, W, H);
        var d = g.getImageData(0, 0, W, H).data, r = 0, gg = 0, b = 0, n = 0;
        for (var q = 0; q < d.length; q += 4) {
          if (d[q + 3] < 140) continue;
          var mx = Math.max(d[q], d[q + 1], d[q + 2]), mn = Math.min(d[q], d[q + 1], d[q + 2]);
          if (mx - mn < 60 || mx < 50) continue;
          r += d[q]; gg += d[q + 1]; b += d[q + 2]; n++;
        }
        if (n > 6) out = "rgb(" + Math.round(r / n) + "," + Math.round(gg / n) + "," + Math.round(b / n) + ")";
      }
    } catch (e) { out = null; }
    if (im && im.complete) colours[i] = out;
    return out;
  }
  function ambient(i) {
    if (!amb) return;
    layers.forEach(function (l, j) {
      if (j === i && l.hasAttribute("data-src")) { l.style.backgroundImage = "url(" + JSON.stringify(l.getAttribute("data-src")) + ")"; l.removeAttribute("data-src"); }
      l.classList.toggle("is-on", j === i);
    });
    var col = logoColour(i);
    intro.style.setProperty("--mk", col || "rgb(150,140,130)"); // grey logos: a neutral warm grey
  }
  function light(i) {
    k = i;
    links.forEach(function (a, j) { a.classList.toggle("is-hot", j === i); });
    ambient(i);
    pics.forEach(function (p, j) { var on = j === i; p.classList.toggle("is-on", on); p.setAttribute("aria-hidden", on ? "false" : "true"); });
    caps.forEach(function (c, j) { c.classList.toggle("is-on", j === i); });
  }
  // the spotlight starts on a random logo and then moves with an even, fixed stride: every logo once per round, in the same rhythm,
  // and never to a neighbour of the last one (not along a row, not straight down a column), so it reads as calm, not as a line
  var stride = 1;
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function pickStride() {
    var n = links.length, cells = links.map(function (a) { var r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width || 1, h: r.height || 1 }; });
    var best = 1, bestScore = -Infinity;
    for (var s = 2; s < n - 1; s++) {
      if (gcd(s, n) !== 1) continue;
      var near = 0, sum = 0;
      for (var i = 0; i < n; i++) { var a = cells[i], b = cells[(i + s) % n], dx = Math.abs(a.x - b.x) / a.w, dy = Math.abs(a.y - b.y) / a.h; if (dx < 1.6 && dy < 1.6) near++; sum += Math.min(dx, 3) + Math.min(dy, 3); }
      // fewest neighbour steps first, then the steps closest to the golden share of the round (even spread), then larger jumps
      var score = -near * 1000 - Math.abs(s / n - 0.382) * 100 * Math.min(1, Math.abs(s / n - 0.618) * 10) + sum / n;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    stride = best;
  }
  function next() { return (k + stride) % links.length; }
  function run() { clearInterval(timer); if (reduce || paused || !seen) return; timer = setInterval(function () { light(next()); }, STEP); }
  links.forEach(function (a, i) {
    function on() { paused = true; clearInterval(timer); light(i); }
    function off() { paused = false; run(); }
    a.addEventListener("mouseenter", on); a.addEventListener("focus", on);
    a.addEventListener("mouseleave", off); a.addEventListener("blur", off);
  });
  if (show) { show.addEventListener("mouseenter", function () { paused = true; clearInterval(timer); }); show.addEventListener("mouseleave", function () { paused = false; run(); }); }
  box.classList.add("is-tour");
  pickStride();
  light(Math.floor(Math.random() * links.length));
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; run(); }, { threshold: 0.3 }).observe(box);
  else { seen = true; run(); }
})();

// ---------- header: when the menu and the tools no longer fit side by side, drop the quote button and use the short labels ----------
(function () {
  var hdr = document.querySelector(".site-header"), nav = hdr && hdr.querySelector(".nav__list"), tools = hdr && hdr.querySelector(".header-tools");
  if (!nav || !tools) return;
  var raf = 0;
  function fit() {
    raf = 0;
    hdr.classList.remove("is-tight");
    if (window.innerWidth <= 980) return;
    var last = nav.lastElementChild, gap = tools.getBoundingClientRect().left - (last ? last.getBoundingClientRect().right : nav.getBoundingClientRect().right);
    var wraps = [].some.call(nav.querySelectorAll(".nav__item > a"), function (l) { var r = document.createRange(); r.selectNodeContents(l); var rs = [].filter.call(r.getClientRects(), function (q) { return q.width > 0; }), top = rs.length ? rs[0].top : 0; return rs.some(function (q) { return Math.abs(q.top - top) > 4; }); });
    if (gap < 16 || wraps) hdr.classList.add("is-tight");
  }
  window.addEventListener("resize", function () { if (!raf) raf = requestAnimationFrame(fit); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  fit();
})();
