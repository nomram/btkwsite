/* "Futuristisk" look: small motion layer for css/future.css. Loaded only when <html data-look="future">.
   Nothing here changes content: a reading line in the header, HUD corners on the start banner,
   a soft light that follows the pointer over cards, and a short wipe when pictures scroll in. */
(function () {
  var d = document.documentElement;
  if (!d.hasAttribute("data-look")) return;
  function ready(f) { if (document.readyState !== "loading") f(); else document.addEventListener("DOMContentLoaded", f); }
  ready(function () {
    d.classList.add("fx-js");
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

    // reading line under the header: how far down the page you are
    var tick = false;
    function read() {
      tick = false;
      var max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      d.style.setProperty("--fx-read", Math.min(100, (scrollY / max) * 100).toFixed(2) + "%");
    }
    addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(read); } }, { passive: true });
    read();

    // the scan line in the banners travels their full height
    function heights() { [].forEach.call(document.querySelectorAll(".page-head, .hero"), function (h) { h.style.setProperty("--fx-h", h.offsetHeight + "px"); }); }
    heights(); addEventListener("resize", heights);

    // start banner: corner marks and a small live clock
    var hero = document.querySelector(".hero--home");
    if (hero) {
      var hud = document.createElement("div"); hud.className = "fx-hud"; hud.setAttribute("aria-hidden", "true");
      hud.innerHTML = "<i></i><i></i><i></i><i></i><b></b>";
      hero.appendChild(hud);
      var clock = hud.querySelector("b");
      var two = function (n) { return (n < 10 ? "0" : "") + n; };
      var run = function () { var t = new Date(); clock.textContent = two(t.getHours()) + ":" + two(t.getMinutes()) + ":" + two(t.getSeconds()); };
      run(); if (!reduce) setInterval(run, 1000);
    }

    // card facts such as "Flöde: 1.5 m³/h" read as a readout: label left, value right (same text, only split for layout)
    [].forEach.call(document.querySelectorAll(".card__li"), function (li) {
      if (li.children.length) return;
      var t = li.textContent, i = t.indexOf(":");
      if (i < 1 || i > 28 || !t.slice(i + 1).trim()) return;
      var k = document.createElement("span"), v = document.createElement("span");
      k.className = "fx-k"; k.textContent = t.slice(0, i).trim();
      v.className = "fx-v"; v.textContent = t.slice(i + 1).trim();
      var sr = document.createElement("span"); sr.className = "sr-only"; sr.textContent = ": ";
      li.textContent = ""; li.appendChild(k); li.appendChild(sr); li.appendChild(v); li.classList.add("fx-kv");
    });

    // a soft light that follows the pointer over cards
    var SEL = ".card, .acard, .rmin__a, .rel__item, .module";
    if (window.matchMedia && matchMedia("(hover: hover)").matches) {
      document.addEventListener("pointermove", function (e) {
        var c = e.target.closest && e.target.closest(SEL); if (!c) return;
        var r = c.getBoundingClientRect();
        c.style.setProperty("--mx", (e.clientX - r.left).toFixed(0) + "px");
        c.style.setProperty("--my", (e.clientY - r.top).toFixed(0) + "px");
      }, { passive: true });
    }

    // pictures below the first screen are revealed with a short wipe (desktop only; phones stay instant)
    if (!reduce && "IntersectionObserver" in window && innerWidth > 760) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
      }, { rootMargin: "0px 0px -8% 0px" });
      [].forEach.call(document.querySelectorAll(".card__media, .module__media, .acard__media, .rmin__pic, main .figure, .lshow__stack"), function (el) {
        if (el.getBoundingClientRect().top < innerHeight) return;
        el.classList.add("fx-wipe"); io.observe(el);
      });
    }
  });
})();
