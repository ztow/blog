/* ztow Blog — Holiday / Winter 10-level randomized snow & frost effect */
(function () {
  "use strict";

  var root = document.documentElement;
  if (root.getAttribute("data-xmas") !== "on") return;

  function mulberry32(a) {
    return function () {
      var t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function smoothstep(edge0, edge1, x) {
    if (edge1 === edge0) return x >= edge0 ? 1 : 0;
    var t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function isDarkTheme() {
    return root.getAttribute("data-theme") === "dark";
  }

  /* ---------- 10 Distinct Snow Accumulation Levels (Lv.1 .. Lv.10) ---------- */
  var LEVEL_SPECS = {
    1:  { baseH: 2.4, amp: 1.5, patches: 1, patchCov: 0.30, skew: 0.30, overhang: 0.5, frost: 0.28 },
    2:  { baseH: 2.9, amp: 1.8, patches: 2, patchCov: 0.28, skew: 0.20, overhang: 0.7, frost: 0.36 },
    3:  { baseH: 3.4, amp: 2.1, patches: 1, patchCov: 0.62, skew: 0.60, overhang: 0.8, frost: 0.45 },
    4:  { baseH: 3.9, amp: 2.4, patches: 2, patchCov: 0.46, skew: 0.35, overhang: 1.0, frost: 0.54 },
    5:  { baseH: 4.6, amp: 2.7, patches: 0, patchCov: 1.00, skew: 0.25, overhang: 1.1, frost: 0.64 },
    6:  { baseH: 5.4, amp: 3.4, patches: 0, patchCov: 1.00, skew: 0.68, overhang: 1.3, frost: 0.75 },
    7:  { baseH: 6.5, amp: 3.8, patches: 0, patchCov: 1.00, skew: 0.35, overhang: 1.6, frost: 0.86 },
    8:  { baseH: 7.7, amp: 4.3, patches: 0, patchCov: 1.00, skew: 0.52, overhang: 1.9, frost: 0.96 },
    9:  { baseH: 9.0, amp: 4.9, patches: 0, patchCov: 1.00, skew: 0.60, overhang: 2.3, frost: 1.08 },
    10: { baseH: 10.4, amp: 5.5, patches: 0, patchCov: 1.00, skew: 0.70, overhang: 2.8, frost: 1.20 }
  };

  // Fresh random seed per page load; preserved across theme toggles/resizes on the same view
  var pageBaseSeed = Math.floor(Math.random() * 900000) + 10000;
  var assignedTargets = null;

  function attachSnowByLevel(el, level, seed, customOpts) {
    if (!el) return;
    customOpts = customOpts || {};
    level = Math.max(1, Math.min(10, Math.round(level)));
    var spec = LEVEL_SPECS[level];

    var W = el.offsetWidth;
    var H = el.offsetHeight;
    if (W < 48 || H < 24) return;

    var isDark = isDarkTheme();
    var rand = mulberry32(seed);
    var cs = window.getComputedStyle(el);
    var br = parseFloat(cs.borderTopLeftRadius) || 14;
    var inset =
      customOpts.inset != null
        ? customOpts.inset
        : Math.min(24, Math.max(10, Math.round(br * 0.78)));

    var startX = inset;
    var endX = W - inset;
    var span = endX - startX;
    if (span < 22) return;

    var svgH = 34;
    var baseline = 24;

    var windDir = rand() < 0.5 ? -1 : 1;
    var peakCenter = 0.5 + windDir * (0.16 + rand() * 0.22);

    var windows = [];
    if (spec.patches > 0) {
      for (var p = 0; p < spec.patches; p++) {
        var segCenter;
        if (spec.patches === 1) {
          segCenter = windDir < 0 ? 0.24 + rand() * 0.16 : 0.60 + rand() * 0.16;
        } else {
          segCenter = (p + 0.25 + rand() * 0.5) / spec.patches;
        }
        var halfW = spec.patchCov * (0.42 + rand() * 0.26);
        windows.push([Math.max(0, segCenter - halfW), Math.min(1, segCenter + halfW)]);
      }
    }

    var p1 = rand() * Math.PI * 2,
      p2 = rand() * Math.PI * 2,
      p3 = rand() * Math.PI * 2,
      p4 = rand() * Math.PI * 2;
    var f1 = ((1.2 + rand() * 1.4) * Math.PI * 2) / span;
    var f2 = ((3.5 + rand() * 2.8) * Math.PI * 2) / span;
    var f3 = ((8.5 + rand() * 5.5) * Math.PI * 2) / span;
    var f4 = ((20.0 + rand() * 10.0) * Math.PI * 2) / span;

    var mounds = [];
    var moundCount =
      level >= 8 ? 2 + Math.floor(rand() * 2) : level >= 5 ? 1 + Math.floor(rand() * 2) : 0;
    for (var m = 0; m < moundCount; m++) {
      mounds.push({
        u: 0.12 + rand() * 0.76,
        w: 0.09 + rand() * 0.16,
        h: spec.amp * (0.45 + rand() * 0.65)
      });
    }

    var edgeTaper = Math.min(34, span * (0.09 + level * 0.006));
    var step = 2.2;
    var samples = [];

    for (var x = startX; x <= endX + 0.1; x += step) {
      var cx = Math.min(endX, x);
      var u = (cx - startX) / span;

      var envL = smoothstep(startX, startX + edgeTaper, cx);
      var envR = smoothstep(endX, endX - edgeTaper, cx);
      var env = envL * envR;

      if (windows.length > 0) {
        var pMask = 0;
        for (var wi = 0; wi < windows.length; wi++) {
          var a = windows[wi][0],
            b = windows[wi][1];
          var feather = Math.min(0.12, (b - a) * 0.38);
          var mL = smoothstep(a, a + feather, u);
          var mR = smoothstep(b, b - feather, u);
          pMask = Math.max(pMask, mL * mR);
        }
        env *= pMask;
      }

      var distPeak = Math.abs(u - peakCenter);
      var skewBias = 1.0 + spec.skew * (0.55 - distPeak * 1.15);

      var dx = cx - startX;
      var wave =
        Math.sin(dx * f1 + p1) * (spec.amp * 0.44) +
        Math.sin(dx * f2 + p2) * (spec.amp * 0.28) +
        Math.sin(dx * f3 + p3) * (spec.amp * 0.15) +
        Math.sin(dx * f4 + p4) * (spec.amp * 0.07);

      var moundLift = 0;
      for (var mi = 0; mi < mounds.length; mi++) {
        var md = (u - mounds[mi].u) / mounds[mi].w;
        moundLift += mounds[mi].h * Math.exp(-md * md * 2.2);
      }

      var rawH = (spec.baseH * skewBias + wave + moundLift) * env;
      var h = Math.max(0, Math.min(21.5, rawH));

      var lipWave = 0.5 + 0.5 * Math.sin(dx * f2 * 1.3 + p3);
      var lip =
        env > 0.15 ? spec.overhang * (0.45 + 0.55 * lipWave) * Math.min(1, env * 1.5) : 0;

      samples.push({ x: cx, h: h, lip: lip });
    }

    var islands = [];
    var cur = [];
    for (var s = 0; s < samples.length; s++) {
      if (samples[s].h > 0.18) {
        cur.push(samples[s]);
      } else if (cur.length > 0) {
        if (cur.length >= 3) islands.push(cur);
        cur = [];
      }
    }
    if (cur.length >= 3) islands.push(cur);
    if (islands.length === 0) return;

    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "xmas-snow-cap");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("viewBox", "0 0 " + W + " " + svgH);
    svg.setAttribute("width", W);
    svg.setAttribute("height", svgH);
    svg.style.top = -baseline + 0.5 + "px";

    var defs = document.createElementNS(svgNS, "defs");
    var gradId = "xmasSnowLvGrad_" + seed + "_" + W;
    var lg = document.createElementNS(svgNS, "linearGradient");
    lg.setAttribute("id", gradId);
    lg.setAttribute("x1", "0");
    lg.setAttribute("y1", "0");
    lg.setAttribute("x2", "0");
    lg.setAttribute("y2", "1");

    var st1 = document.createElementNS(svgNS, "stop");
    st1.setAttribute("offset", "0%");
    st1.setAttribute("stop-color", isDark ? "#f4f9ff" : "#ffffff");
    var st2 = document.createElementNS(svgNS, "stop");
    st2.setAttribute("offset", "64%");
    st2.setAttribute("stop-color", isDark ? "#d6e6fa" : "#e3eefc");
    var st3 = document.createElementNS(svgNS, "stop");
    st3.setAttribute("offset", "100%");
    st3.setAttribute("stop-color", isDark ? "#b5cdeb" : "#c6daf2");
    lg.appendChild(st1);
    lg.appendChild(st2);
    lg.appendChild(st3);
    defs.appendChild(lg);
    svg.appendChild(defs);

    islands.forEach(function (pts) {
      var dBody = "M " + pts[0].x.toFixed(1) + " " + baseline.toFixed(1);
      for (var i = 0; i < pts.length; i++) {
        dBody += " L " + pts[i].x.toFixed(1) + " " + (baseline - pts[i].h).toFixed(2);
      }
      dBody += " L " + pts[pts.length - 1].x.toFixed(1) + " " + baseline.toFixed(1);
      for (var j = pts.length - 1; j >= 0; j--) {
        dBody += " L " + pts[j].x.toFixed(1) + " " + (baseline + pts[j].lip).toFixed(2);
      }
      dBody += " Z";

      var pBody = document.createElementNS(svgNS, "path");
      pBody.setAttribute("d", dBody);
      pBody.setAttribute("fill", "url(#" + gradId + ")");
      pBody.setAttribute(
        "stroke",
        isDark ? "rgba(240, 248, 255, 0.36)" : "rgba(138, 176, 220, 0.50)"
      );
      pBody.setAttribute("stroke-width", isDark ? "0.4" : "0.7");
      svg.appendChild(pBody);

      var dCrest = "M " + pts[0].x.toFixed(1) + " " + (baseline - pts[0].h).toFixed(2);
      for (var k = 1; k < pts.length; k++) {
        dCrest += " L " + pts[k].x.toFixed(1) + " " + (baseline - pts[k].h).toFixed(2);
      }
      for (var m = pts.length - 1; m >= 0; m--) {
        dCrest += " L " + pts[m].x.toFixed(1) + " " + (baseline - pts[m].h * 0.46).toFixed(2);
      }
      dCrest += " Z";

      var pCrest = document.createElementNS(svgNS, "path");
      pCrest.setAttribute("d", dCrest);
      pCrest.setAttribute(
        "fill",
        isDark ? "rgba(248, 252, 255, 0.88)" : "rgba(255, 255, 255, 0.94)"
      );
      svg.appendChild(pCrest);
    });

    el.appendChild(svg);
    attachCornerFrostRandom(el, spec.frost, seed + 777, customOpts);
  }

  /* ---------- Randomized Corner Frost Scaled by Level ---------- */
  function attachCornerFrostRandom(el, baseIntensity, seed, opts) {
    var W = el.offsetWidth;
    var H = el.offsetHeight;
    if (W < 48 || H < 24) return;

    var isDark = isDarkTheme();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var rand = mulberry32(seed);

    var wrap = document.createElement("div");
    wrap.className = "xmas-frost-wrap";
    wrap.setAttribute("aria-hidden", "true");
    var canvas = document.createElement("canvas");
    canvas.className = "xmas-frost-canvas";
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    wrap.appendChild(canvas);
    el.appendChild(wrap);

    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    var reach = Math.min(115, Math.max(42, Math.min(W, H) * 0.54));
    var compact = H < 72;
    var onPhotoTop = !!opts.onPhotoTop;

    var corners = [
      [W, 0, -1, 1, (0.45 + rand() * 0.85) * baseIntensity, true],
      [W, H, -1, -1, (0.35 + rand() * 0.80) * baseIntensity, false],
      [0, H, 1, -1, (0.30 + rand() * 0.80) * baseIntensity, false],
      [0, 0, 1, 1, (0.35 + rand() * 0.85) * baseIntensity, true]
    ];

    corners.forEach(function (c) {
      var cx = c[0],
        cy = c[1],
        dx = c[2],
        dy = c[3],
        w = c[4],
        isTop = c[5];
      if (w <= 0.08) return;

      var lightFrost = isDark || (isTop && onPhotoTop);
      var rgb = lightFrost ? "232, 242, 255" : "126, 166, 215";
      var mistAlpha = Math.min(0.26, (lightFrost ? 0.16 : 0.13) * w);

      var rMist = reach * (0.78 + rand() * 0.36);
      var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rMist);
      grad.addColorStop(0, "rgba(" + rgb + ", " + mistAlpha.toFixed(3) + ")");
      grad.addColorStop(0.42, "rgba(" + rgb + ", " + (mistAlpha * 0.46).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(" + rgb + ", 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      var grainCount = Math.round((compact ? 140 : 250) * w);
      for (var d = 0; d < grainCount; d++) {
        var r = Math.pow(rand(), 2.1) * reach * 0.92;
        var theta = rand() * (Math.PI * 0.5);
        var px = cx + dx * Math.cos(theta) * r * 1.18;
        var py = cy + dy * Math.sin(theta) * r * 0.88;
        var falloff = Math.max(0, 1 - r / (reach * 0.94));
        var pAlpha = Math.min(
          0.75,
          (lightFrost ? 0.45 : 0.38) * falloff * (0.2 + rand() * 0.8) * w
        );
        var pSize = 0.32 + rand() * 0.72;
        ctx.beginPath();
        ctx.arc(px, py, pSize, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + rgb + ", " + pAlpha.toFixed(3) + ")";
        ctx.fill();
      }

      var filamentCount = Math.round((compact ? 18 : 30) * w);
      for (var i = 0; i < filamentCount; i++) {
        var alongHoriz = rand() < 0.58;
        var edgeSpread = reach * 0.78;
        var distFromCorner = Math.pow(rand(), 1.8) * edgeSpread;
        var sx = alongHoriz ? cx + dx * distFromCorner : cx + dx * (rand() * 2.5);
        var sy = alongHoriz ? cy + dy * (rand() * 2.5) : cy + dy * distFromCorner;

        var baseAngle = Math.atan2(dy, dx);
        var angle = baseAngle + (rand() - 0.5) * 1.48;
        var len =
          (8 + Math.pow(rand(), 1.4) * (reach * 0.56)) *
          (1 - distFromCorner / (edgeSpread * 1.25));
        if (len < 4) continue;

        var ex = sx + Math.cos(angle) * len;
        var ey = sy + Math.sin(angle) * len;
        var bend = (rand() - 0.5) * len * 0.16;
        var mx = (sx + ex) * 0.5 - Math.sin(angle) * bend;
        var my = (sy + ey) * 0.5 + Math.cos(angle) * bend;

        var lineAlpha = Math.min(
          0.45,
          (lightFrost ? 0.09 + rand() * 0.21 : 0.1 + rand() * 0.19) * w
        );
        var lgLine = ctx.createLinearGradient(sx, sy, ex, ey);
        lgLine.addColorStop(0, "rgba(" + rgb + ", " + lineAlpha.toFixed(3) + ")");
        lgLine.addColorStop(0.6, "rgba(" + rgb + ", " + (lineAlpha * 0.42).toFixed(3) + ")");
        lgLine.addColorStop(1, "rgba(" + rgb + ", 0)");

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.strokeStyle = lgLine;
        ctx.lineWidth = 0.26 + rand() * 0.36;
        ctx.stroke();

        if (rand() < 0.45) {
          var t = 0.3 + rand() * 0.4;
          var bx = sx + (ex - sx) * t;
          var by = sy + (ey - sy) * t;
          var bAngle = angle + (rand() < 0.5 ? 1 : -1) * (0.38 + rand() * 0.32);
          var bLen = len * (0.22 + rand() * 0.24);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(bAngle) * bLen, by + Math.sin(bAngle) * bLen);
          ctx.strokeStyle = "rgba(" + rgb + ", " + (lineAlpha * 0.48).toFixed(3) + ")";
          ctx.lineWidth = 0.22 + rand() * 0.24;
          ctx.stroke();
        }
      }
    });
  }

  function clearDecorations() {
    var oldCaps = document.querySelectorAll(".xmas-snow-cap");
    for (var i = 0; i < oldCaps.length; i++) {
      if (oldCaps[i].parentNode) oldCaps[i].parentNode.removeChild(oldCaps[i]);
    }
    var oldFrosts = document.querySelectorAll(".xmas-frost-wrap");
    for (var j = 0; j < oldFrosts.length; j++) {
      if (oldFrosts[j].parentNode) oldFrosts[j].parentNode.removeChild(oldFrosts[j]);
    }
  }

  function buildTargetList() {
    var rand = mulberry32(pageBaseSeed);
    var bag = [];
    var lastLv = -10;

    function drawRandomLevel(minLv, maxLv) {
      if (bag.length === 0) {
        bag = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        for (var i = bag.length - 1; i > 0; i--) {
          var j = Math.floor(rand() * (i + 1));
          var tmp = bag[i];
          bag[i] = bag[j];
          bag[j] = tmp;
        }
      }
      for (var k = 0; k < bag.length; k++) {
        var c = bag[k];
        if (c >= minLv && c <= maxLv && Math.abs(c - lastLv) >= 2) {
          bag.splice(k, 1);
          lastLv = c;
          return c;
        }
      }
      var fb = minLv + Math.floor(rand() * (maxLv - minLv + 1));
      lastLv = fb;
      return fb;
    }

    var raw = [];
    function pushAll(selector, minLv, maxLv, onPhotoTop) {
      var list = document.querySelectorAll(selector);
      for (var i = 0; i < list.length; i++) {
        raw.push({ el: list[i], min: minLv, max: maxLv, photo: !!onPhotoTop });
      }
    }

    // All home, archive, about & post box containers
    pushAll(".masthead-stats", 1, 7, false);
    pushAll(".cat-bar", 1, 9, false);
    pushAll(".collage-card", 1, 9, true);
    pushAll(".featured-post", 2, 10, true);
    pushAll(".post-card", 1, 10, true);
    pushAll(".home-side .side-card", 1, 10, false);
    pushAll(".home-side .side-rss", 1, 7, false);
    pushAll(".pagination .page-btn", 1, 6, false);
    pushAll(".archive-side .side-card", 2, 9, false);
    pushAll(".about-hero-card", 3, 10, false);
    pushAll(".about-contact", 2, 9, false);
    pushAll(".pager-card:not(.is-empty)", 1, 8, false);

    var out = [];
    for (var n = 0; n < raw.length; n++) {
      var item = raw[n];
      out.push({
        el: item.el,
        level: drawRandomLevel(item.min, item.max),
        seed: Math.floor(rand() * 900000) + n * 131 + 17,
        photo: item.photo
      });
    }
    return out;
  }

  function renderAllDecorations() {
    clearDecorations();
    if (!assignedTargets) {
      assignedTargets = buildTargetList();
    }
    for (var i = 0; i < assignedTargets.length; i++) {
      var t = assignedTargets[i];
      attachSnowByLevel(t.el, t.level, t.seed, { onPhotoTop: t.photo });
    }
  }

  /* ---------- Gentle Ambient Pinpoint Snowfall ---------- */
  var snowCanvas = null;
  var snowCtx = null;
  var flakes = [];
  var animId = null;
  var viewW = 0;
  var viewH = 0;
  var snowDpr = 1;
  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function initSnowCanvas() {
    if (!snowCanvas) {
      snowCanvas = document.createElement("canvas");
      snowCanvas.id = "xmasSnowCanvas";
      snowCanvas.setAttribute("aria-hidden", "true");
      document.body.appendChild(snowCanvas);
      snowCtx = snowCanvas.getContext("2d");
    }
    resizeSnowCanvas();
    seedFlakes();
    drawSnowFrame();
    if (!reduceMotion) {
      startSnowLoop();
    }
  }

  function resizeSnowCanvas() {
    if (!snowCanvas || !snowCtx) return;
    viewW = window.innerWidth || document.documentElement.clientWidth;
    viewH = window.innerHeight || document.documentElement.clientHeight;
    snowDpr = Math.min(2, window.devicePixelRatio || 1);
    snowCanvas.width = Math.round(viewW * snowDpr);
    snowCanvas.height = Math.round(viewH * snowDpr);
    snowCtx.setTransform(snowDpr, 0, 0, snowDpr, 0, 0);
  }

  function seedFlakes() {
    var rand = mulberry32(pageBaseSeed + 99);
    var count = viewW < 640 ? 34 : 58;
    flakes = [];
    for (var i = 0; i < count; i++) {
      var tier = rand();
      var radius, alpha, speed;
      if (tier < 0.56) {
        radius = 0.85 + rand() * 0.65;
        alpha = 0.22 + rand() * 0.26;
        speed = 0.22 + rand() * 0.18;
      } else if (tier < 0.88) {
        radius = 1.55 + rand() * 0.65;
        alpha = 0.45 + rand() * 0.28;
        speed = 0.36 + rand() * 0.24;
      } else {
        radius = 2.2 + rand() * 0.55;
        alpha = 0.70 + rand() * 0.20;
        speed = 0.52 + rand() * 0.26;
      }
      flakes.push({
        x: rand() * viewW,
        y: rand() * viewH,
        r: radius,
        a: alpha,
        vy: speed,
        swayAmp: 0.15 + rand() * 0.32,
        swayFreq: 0.008 + rand() * 0.014,
        phase: rand() * Math.PI * 2
      });
    }
  }

  function drawSnowFrame() {
    if (!snowCtx) return;
    snowCtx.clearRect(0, 0, viewW, viewH);
    var isDark = isDarkTheme();
    var scrollY = window.scrollY || window.pageYOffset || 0;

    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      snowCtx.beginPath();
      snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);

      if (isDark) {
        snowCtx.fillStyle = "rgba(235, 244, 255, " + f.a.toFixed(3) + ")";
        snowCtx.shadowColor = "rgba(200, 226, 255, 0.35)";
        snowCtx.shadowBlur = f.r > 1.8 ? 3 : 0;
        snowCtx.fill();
        snowCtx.shadowBlur = 0;
      } else {
        var docY = f.y + scrollY;
        if (docY < 460) {
          snowCtx.fillStyle =
            "rgba(255, 255, 255, " + Math.min(0.95, f.a + 0.18).toFixed(3) + ")";
          snowCtx.shadowColor = "rgba(110, 152, 205, 0.42)";
          snowCtx.shadowBlur = 3.5;
        } else {
          snowCtx.fillStyle = "rgba(168, 196, 230, " + (f.a * 0.58).toFixed(3) + ")";
          snowCtx.shadowBlur = 0;
        }
        snowCtx.fill();
        snowCtx.shadowBlur = 0;
      }
    }
  }

  function stepSnow() {
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.phase += f.swayFreq;
      f.y += f.vy;
      f.x += Math.sin(f.phase) * f.swayAmp;

      if (f.y > viewH + 6) {
        f.y = -6;
        f.x = (f.x + viewW * 0.37) % viewW;
      }
      if (f.x < -6) f.x = viewW + 6;
      else if (f.x > viewW + 6) f.x = -6;
    }
    drawSnowFrame();
    animId = window.requestAnimationFrame(stepSnow);
  }

  function startSnowLoop() {
    if (animId != null) return;
    animId = window.requestAnimationFrame(stepSnow);
  }

  function stopSnowLoop() {
    if (animId != null) {
      window.cancelAnimationFrame(animId);
      animId = null;
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (reduceMotion) return;
    if (document.hidden) stopSnowLoop();
    else startSnowLoop();
  });

  var resizeTimer = null;
  var lastWidth = window.innerWidth || 0;

  window.addEventListener(
    "resize",
    function () {
      var curW = window.innerWidth || 0;
      resizeSnowCanvas();
      drawSnowFrame();
      if (Math.abs(curW - lastWidth) > 4) {
        lastWidth = curW;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(renderAllDecorations, 180);
      }
    },
    { passive: true }
  );

  window.addEventListener("ztow:themechange", function () {
    renderAllDecorations();
    drawSnowFrame();
  });

  function boot() {
    initSnowCanvas();
    renderAllDecorations();
  }

  if (document.readyState === "complete") {
    boot();
  } else {
    window.addEventListener("load", boot);
  }
})();
