/* Thermal dusk scene for <canvas data-thermal="hero|embers">.
   Static layers (sky, ridges, power line) are pre-rendered once per size;
   each frame composites them with mouse/scroll parallax, rising embers
   and current pulses running along the conductors. */
(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rng = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  // shared sprites
  const emberSprite = (() => {
    const c = mk(64, 64), g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,246,220,1)"); r.addColorStop(.18, "rgba(255,196,110,.95)");
    r.addColorStop(.42, "rgba(255,107,44,.45)"); r.addColorStop(1, "rgba(255,80,20,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return c;
  })();
  const grainTile = (() => {
    const c = mk(180, 180), g = c.getContext("2d"), d = g.createImageData(180, 180), R = rng(11);
    for (let i = 0; i < d.data.length; i += 4) { const v = R() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0); return c;
  })();

  function pine(g, x, y, ht, R) {
    const w = ht * (0.30 + R() * 0.12), tiers = 4 + (R() * 3 | 0);
    g.beginPath(); g.moveTo(x, y - ht);
    for (let k = 1; k <= tiers; k++) { const ty = y - ht + (ht * 0.92) * k / tiers, tw = w * (0.35 + 0.65 * k / tiers) / 2; g.lineTo(x + tw, ty); g.lineTo(x + tw * 0.45, ty - ht * 0.03); }
    g.lineTo(x + w * 0.06, y); g.lineTo(x - w * 0.06, y);
    for (let k = tiers; k >= 1; k--) { const ty = y - ht + (ht * 0.92) * k / tiers, tw = w * (0.35 + 0.65 * k / tiers) / 2; g.lineTo(x - tw * 0.45, ty - ht * 0.03); g.lineTo(x - tw, ty); }
    g.closePath(); g.fill();
  }

  class Thermal {
    constructor(cv) {
      this.cv = cv; this.ctx = cv.getContext("2d", { alpha: false });
      this.mode = cv.dataset.thermal || "hero";
      this.intensity = parseFloat(cv.dataset.intensity || "1");
      this.seed = parseInt(cv.dataset.seed || "7", 10);
      this.mx = 0; this.my = 0; this.tmx = 0; this.tmy = 0;
      this.visible = true; this.last = 0; this.t = 0; this.frameCost = 0;
      this.dprCap = 1.75; this.embers = []; this.pulses = []; this.nextPulse = 0.6;
      this.w = 0; this.h = 0;
      this.resize(true);
      let to; new ResizeObserver(() => { clearTimeout(to); to = setTimeout(() => this.resize(), 120); }).observe(cv);
      new IntersectionObserver(es => { this.visible = es[0].isIntersecting; if (this.visible) this.kick(); }, { rootMargin: "80px" }).observe(cv);
      addEventListener("pointermove", e => { this.tmx = e.clientX / innerWidth - 0.5; this.tmy = e.clientY / innerHeight - 0.5; }, { passive: true });
      document.addEventListener("visibilitychange", () => this.kick());
      this.loop = this.loop.bind(this);
      if (reduce) { this.render(0); } else this.kick();
    }
    kick() { if (!this.raf && !reduce && this.visible && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); } }

    resize(first) {
      const r = this.cv.getBoundingClientRect(); const w = Math.round(r.width), h = Math.round(r.height);
      if (!w || !h) return;
      if (!first && w === this.w && Math.abs(h - this.h) < 120) return;
      const dpr = Math.min(devicePixelRatio || 1, this.dprCap);
      this.w = w; this.h = h; this.dpr = dpr;
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
      this.build(); this.seedEmbers();
      if (reduce) this.render(0);
    }

    build() {
      const { w, h, dpr } = this, R = rng(this.seed), port = w < 760;
      const pad = this.pad = Math.round(w * 0.04);
      const HZ = this.HZ = h * (this.mode === "hero" ? (port ? 0.6 : 0.72) : 0.9);
      const gx = this.gx = w * (port ? 0.34 : 0.6);
      const S = (c, ww, hh) => { const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); return g; };

      // ---- sky + glows
      const sky = this.sky = mk(w * dpr, h * dpr), g = S(sky);
      if (this.mode === "hero") {
        const f = HZ / h, lg = g.createLinearGradient(0, 0, 0, h);
        [[0, "#06050a"], [.30 * f, "#140713"], [.54 * f, "#3a0b1a"], [.74 * f, "#7d1616"], [.89 * f, "#c43a0e"], [.97 * f, "#f26a1f"], [1.0 * f, "#ffb04a"], [Math.min(.99, 1.025 * f), "#ffd48a"], [1, "#1a0606"]]
          .forEach(([o, c]) => lg.addColorStop(clamp(o, 0, 1), c));
        g.fillStyle = lg; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        const ell = (x, y, rx, ry, stops) => { g.save(); g.translate(x, y); g.scale(1, ry / rx); const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx); stops.forEach(s => rg.addColorStop(s[0], s[1])); g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore(); };
        ell(gx, HZ, w * 0.62, h * 0.30, [[0, "rgba(255,190,110,.55)"], [.2, "rgba(255,120,40,.35)"], [.55, "rgba(196,58,14,.14)"], [1, "rgba(0,0,0,0)"]]);
        ell(gx, HZ, w * 0.12, h * 0.07, [[0, "rgba(255,248,226,.95)"], [.35, "rgba(255,214,138,.55)"], [1, "rgba(0,0,0,0)"]]);
        ell(w * 0.1, h * 0.12, w * 0.5, h * 0.42, [[0, "rgba(150,26,86,.22)"], [1, "rgba(0,0,0,0)"]]);
        const hb = g.createLinearGradient(0, HZ - h * 0.14, 0, HZ + h * 0.02);
        hb.addColorStop(0, "rgba(0,0,0,0)"); hb.addColorStop(.8, "rgba(255,120,40,.22)"); hb.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = hb; g.fillRect(0, HZ - h * 0.14, w, h * 0.16);
        g.globalCompositeOperation = "source-over";
      } else {
        const lg = g.createLinearGradient(0, 0, 0, h);
        lg.addColorStop(0, "#0a0f0c"); lg.addColorStop(.55, "#120c0a"); lg.addColorStop(1, "#2a0c08");
        g.fillStyle = lg; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        g.save(); g.translate(w * 0.5, h * 1.05); g.scale(1, 0.45);
        const rg = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.75);
        rg.addColorStop(0, "rgba(255,150,70,.55)"); rg.addColorStop(.35, "rgba(230,80,24,.25)"); rg.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = rg; g.beginPath(); g.arc(0, 0, w * 0.75, 0, TAU); g.fill(); g.restore();
        g.globalCompositeOperation = "source-over";
      }

      // glow sprite for breathing
      const gs = this.glow = mk(256, 256), gg = gs.getContext("2d"), grg = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
      grg.addColorStop(0, "rgba(255,200,120,.9)"); grg.addColorStop(.4, "rgba(255,110,40,.35)"); grg.addColorStop(1, "rgba(0,0,0,0)");
      gg.fillStyle = grg; gg.fillRect(0, 0, 256, 256);

      // ---- ridges
      const W2 = w + pad * 2;
      const ridgeY = (base, amp, k) => { const ph = [R() * TAU, R() * TAU, R() * TAU]; const fr = [1.6 + R(), 3.7 + R() * 2, 9 + R() * 5]; return x => base + amp * (0.55 * Math.sin(x / W2 * fr[0] * Math.PI + ph[0]) + 0.3 * Math.sin(x / W2 * fr[1] * Math.PI + ph[1]) + 0.15 * Math.sin(x / W2 * fr[2] * Math.PI + ph[2])) * k; };
      const drawRidge = (gc, fn, color, trees) => {
        gc.fillStyle = color; gc.beginPath(); gc.moveTo(0, h + 10);
        for (let x = 0; x <= W2; x += 6) gc.lineTo(x, fn(x));
        gc.lineTo(W2, h + 10); gc.closePath(); gc.fill();
        if (trees) { let x = R() * 10; while (x < W2) { const ht = trees[0] + R() * (trees[1] - trees[0]); if (R() < trees[2]) pine(gc, x, fn(x) + ht * 0.08, ht, R); x += trees[3] + R() * trees[4]; } }
      };
      if (this.mode === "hero") {
        const far = this.far = mk(W2 * dpr, h * dpr), fg = S(far);
        drawRidge(fg, ridgeY(HZ - h * 0.035, h * 0.045, 1), "#5c1621", null);
        drawRidge(fg, ridgeY(HZ + h * 0.005, h * 0.04, 1), "#3a0d16", [h * 0.012, h * 0.026, .8, 4, 9]);
        const near = this.near = mk(W2 * dpr, h * dpr), ng = S(near);
        drawRidge(ng, ridgeY(HZ + h * 0.06, h * 0.05, 1), "#1c070c", [h * 0.022, h * 0.05, .85, 5, 12]);
        // power line
        this.wires = this.drawLine(ng, port, pad);
        drawRidge(ng, ridgeY(h * (port ? 0.9 : 0.93), h * 0.035, 1), "#090306", null);
        // foreground tree clusters at the edges
        ng.fillStyle = "#050203";
        for (let i = 0; i < (port ? 5 : 9); i++) { const x = R() * W2 * 0.32, ht = h * (0.16 + R() * 0.22); pine(ng, x, h + h * 0.02, ht, R); }
      }

      // ---- overlay: scrims + vignette
      const ov = this.over = mk(w * dpr, h * dpr), og = S(ov);
      if (this.mode === "hero") {
        let lg = og.createLinearGradient(0, 0, w * (port ? 1 : 0.7), 0);
        lg.addColorStop(0, "rgba(6,4,6,.55)"); lg.addColorStop(1, "rgba(6,4,6,0)"); og.fillStyle = lg; og.fillRect(0, 0, w, h);
        lg = og.createLinearGradient(0, h * 0.5, 0, h); lg.addColorStop(0, "rgba(14,21,17,0)"); lg.addColorStop(.75, "rgba(14,21,17,.55)"); lg.addColorStop(1, "rgba(14,21,17,.96)");
        og.fillStyle = lg; og.fillRect(0, h * 0.5, w, h * 0.5);
        lg = og.createLinearGradient(0, 0, 0, h * 0.2); lg.addColorStop(0, "rgba(6,5,10,.55)"); lg.addColorStop(1, "rgba(6,5,10,0)"); og.fillStyle = lg; og.fillRect(0, 0, w, h * 0.2);
      }
      const vg = og.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.3, w * 0.5, h * 0.45, Math.max(w, h) * 0.85);
      vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.5)"); og.fillStyle = vg; og.fillRect(0, 0, w, h);
      this.grain = this.ctx.createPattern(grainTile, "repeat");
    }

    drawLine(g, port, pad) {
      const { w, h, gx, HZ } = this;
      const VP = { x: gx + w * 0.03 + pad, y: HZ - h * 0.004 };
      const bx = w * (port ? 0.84 : 0.88) + pad;
      const B0 = { x: bx, y: h * 1.08 }, T0 = { x: bx, y: h * (port ? 0.3 : 0.15) };
      const P = (p, s) => ({ x: VP.x + (p.x - VP.x) * s, y: VP.y + (p.y - VP.y) * s });
      const poles = [];
      for (let i = -1; i < 9; i++) {
        const s = Math.pow(0.6, i), b = P(B0, s), t = P(T0, s), hp = b.y - t.y;
        const armY = t.y + hp * 0.06, half = hp * 0.11;
        poles.push({ s, b, t, hp, armY, att: [{ x: t.x - half * 0.86, y: armY - hp * 0.028 }, { x: t.x, y: t.y - hp * 0.02 }, { x: t.x + half * 0.86, y: armY - hp * 0.028 }, { x: t.x - hp * 0.012, y: armY + hp * 0.2 }] });
      }
      const wires = [[], [], [], []];
      // conductors first (behind poles of the nearer span looks fine either way)
      for (let i = 0; i < poles.length - 1; i++) {
        const a = poles[i], b = poles[i + 1], sAvg = (a.s + b.s) / 2;
        for (let j = 0; j < 4; j++) {
          const A = a.att[j], B = b.att[j], d = Math.hypot(B.x - A.x, B.y - A.y), sag = d * (j === 3 ? 0.07 : 0.055);
          const C = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 + sag * 2 };
          wires[j].push({ A, C, B, s: sAvg });
          const lw = Math.max(0.45, 2.4 * sAvg * (h / 900));
          g.strokeStyle = "rgba(255,150,70,.30)"; g.lineWidth = lw + 1.6; g.beginPath(); g.moveTo(A.x, A.y); g.quadraticCurveTo(C.x, C.y, B.x, B.y); g.stroke();
          g.strokeStyle = "#0a0306"; g.lineWidth = lw; g.beginPath(); g.moveTo(A.x, A.y); g.quadraticCurveTo(C.x, C.y, B.x, B.y); g.stroke();
        }
      }
      // poles, far to near
      for (let i = poles.length - 1; i >= 0; i--) {
        const p = poles[i], pw = Math.max(1, 0.02 * p.hp), half = p.hp * 0.11, th = Math.max(1, p.hp * 0.014);
        const rim = g.createLinearGradient(p.t.x - pw, 0, p.t.x + pw, 0);
        const towardGlow = p.t.x > this.gx + pad ? 0 : 1;
        rim.addColorStop(towardGlow ? 1 : 0, "rgba(255,140,60,.55)"); rim.addColorStop(.5, "#0b0407"); rim.addColorStop(towardGlow ? 0 : 1, "#070205");
        g.fillStyle = rim;
        g.beginPath(); g.moveTo(p.t.x - pw * 0.42, p.t.y - p.hp * 0.01); g.lineTo(p.t.x + pw * 0.42, p.t.y - p.hp * 0.01); g.lineTo(p.b.x + pw * 0.55, p.b.y); g.lineTo(p.b.x - pw * 0.55, p.b.y); g.closePath(); g.fill();
        g.fillStyle = "#090307";
        g.fillRect(p.t.x - half, p.armY - th / 2, half * 2, th);
        g.strokeStyle = "#090307"; g.lineWidth = Math.max(0.6, th * 0.45);
        g.beginPath(); g.moveTo(p.t.x - half * 0.55, p.armY); g.lineTo(p.t.x, p.armY + p.hp * 0.06); g.lineTo(p.t.x + half * 0.55, p.armY); g.stroke();
        // insulators with ember rims
        p.att.slice(0, 3).forEach(a => {
          const ih = p.hp * 0.03, iw = Math.max(1, p.hp * 0.011);
          g.fillStyle = "#0d0508"; g.fillRect(a.x - iw / 2, a.y, iw, ih);
          g.strokeStyle = "rgba(255,170,90,.55)"; g.lineWidth = Math.max(0.4, iw * 0.25);
          for (let k = 1; k <= 3; k++) { g.beginPath(); g.moveTo(a.x - iw * 0.8, a.y + ih * k / 3.6); g.lineTo(a.x + iw * 0.8, a.y + ih * k / 3.6); g.stroke(); }
        });
        // transformer can on the third pole
        if (i === 2) { const cw = p.hp * 0.05, ch = p.hp * 0.08, cx = p.t.x + pw * 0.6, cy = p.armY + p.hp * 0.1; g.fillStyle = "#0b0407"; g.beginPath(); g.roundRect ? g.roundRect(cx, cy, cw, ch, cw * 0.2) : g.rect(cx, cy, cw, ch); g.fill(); g.strokeStyle = "rgba(255,150,70,.35)"; g.lineWidth = 1; g.stroke(); }
      }
      return wires.slice(0, 3);
    }

    seedEmbers() {
      const { w, h } = this, R = Math.random, n = Math.round((this.mode === "hero" ? 150 : 70) * this.intensity * clamp(w * h / 1.3e6, 0.45, 1.6));
      this.embers = Array.from({ length: n }, () => this.spawn(true, R));
    }
    spawn(anywhere, R = Math.random) {
      const { w, h } = this, big = R() < 0.07, base = this.mode === "hero" ? this.HZ : h;
      return {
        x: this.mode === "hero" ? (R() < 0.6 ? this.gx + (R() - 0.5) * w * 0.9 : R() * w) : R() * w,
        y: anywhere ? R() * h : base + R() * (h - base + 20),
        vy: -(14 + R() * 46) * (big ? 1.8 : 1), vx: (R() - 0.35) * 10,
        r: big ? 3 + R() * 5 : 0.5 + R() * 1.9, a: big ? 0.18 + R() * 0.15 : 0.45 + R() * 0.55,
        ph: R() * TAU, wob: 6 + R() * 22, fs: 2 + R() * 6, big
      };
    }

    loop(now) {
      this.raf = 0;
      if (!this.visible || document.hidden) return;
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
      const t0 = performance.now();
      this.render(dt);
      const cost = performance.now() - t0; this.frameCost = this.frameCost * 0.95 + cost * 0.05;
      if (this.frameCost > 9 && this.dprCap > 1) { this.dprCap = 1; this.frameCost = 0; this.resize(true); }
      this.raf = requestAnimationFrame(this.loop);
    }

    render(dt) {
      const { ctx, w, h, dpr, t } = this;
      this.mx += (this.tmx - this.mx) * 0.05; this.my += (this.tmy - this.my) * 0.05;
      const rect = this.cv.getBoundingClientRect(); const sp = clamp(-rect.top / Math.max(1, rect.height), 0, 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.drawImage(this.sky, 0, 0, w, h);
      if (this.mode === "hero") {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.16 + 0.08 * Math.sin(t * 0.7) + 0.04 * Math.sin(t * 2.3);
        ctx.drawImage(this.glow, this.gx - w * 0.45, this.HZ - h * 0.16, w * 0.9, h * 0.32);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
        const fx = -this.pad + this.mx * 10, nx = -this.pad + this.mx * 26;
        ctx.drawImage(this.far, fx, sp * h * 0.06 + this.my * 4, w + this.pad * 2, h);
        ctx.drawImage(this.near, nx, sp * h * 0.14 + this.my * 8, w + this.pad * 2, h);
        this.drawPulses(dt, nx, sp * h * 0.14 + this.my * 8);
      }
      this.drawEmbers(dt);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.drawImage(this.over, 0, 0, w, h);
      ctx.globalAlpha = 0.055; ctx.globalCompositeOperation = "overlay";
      const ox = (Math.random() * 180) | 0, oy = (Math.random() * 180) | 0;
      ctx.translate(-ox, -oy); ctx.fillStyle = this.grain; ctx.fillRect(0, 0, w + 180, h + 180); ctx.translate(ox, oy);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }

    drawEmbers(dt) {
      const { ctx, w, h, t } = this; ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < this.embers.length; i++) {
        const e = this.embers[i];
        e.y += e.vy * dt; e.x += (e.vx + Math.sin(t * 0.8 + e.ph) * e.wob * 0.6) * dt + this.mx * (e.big ? -0.6 : -0.15);
        if (e.y < -20 || e.x < -40 || e.x > w + 40) { this.embers[i] = this.spawn(false); continue; }
        const life = clamp(e.y / h, 0, 1), fl = 0.65 + 0.35 * Math.sin(t * e.fs + e.ph);
        ctx.globalAlpha = e.a * fl * (0.25 + life * 0.75);
        const s = e.r * 8; ctx.drawImage(emberSprite, e.x - s / 2, e.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }

    drawPulses(dt, ox, oy) {
      if (!this.wires) return;
      const { ctx } = this;
      this.nextPulse -= dt;
      if (this.nextPulse <= 0) { this.pulses.push({ j: (Math.random() * 3) | 0, u: 0, sp: 0.55 + Math.random() * 0.35 }); this.nextPulse = 1.6 + Math.random() * 2.4; }
      ctx.globalCompositeOperation = "lighter";
      this.pulses = this.pulses.filter(p => {
        const chain = this.wires[p.j]; p.u += p.sp * dt;
        if (p.u >= chain.length) return false;
        for (let k = 0; k < 7; k++) {
          const u = p.u - k * 0.03; if (u < 0) break;
          const sp = chain[Math.floor(u)], tt = u - Math.floor(u), it = 1 - tt;
          const x = it * it * sp.A.x + 2 * it * tt * sp.C.x + tt * tt * sp.B.x + ox;
          const y = it * it * sp.A.y + 2 * it * tt * sp.C.y + tt * tt * sp.B.y + oy;
          const sz = Math.max(3, 26 * sp.s) * (1 - k / 8);
          ctx.globalAlpha = (k === 0 ? 1 : 0.5 * (1 - k / 7)) * Math.min(1, (chain.length - p.u));
          ctx.drawImage(emberSprite, x - sz / 2, y - sz / 2, sz, sz);
        }
        return true;
      });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
  }

  const init = () => document.querySelectorAll("canvas[data-thermal]").forEach(cv => { if (!cv._thermal) cv._thermal = new Thermal(cv); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
