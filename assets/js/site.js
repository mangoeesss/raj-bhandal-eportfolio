/* Site motion: preloader, page curtain, smooth wheel scroll, reveals, scrub text,
   marquees, horizontal pin, counters, cursor, magnetic buttons, menu, theme switching. */
(() => {
  "use strict";
  const doc = document.documentElement, body = document.body;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  doc.classList.remove("no-js"); doc.classList.add("js");

  /* ---------- text splitting ---------- */
  function splitWords(el) {
    let i = 0;
    const walk = node => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(" ")); return; }
            const w = document.createElement("span"); w.className = "w";
            const wi = document.createElement("span"); wi.className = "wi"; wi.textContent = p;
            wi.style.transitionDelay = Math.min(i++ * 0.035, 0.9) + "s";
            w.appendChild(wi); frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    };
    walk(el);
  }
  function splitScrub(el) {
    const words = [];
    const walk = node => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(" ")); return; }
            const s = document.createElement("span"); s.className = "sw"; s.textContent = p; words.push(s); frag.appendChild(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el); el.classList.add("scrub"); return words;
  }
  function splitChars(el) {
    const txt = el.textContent; el.textContent = "";
    const sr = document.createElement("span"); sr.className = "sr"; sr.textContent = txt; el.appendChild(sr);
    [...txt].forEach((c, i) => { const s = document.createElement("span"); s.className = "ch"; s.setAttribute("aria-hidden", "true"); s.textContent = c === " " ? " " : c; s.style.transitionDelay = (0.25 + i * 0.045) + "s"; el.appendChild(s); });
  }
  $$("[data-split]").forEach(splitWords);
  $$("[data-chars]").forEach(splitChars);
  $$("[data-wipe]").forEach(el => { el.classList.add("wipe"); el.innerHTML = `<span class="wipe-t">${el.innerHTML}</span>`; });
  const scrubs = $$("[data-scrub]").map(el => ({ el, words: splitScrub(el) }));

  /* ---------- reveal observer ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px" });
  $$("[data-split],[data-reveal],[data-wipe],.stat,.step").forEach(el => io.observe(el));

  /* ---------- theme by section ---------- */
  const themed = $$("[data-theme]").filter(el => el !== body);
  const tio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) body.dataset.theme = e.target.dataset.theme; }), { rootMargin: "-50% 0px -50% 0px" });
  themed.forEach(el => tio.observe(el));

  /* ---------- counters ---------- */
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; cio.unobserve(e.target);
    const el = e.target, to = +el.dataset.countTo, from = +(el.dataset.countFrom || 0), dur = 1800, t0 = performance.now();
    if (reduce) { el.textContent = to; return; }
    const tick = now => { const p = clamp((now - t0) / dur, 0, 1), k = 1 - Math.pow(1 - p, 4); el.textContent = Math.round(from + (to - from) * k); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  $$("[data-count-to]").forEach(el => cio.observe(el));

  /* ---------- smooth wheel scroll ---------- */
  const smooth = { on: fine && !reduce, target: scrollY, cur: scrollY, active: false };
  const maxScroll = () => doc.scrollHeight - innerHeight;
  if (smooth.on) {
    addEventListener("wheel", e => {
      if (e.ctrlKey || body.classList.contains("menu-open") || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (e.target.closest && e.target.closest("[data-native-scroll]")) return;
      e.preventDefault();
      const d = e.deltaY * (e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? innerHeight : 1);
      if (!smooth.active) smooth.target = smooth.cur = scrollY;
      smooth.target = clamp(smooth.target + d, 0, maxScroll()); smooth.active = true;
    }, { passive: false });
    addEventListener("keydown", () => { smooth.active = false; });
    addEventListener("pointerdown", () => { smooth.active = false; });
  }
  function scrollToY(y) {
    y = clamp(y, 0, maxScroll());
    if (smooth.on) { if (!smooth.active) smooth.cur = scrollY; smooth.target = y; smooth.active = true; }
    else scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" });
  }
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const id = a.getAttribute("href"); if (id === "#") return;
    const t = id === "#top" ? body : $(id); if (!t) return;
    e.preventDefault(); closeMenu();
    scrollToY(id === "#top" ? 0 : t.getBoundingClientRect().top + scrollY - 70);
    history.replaceState(null, "", id === "#top" ? location.pathname : id);
  });

  /* ---------- marquees ---------- */
  const marquees = $$("[data-marquee]").map(el => {
    const inner = $(".marquee-inner", el), unit = inner.innerHTML;
    let guard = 0; while (inner.scrollWidth < innerWidth * 2.2 && guard++ < 12) inner.insertAdjacentHTML("beforeend", unit);
    inner.insertAdjacentHTML("beforeend", inner.innerHTML);
    $$(".m", inner).forEach((m, i) => { if (i) m.setAttribute("aria-hidden", "true"); });
    return { el, inner, x: 0, dir: +(el.dataset.dir || -1), speed: +(el.dataset.speed || 40) };
  });

  /* ---------- horizontal pin ---------- */
  const pins = $$("[data-hscroll]").map(sec => ({ sec, track: $(".hpin-track", sec), bar: $(".hp-bar i", sec), count: $(".hp-count", sec), dist: 0, panels: $$(".hp-panel", sec).length }));
  const desk = matchMedia("(min-width: 861px)");
  function layoutPins() {
    pins.forEach(p => {
      if (!desk.matches) { p.sec.style.height = ""; p.track.style.transform = ""; p.dist = 0; return; }
      p.dist = Math.max(0, p.track.scrollWidth - innerWidth);
      p.sec.style.height = (p.dist + innerHeight) + "px";
    });
  }

  /* ---------- timeline + parallax ---------- */
  const tls = $$("[data-progress]").map(el => ({ el, bar: $("i", el), host: el.parentElement }));
  const pars = $$("[data-parallax]").map(el => ({ el, k: +el.dataset.parallax }));
  const progress = $(".progress");

  /* ---------- header hide/solid ---------- */
  const hdr = $(".hdr"); let lastY = scrollY;

  /* ---------- main loop ---------- */
  let vel = 0, prevY = scrollY;
  function frame() {
    if (smooth.active) {
      smooth.cur += (smooth.target - smooth.cur) * 0.1;
      if (Math.abs(smooth.target - smooth.cur) < 0.4) { smooth.cur = smooth.target; smooth.active = false; }
      scrollTo(0, smooth.cur);
    }
    const y = scrollY, vh = innerHeight;
    vel = vel * 0.85 + (y - prevY) * 0.15; prevY = y;

    if (progress) progress.style.transform = `scaleX(${clamp(y / Math.max(1, maxScroll()), 0, 1)})`;
    if (hdr) {
      hdr.classList.toggle("solid", y > vh * 0.6);
      if (!body.classList.contains("menu-open")) hdr.classList.toggle("hide", y > lastY + 2 && y > vh * 0.9);
      if (y < lastY - 2) hdr.classList.remove("hide");
      lastY = y;
    }
    if (!reduce) {
      marquees.forEach(m => {
        const half = m.inner.scrollWidth / 2; if (!half) return;
        m.x += m.dir * (m.speed / 60 + Math.abs(vel) * 0.35);
        if (m.x <= -half) m.x += half; if (m.x > 0) m.x -= half;
        m.inner.style.transform = `translate3d(${m.x}px,0,0) skewX(${clamp(-vel * 0.12, -8, 8)}deg)`;
      });
      scrubs.forEach(s => {
        const r = s.el.getBoundingClientRect(), p = clamp((vh * 0.88 - r.top) / (r.height + vh * 0.35), 0, 1), n = s.words.length;
        s.words.forEach((w, i) => { const o = clamp(p * n * 1.15 - i, 0, 1); w.style.opacity = 0.16 + o * 0.84; });
      });
      pins.forEach(p => {
        if (!p.dist) return;
        const r = p.sec.getBoundingClientRect(), pr = clamp(-r.top / p.dist, 0, 1);
        p.track.style.transform = `translate3d(${-pr * p.dist}px,0,0)`;
        if (p.bar) p.bar.style.transform = `scaleX(${pr})`;
        if (p.count) p.count.textContent = String(Math.min(p.panels, 1 + Math.floor(pr * p.panels * 0.999))).padStart(2, "0") + " / " + String(p.panels).padStart(2, "0");
      });
      tls.forEach(t => { const r = t.host.getBoundingClientRect(); t.bar.style.transform = `scaleY(${clamp((vh * 0.55 - r.top) / r.height, 0, 1)})`; });
      pars.forEach(p => { const r = p.el.getBoundingClientRect(); const c = r.top + r.height / 2 - vh / 2; p.el.style.transform = `translate3d(0,${(-c * p.k).toFixed(1)}px,0)`; });
    }
    requestAnimationFrame(frame);
  }

  /* ---------- cursor ---------- */
  if (fine && !reduce) {
    const dot = document.createElement("div"), ring = document.createElement("div");
    dot.className = "cursor-dot"; ring.className = "cursor-ring"; ring.innerHTML = "<span></span>";
    body.append(dot, ring); const lab = $("span", ring);
    let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, seen = false;
    addEventListener("pointermove", e => { x = e.clientX; y = e.clientY; if (!seen) { seen = true; rx = x; ry = y; doc.classList.add("has-cursor"); } }, { passive: true });
    document.addEventListener("pointerleave", () => doc.classList.remove("has-cursor"));
    document.addEventListener("pointerenter", () => seen && doc.classList.add("has-cursor"));
    addEventListener("pointerdown", () => ring.classList.add("down")); addEventListener("pointerup", () => ring.classList.remove("down"));
    document.addEventListener("pointerover", e => {
      const l = e.target.closest("[data-cursor]"), h = e.target.closest("a,button,[role=button],summary");
      ring.classList.toggle("label", !!l); lab.textContent = l ? l.dataset.cursor : "";
      ring.classList.toggle("hover", !l && !!h);
    });
    const tick = () => { rx += (x - rx) * 0.18; ry += (y - ry) * 0.18; dot.style.transform = `translate3d(${x}px,${y}px,0)`; ring.style.transform = `translate3d(${rx}px,${ry}px,0)`; requestAnimationFrame(tick); };
    tick();
    $$("[data-magnetic]").forEach(el => {
      el.addEventListener("pointermove", e => { const r = el.getBoundingClientRect(); el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.22}px,${(e.clientY - r.top - r.height / 2) * 0.3}px)`; });
      el.addEventListener("pointerleave", () => { el.style.transition = "transform .6s cubic-bezier(.22,1,.36,1)"; el.style.transform = ""; setTimeout(() => el.style.transition = "", 600); });
    });
  }

  /* ---------- menu ---------- */
  const mbtn = $(".menu-btn"), menu = $("#menu");
  function closeMenu() { if (!body.classList.contains("menu-open")) return; body.classList.remove("menu-open"); mbtn && mbtn.setAttribute("aria-expanded", "false"); menu && menu.setAttribute("aria-hidden", "true"); }
  if (mbtn && menu) {
    mbtn.addEventListener("click", e => {
      const open = !body.classList.contains("menu-open"), viaKey = e.detail === 0;
      body.classList.toggle("menu-open", open); mbtn.setAttribute("aria-expanded", String(open)); menu.setAttribute("aria-hidden", String(!open));
      if (open) { hdr.classList.remove("hide"); if (viaKey) setTimeout(() => { const a = $("a", menu); a && a.focus({ preventScroll: true }); }, 400); }
    });
    addEventListener("keydown", e => { if (e.key === "Escape") { closeMenu(); mbtn.focus(); } });
  }

  /* ---------- page curtain ---------- */
  const curtain = $(".curtain");
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]"); if (!a || e.defaultPrevented) return;
    const href = a.getAttribute("href");
    if (a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || /^(mailto:|tel:|#|https?:)/.test(href) || !/\.html(#.*)?$|^\.\/?$/.test(href)) return;
    if (reduce || !curtain) return;
    e.preventDefault(); closeMenu();
    curtain.classList.remove("enter", "go"); void curtain.offsetWidth; curtain.classList.add("cover");
    setTimeout(() => { location.href = a.href; }, 820);
  });
  addEventListener("pageshow", e => { if (e.persisted && curtain) { curtain.classList.remove("cover"); body.classList.add("ready"); } });

  /* ---------- boot: preloader or curtain reveal ---------- */
  const pre = $(".preloader");
  const store = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return "1"; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  const firstVisit = !store.get("rb-seen");
  const start = () => { body.classList.add("ready"); layoutPins(); };
  function reveal() {
    if (curtain && !reduce && doc.classList.contains("curtain-in")) {
      curtain.classList.add("enter"); doc.classList.remove("curtain-in");
      requestAnimationFrame(() => requestAnimationFrame(() => curtain.classList.add("go")));
      setTimeout(() => curtain.classList.remove("enter", "go"), 1200);
    }
    doc.classList.remove("curtain-in");
    setTimeout(start, reduce ? 0 : 250);
  }
  if (pre && firstVisit && !reduce) {
    store.set("rb-seen", "1");
    const cnt = $(".pl-count", pre), bar = $(".pl-bar", pre), t0 = performance.now(), dur = 1500;
    let fontsReady = false; (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => fontsReady = true);
    const step = now => {
      let p = clamp((now - t0) / dur, 0, 1); if (!fontsReady) p = Math.min(p, 0.9);
      const k = 1 - Math.pow(1 - p, 3); cnt.textContent = String(Math.round(k * 100)).padStart(3, "0"); bar.style.transform = `scaleX(${k})`;
      if (p < 1) requestAnimationFrame(step); else { pre.classList.add("done"); setTimeout(start, 450); setTimeout(() => pre.remove(), 1200); }
    };
    requestAnimationFrame(step);
  } else { if (pre) pre.remove(); reveal(); }

  addEventListener("resize", () => { clearTimeout(window.__rz); window.__rz = setTimeout(layoutPins, 150); });
  addEventListener("load", layoutPins);
  layoutPins(); requestAnimationFrame(frame);
  window.__rb = true;

  /* ---------- fault explorer ---------- */
  const xp = $("#xp");
  if (xp) {
    const L = [["Overcurrent protection", "Reclosers and fuses (baseline)"], ["Relay HIF algorithm", "Waveform-based detection in the relay or recloser control"], ["RF monitoring", "Sensor network listening for arcing signatures"]];
    const C = { na: "Not needed", yes: "Responds", no: "Does not see it", maybe: "May detect", claim: "Vendor: detects + locates" };
    const F = [
      { k: "Bolted fault", d: "A low-impedance fault, such as a conductor falling onto another phase. Current is far above pickup.", s: [["yes", "Trips or blows quickly. This is the fault it's designed for."], ["na", "Overcurrent elements already clear it."], ["na", "Overcurrent protection already clears it, so this isn't its job."]] },
      { k: "Branch on the line", d: "Vegetation bridging a conductor to ground. High impedance, so the current can sit near normal load.", s: [["no", "Current is below ground pickup, so nothing operates."], ["maybe", "Depends on how strongly the arcing distorts the current waveform and on the settings."], ["claim", "Vendor states it detects the RF signature of arcing and estimates its location."]] },
      { k: "Wire down on dry ground", d: "A broken conductor lying energized on dry soil or vegetation. Often a high-impedance fault.", s: [["no", "Dry ground limits current below pickup in many cases."], ["maybe", "This is the case these algorithms are built for, but detection isn't guaranteed."], ["claim", "Vendor states it detects and locates arcing events."]] },
      { k: "Failing component", d: "A cracked insulator or degrading hardware before it fails. No fault current yet.", s: [["no", "No overcurrent exists until the component fails."], ["no", "There's no fault current yet, so there's nothing to detect."], ["claim", "Vendor states it detects pre-failure discharge activity, giving time to repair."]] }];
    const picks = $(".picks", xp), desc = $(".xp-desc", xp), lay = $(".layers", xp);
    picks.innerHTML = F.map((f, i) => `<button type="button" data-i="${i}" aria-pressed="false">${f.k}</button>`).join("");
    const show = i => {
      const f = F[i];
      $$("button", picks).forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.i === i)));
      desc.textContent = f.d;
      lay.innerHTML = L.map((l, j) => `<div class="layer"><div class="nm">${l[0]}<small>${l[1]}</small></div><span class="chip ${f.s[j][0]}">${C[f.s[j][0]]}</span><div class="why">${f.s[j][1]}</div></div>`).join("");
    };
    picks.addEventListener("click", e => { const b = e.target.closest("button"); if (b) show(+b.dataset.i); });
    show(1);
  }
})();
