/* ztow Blog — 5-Layer Live Weather & AQI Visibility Micro-Environment Engine */
(function () {
  "use strict";

  var root = document.documentElement;

  // Explicit kill switch via ?xmas=0
  try {
    if (new URLSearchParams(window.location.search).get("xmas") === "0") return;
  } catch (e) {}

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

  function isHolidaySeason() {
    if (root.getAttribute("data-holiday") === "on") return true;
    try {
      if (new URLSearchParams(window.location.search).get("xmas") === "1") return true;
    } catch (e) {}
    var now = new Date();
    var m = now.getMonth() + 1;
    var d = now.getDate();
    return (m === 12 && d >= 10) || (m === 1 && d <= 3);
  }

  function isChristmasPeak() {
    try {
      if (new URLSearchParams(window.location.search).get("xmas") === "1") return true;
    } catch (e) {}
    var now = new Date();
    return now.getMonth() + 1 === 12 && (now.getDate() === 24 || now.getDate() === 25);
  }

  /* ---------- 10 Distinct Snow Accumulation Levels (Lv.1 .. Lv.10) ---------- */
  var LEVEL_SPECS = {
    1:  { baseH: 2.4, amp: 1.5, patches: 1, patchCov: 0.30, skew: 0.30, overhang: 0.5 },
    2:  { baseH: 2.9, amp: 1.8, patches: 2, patchCov: 0.28, skew: 0.20, overhang: 0.7 },
    3:  { baseH: 3.4, amp: 2.1, patches: 1, patchCov: 0.62, skew: 0.60, overhang: 0.8 },
    4:  { baseH: 3.9, amp: 2.4, patches: 2, patchCov: 0.46, skew: 0.35, overhang: 1.0 },
    5:  { baseH: 4.6, amp: 2.7, patches: 0, patchCov: 1.00, skew: 0.25, overhang: 1.1 },
    6:  { baseH: 5.4, amp: 3.4, patches: 0, patchCov: 1.00, skew: 0.68, overhang: 1.3 },
    7:  { baseH: 6.5, amp: 3.8, patches: 0, patchCov: 1.00, skew: 0.35, overhang: 1.6 },
    8:  { baseH: 7.7, amp: 4.3, patches: 0, patchCov: 1.00, skew: 0.52, overhang: 1.9 },
    9:  { baseH: 9.0, amp: 4.9, patches: 0, patchCov: 1.00, skew: 0.60, overhang: 2.3 },
    10: { baseH: 10.4, amp: 5.5, patches: 0, patchCov: 1.00, skew: 0.70, overhang: 2.8 }
  };

  var pageBaseSeed = Math.floor(Math.random() * 900000) + 10000;
  var currentPlan = null;
  var assignedBoxes = null;
  var hazeVeilEl = null;

  /* ---------- Resolve 5-Layer FX Plan from Live Weather Object ---------- */
  function resolveFXPlan(w) {
    var holiday = isHolidaySeason();

    // Fallback when weather API is unreachable offline
    if (!w) {
      if (!holiday) {
        return {
          skyMood: "clean",
          boxMode: "none",
          minLv: 0,
          maxLv: 0,
          frost: 0,
          skyParticles: "none",
          particleTier: 0,
          windSpeed: 0,
          windSign: 1,
          slantRad: 0,
          hazeT: 0,
          hazeType: "clean"
        };
      }
      return {
        skyMood: "snow",
        boxMode: "snow",
        minLv: 1,
        maxLv: 9,
        frost: 0.78,
        skyParticles: "snow",
        particleTier: 2,
        windSpeed: 6,
        windSign: 1,
        slantRad: 0.04,
        hazeT: 0,
        hazeType: "clean"
      };
    }

    var windSpeed = typeof w.windSpeedKmh === "number" ? w.windSpeedKmh : 0;
    var windSign = typeof w.windDirDeg === "number" && w.windDirDeg < 180 ? -1 : 1;
    var slantRad = Math.min(0.44, (windSpeed / 90) * 0.52) * windSign;

    // Layer 1: Box Top Surface (Snow 10-levels vs Rain Wet Droplets vs Clean)
    var boxMode = "none";
    var minLv = 1;
    var maxLv = 9;
    var rainTier = w.precipTier || 2;

    var hasRealSnow = !!(w.isSnowing || w.hasSnowOnGround);
    var hasRime = !!(w.isFreezingFog && !hasRealSnow);
    var useHolidaySnow = !w.isDebugPreset && holiday && !w.isRaining && !hasRealSnow && !hasRime;

    if (w.isRaining && w.tempRaw > 0.4 && !w.isSnowing) {
      boxMode = "rain";
    } else if (hasRime) {
      boxMode = "snow";
      minLv = 1;
      maxLv = 2;
    } else if (hasRealSnow) {
      boxMode = "snow";
      if (w.snowDepthCm >= 10 || (w.isSnowing && w.precipTier >= 3)) {
        minLv = 5;
        maxLv = 10;
      } else if (w.snowDepthCm >= 3 || (w.isSnowing && w.precipTier === 2)) {
        minLv = 3;
        maxLv = 8;
      } else {
        minLv = 1;
        maxLv = 5;
      }
    } else if (useHolidaySnow) {
      boxMode = "snow";
      minLv = 1;
      maxLv = 9;
    }

    // Layer 2: Corner Ice Frost (Continuous scaling by sub-zero temperature)
    var frost = 0;
    if (typeof w.tempRaw === "number" && w.tempRaw <= 0) {
      frost = Math.min(1.25, 0.28 + Math.abs(w.tempRaw) * 0.044);
    } else if (
      w.isFreezingFog ||
      w.code === 56 ||
      w.code === 57 ||
      w.code === 66 ||
      w.code === 67
    ) {
      frost = 0.45;
    } else if (useHolidaySnow) {
      frost = 0.48;
    }

    // Layer 3: Sky Dynamic Particles (Snow / Rain / Hail / Storm Flash / Still Clear-Night Stars)
    var skyParticles = "none";
    var particleTier = w.precipTier || 1;
    if (w.isSnowing) {
      skyParticles = "snow";
    } else if (w.isRaining) {
      skyParticles = "rain";
    } else if (!w.isDebugPreset && isChristmasPeak()) {
      skyParticles = "snow";
      particleTier = 1;
    } else if (
      !w.isDay &&
      (w.code === 0 || w.code === 1) &&
      (w.aqi == null || w.aqi < 165)
    ) {
      skyParticles = "stars";
      particleTier = w.code === 0 ? 2 : 1; // 2 = full starry sky (0), 1 = partly cloudy night (1)
    }

    // Layer 4: Masthead Sky Mood
    var skyMood = "clean";
    if (w.isFog) {
      skyMood = "fog";
    } else if (w.isRaining) {
      skyMood = "rain";
    } else if (w.isSnowing) {
      skyMood = "snow";
    } else if (boxMode === "snow" && frost >= 0.4) {
      skyMood = "sunny-freeze";
    } else if (skyParticles === "stars") {
      skyMood = "clear-night";
    }

    // Layer 5: AQI Low-Visibility Depth Extinction & Suspended Smog/Dust Motes
    var hazeT = 0;
    var hazeType = "clean";
    if (w.aqi != null && w.aqi > 100) {
      hazeT = Math.min(1, (w.aqi - 95) / 165);
      hazeType = w.airType === "dust" ? "dust" : "smog";
    }

    return {
      skyMood: skyMood,
      boxMode: boxMode,
      minLv: minLv,
      maxLv: maxLv,
      rainTier: rainTier,
      frost: frost,
      skyParticles: skyParticles,
      particleTier: particleTier,
      isGraupel: !!w.isGraupel,
      isHail: !!w.isHail,
      isStorm: !!w.isStorm,
      windSpeed: windSpeed,
      windSign: windSign,
      slantRad: slantRad,
      hazeT: hazeT,
      hazeType: hazeType
    };
  }

  /* ---------- Apply AQI Depth Extinction CSS Variables ---------- */
  function applyHazeLayer(plan) {
    if (!hazeVeilEl) {
      hazeVeilEl = document.createElement("div");
      hazeVeilEl.className = "wx-haze-veil";
      hazeVeilEl.setAttribute("aria-hidden", "true");
      document.body.appendChild(hazeVeilEl);
    }

    if (!plan || plan.hazeT <= 0.01 || plan.hazeType === "clean") {
      root.removeAttribute("data-haze");
      var props = [
        "--haze-spot-op", "--haze-veil-op", "--haze-mid-op", "--haze-low-op", "--haze-sky-op",
        "--far-blur", "--far-op", "--far-sat", "--far-con",
        "--mid-blur", "--mid-op", "--mid-sat", "--mid-con",
        "--near-sat", "--near-con", "--near-op", "--dust-sepia", "--snow-dim"
      ];
      for (var i = 0; i < props.length; i++) {
        root.style.removeProperty(props[i]);
      }
      return;
    }

    var t = plan.hazeT;
    root.setAttribute("data-haze", plan.hazeType);
    root.style.setProperty("--haze-spot-op", (t * 0.17).toFixed(3));
    root.style.setProperty("--haze-veil-op", (t * 0.16).toFixed(3));
    root.style.setProperty("--haze-mid-op", (t * 0.07).toFixed(3));
    root.style.setProperty("--haze-low-op", (t * 0.035).toFixed(3));
    root.style.setProperty("--haze-sky-op", (0.10 + t * 0.22).toFixed(3));

    root.style.setProperty("--far-blur", (t * 3.3).toFixed(2) + "px");
    root.style.setProperty("--far-op", (1 - t * 0.64).toFixed(2));
    root.style.setProperty("--far-sat", (1 - t * 0.65).toFixed(2));
    root.style.setProperty("--far-con", (1 - t * 0.32).toFixed(2));

    root.style.setProperty("--mid-blur", (t * 1.55).toFixed(2) + "px");
    root.style.setProperty("--mid-op", (1 - t * 0.36).toFixed(2));
    root.style.setProperty("--mid-sat", (1 - t * 0.44).toFixed(2));
    root.style.setProperty("--mid-con", (1 - t * 0.20).toFixed(2));

    root.style.setProperty("--near-sat", (1 - t * 0.25).toFixed(2));
    root.style.setProperty("--near-con", (1 - t * 0.12).toFixed(2));
    root.style.setProperty("--near-op", (1 - t * 0.10).toFixed(2));
    root.style.setProperty("--dust-sepia", (t * 0.46).toFixed(2));
    root.style.setProperty("--snow-dim", (1 - t * 0.09).toFixed(2));
  }

  /* ---------- Box Surface Renderers: 10-Level Snow / Temperature Frost / Rain Droplets ---------- */
  function attachSnowByLevel(el, level, seed, windBiasSign) {
    if (!el) return;
    level = Math.max(1, Math.min(10, Math.round(level)));
    var spec = LEVEL_SPECS[level];

    var W = el.offsetWidth;
    var H = el.offsetHeight;
    if (W < 48 || H < 24) return;

    var isDark = isDarkTheme();
    var rand = mulberry32(seed);
    var cs = window.getComputedStyle(el);
    var br = parseFloat(cs.borderTopLeftRadius) || 14;
    var inset = Math.min(24, Math.max(10, Math.round(br * 0.78)));

    var startX = inset;
    var endX = W - inset;
    var span = endX - startX;
    if (span < 22) return;

    var svgH = 34;
    var baseline = 24;

    // Gentle wind bias when wind is strong; otherwise per-box random drift side
    var windDir =
      windBiasSign && rand() < 0.72 ? windBiasSign : rand() < 0.5 ? -1 : 1;
    var peakCenter = 0.5 + windDir * (0.16 + rand() * 0.22);

    var windows = [];
    if (spec.patches > 0) {
      for (var p = 0; p < spec.patches; p++) {
        var segCenter =
          spec.patches === 1
            ? windDir < 0
              ? 0.24 + rand() * 0.16
              : 0.60 + rand() * 0.16
            : (p + 0.25 + rand() * 0.5) / spec.patches;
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
    var samples = [];
    for (var x = startX; x <= endX + 0.1; x += 2.2) {
      var cx = Math.min(endX, x);
      var u = (cx - startX) / span;
      var env =
        smoothstep(startX, startX + edgeTaper, cx) *
        smoothstep(endX, endX - edgeTaper, cx);

      if (windows.length > 0) {
        var pMask = 0;
        for (var wi = 0; wi < windows.length; wi++) {
          var a = windows[wi][0],
            b = windows[wi][1];
          var feather = Math.min(0.12, (b - a) * 0.38);
          pMask = Math.max(
            pMask,
            smoothstep(a, a + feather, u) * smoothstep(b, b - feather, u)
          );
        }
        env *= pMask;
      }

      var skewBias = 1.0 + spec.skew * (0.55 - Math.abs(u - peakCenter) * 1.15);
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

      var h = Math.max(0, Math.min(21.5, (spec.baseH * skewBias + wave + moundLift) * env));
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
    var gradId = "wxSnowGrad_" + seed + "_" + W;
    var lg = document.createElementNS(svgNS, "linearGradient");
    lg.setAttribute("id", gradId);
    lg.setAttribute("x1", "0");
    lg.setAttribute("y1", "0");
    lg.setAttribute("x2", "0");
    lg.setAttribute("y2", "1");

    var stops = [
      ["0%", isDark ? "#f4f9ff" : "#ffffff"],
      ["64%", isDark ? "#d6e6fa" : "#e3eefc"],
      ["100%", isDark ? "#b5cdeb" : "#c6daf2"]
    ];
    for (var si = 0; si < stops.length; si++) {
      var st = document.createElementNS(svgNS, "stop");
      st.setAttribute("offset", stops[si][0]);
      st.setAttribute("stop-color", stops[si][1]);
      lg.appendChild(st);
    }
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
      for (var n = pts.length - 1; n >= 0; n--) {
        dCrest += " L " + pts[n].x.toFixed(1) + " " + (baseline - pts[n].h * 0.46).toFixed(2);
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
  }

  function attachCornerFrost(el, baseIntensity, seed, onPhotoTop) {
    if (!el || baseIntensity <= 0.05) return;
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

    var corners = [
      [W, 0, -1, 1, (0.48 + rand() * 0.82) * baseIntensity, true],
      [W, H, -1, -1, (0.38 + rand() * 0.78) * baseIntensity, false],
      [0, H, 1, -1, (0.34 + rand() * 0.78) * baseIntensity, false],
      [0, 0, 1, 1, (0.38 + rand() * 0.82) * baseIntensity, true]
    ];

    corners.forEach(function (c) {
      var cx = c[0],
        cy = c[1],
        dx = c[2],
        dy = c[3],
        w = c[4],
        isTop = c[5];
      if (w <= 0.07) return;

      var lightFrost = isDark || (isTop && onPhotoTop);
      var rgb = lightFrost ? "232, 242, 255" : "126, 166, 215";
      var mistAlpha = Math.min(0.28, (lightFrost ? 0.16 : 0.13) * w);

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
          0.76,
          (lightFrost ? 0.45 : 0.38) * falloff * (0.2 + rand() * 0.8) * w
        );
        ctx.beginPath();
        ctx.arc(px, py, 0.32 + rand() * 0.72, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + rgb + ", " + pAlpha.toFixed(3) + ")";
        ctx.fill();
      }

      var filamentCount = Math.round((compact ? 18 : 32) * w);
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
          0.46,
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

  function attachRainRimAndDrops(el, rainTier, seed, onPhotoTop) {
    if (!el) return;
    var W = el.offsetWidth;
    var H = el.offsetHeight;
    if (W < 48 || H < 24) return;

    var isDark = isDarkTheme();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var rand = mulberry32(seed);
    var cs = window.getComputedStyle(el);
    var br = parseFloat(cs.borderTopLeftRadius) || 14;
    var inset = Math.min(24, Math.max(12, Math.round(br * 0.85)));
    var startX = inset;
    var endX = W - inset;
    var span = endX - startX;
    if (span < 28) return;

    var svgH = 20;
    var baseline = 12;
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "wx-wet-rim");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("viewBox", "0 0 " + W + " " + svgH);
    svg.setAttribute("width", W);
    svg.setAttribute("height", svgH);
    svg.style.top = -baseline + 0.5 + "px";

    var defs = document.createElementNS(svgNS, "defs");
    var rimGradId = "wxWetRim_" + seed + "_" + W;
    var lg = document.createElementNS(svgNS, "linearGradient");
    lg.setAttribute("id", rimGradId);
    lg.setAttribute("x1", "0");
    lg.setAttribute("y1", "0");
    lg.setAttribute("x2", "1");
    lg.setAttribute("y2", "0");

    var rimStops = isDark
      ? [
          ["0%", "rgba(155, 205, 255, 0)"],
          ["18%", "rgba(185, 224, 255, 0.58)"],
          ["50%", "rgba(230, 245, 255, 0.85)"],
          ["82%", "rgba(175, 218, 255, 0.54)"],
          ["100%", "rgba(155, 205, 255, 0)"]
        ]
      : [
          ["0%", "rgba(80, 140, 210, 0)"],
          ["20%", "rgba(95, 155, 222, 0.45)"],
          ["50%", "rgba(120, 178, 238, 0.72)"],
          ["80%", "rgba(95, 155, 222, 0.45)"],
          ["100%", "rgba(80, 140, 210, 0)"]
        ];
    rimStops.forEach(function (st) {
      var s = document.createElementNS(svgNS, "stop");
      s.setAttribute("offset", st[0]);
      s.setAttribute("stop-color", st[1]);
      lg.appendChild(s);
    });
    defs.appendChild(lg);

    var dropGradId = "wxDrop_" + seed;
    var rg = document.createElementNS(svgNS, "radialGradient");
    rg.setAttribute("id", dropGradId);
    rg.setAttribute("cx", "38%");
    rg.setAttribute("cy", "32%");
    rg.setAttribute("r", "68%");
    var dropStops = isDark
      ? [
          ["0%", "rgba(245, 252, 255, 0.92)"],
          ["45%", "rgba(150, 202, 250, 0.52)"],
          ["100%", "rgba(75, 132, 195, 0.78)"]
        ]
      : [
          ["0%", "rgba(255, 255, 255, 0.96)"],
          ["50%", "rgba(165, 208, 248, 0.62)"],
          ["100%", "rgba(92, 148, 210, 0.76)"]
        ];
    dropStops.forEach(function (st) {
      var s = document.createElementNS(svgNS, "stop");
      s.setAttribute("offset", st[0]);
      s.setAttribute("stop-color", st[1]);
      rg.appendChild(s);
    });
    defs.appendChild(rg);
    svg.appendChild(defs);

    var lineGlow = document.createElementNS(svgNS, "line");
    lineGlow.setAttribute("x1", startX);
    lineGlow.setAttribute("y1", baseline);
    lineGlow.setAttribute("x2", endX);
    lineGlow.setAttribute("y2", baseline);
    lineGlow.setAttribute("stroke", "url(#" + rimGradId + ")");
    lineGlow.setAttribute("stroke-width", rainTier >= 3 ? "1.8" : "1.3");
    lineGlow.setAttribute("stroke-linecap", "round");
    svg.appendChild(lineGlow);

    var densityDiv = rainTier === 1 ? 115 : rainTier === 2 ? 80 : 60;
    var dropCount = Math.max(2, Math.min(11, Math.round(span / densityDiv) + Math.floor(rand() * 3)));
    for (var i = 0; i < dropCount; i++) {
      var u = 0.06 + ((i + 0.2 + rand() * 0.6) / dropCount) * 0.88;
      var cx = startX + u * span;
      var rx = (rainTier === 1 ? 1.2 : 1.5) + rand() * (rainTier >= 3 ? 2.2 : 1.6);
      var ry = rx * (0.68 + rand() * 0.16);

      var dDome =
        "M " +
        (cx - rx).toFixed(2) +
        " " +
        (baseline + 0.4).toFixed(2) +
        " A " +
        rx.toFixed(2) +
        " " +
        ry.toFixed(2) +
        " 0 0 1 " +
        (cx + rx).toFixed(2) +
        " " +
        (baseline + 0.4).toFixed(2) +
        " Z";
      var dome = document.createElementNS(svgNS, "path");
      dome.setAttribute("d", dDome);
      dome.setAttribute("fill", "url(#" + dropGradId + ")");
      dome.setAttribute(
        "stroke",
        isDark ? "rgba(220, 240, 255, 0.55)" : "rgba(105, 160, 218, 0.55)"
      );
      dome.setAttribute("stroke-width", "0.35");
      svg.appendChild(dome);

      var glint = document.createElementNS(svgNS, "circle");
      glint.setAttribute("cx", (cx - rx * 0.32).toFixed(2));
      glint.setAttribute("cy", (baseline - ry * 0.48).toFixed(2));
      glint.setAttribute("r", Math.max(0.42, rx * 0.22).toFixed(2));
      glint.setAttribute("fill", "#ffffff");
      svg.appendChild(glint);
    }
    el.appendChild(svg);

    // Subtle rain condensation micro-beads on upper corners
    if (rainTier >= 2) {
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

      var lightBeads = isDark || onPhotoTop;
      var beadRgb = lightBeads ? "195, 226, 255" : "105, 158, 218";
      [
        [W, 0, -1, 1],
        [0, 0, 1, 1]
      ].forEach(function (c) {
        var reach = Math.min(72, Math.min(W, H) * 0.42);
        var g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], reach);
        g.addColorStop(0, "rgba(" + beadRgb + ", 0.13)");
        g.addColorStop(1, "rgba(" + beadRgb + ", 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        var bCount = rainTier >= 3 ? 26 : 16;
        for (var b = 0; b < bCount; b++) {
          var r = Math.pow(rand(), 1.8) * reach * 0.85;
          var th = rand() * Math.PI * 0.5;
          var px = c[0] + c[2] * Math.cos(th) * r * 1.2;
          var py = c[1] + c[3] * Math.sin(th) * r * 0.8;
          ctx.beginPath();
          ctx.arc(px, py, 0.45 + rand() * 0.95, 0, Math.PI * 2);
          ctx.fillStyle =
            "rgba(" + beadRgb + ", " + (0.16 + rand() * 0.32).toFixed(2) + ")";
          ctx.fill();
        }
      });
    }
  }

  function clearDecorations() {
    var selectors = [".xmas-snow-cap", ".wx-wet-rim", ".xmas-frost-wrap"];
    selectors.forEach(function (sel) {
      var list = document.querySelectorAll(sel);
      for (var i = 0; i < list.length; i++) {
        if (list[i].parentNode) list[i].parentNode.removeChild(list[i]);
      }
    });
  }

  function collectAllBoxes() {
    var raw = [];
    function pushAll(selector, capMax, onPhotoTop) {
      var list = document.querySelectorAll(selector);
      for (var i = 0; i < list.length; i++) {
        raw.push({ el: list[i], capMax: capMax, photo: !!onPhotoTop });
      }
    }
    pushAll(".masthead-stats", 7, false);
    pushAll(".cat-bar", 9, false);
    pushAll(".collage-card", 9, true);
    pushAll(".featured-post", 10, true);
    pushAll(".post-card", 10, true);
    pushAll(".home-side .side-card", 10, false);
    pushAll(".home-side .side-rss", 7, false);
    pushAll(".pagination .page-btn", 6, false);
    pushAll(".archive-side .side-card", 9, false);
    pushAll(".about-hero-card", 10, false);
    pushAll(".about-contact", 9, false);
    pushAll(".pager-card:not(.is-empty)", 8, false);
    return raw;
  }

  function assignBoxSeedsAndLevels(plan) {
    var rand = mulberry32(pageBaseSeed);
    var raw = collectAllBoxes();
    var bag = [];
    var lastLv = -10;

    function drawLevel(lo, hi) {
      if (lo > hi) lo = hi;
      if (bag.length === 0) {
        for (var v = lo; v <= hi; v++) bag.push(v);
        for (var i = bag.length - 1; i > 0; i--) {
          var j = Math.floor(rand() * (i + 1));
          var tmp = bag[i];
          bag[i] = bag[j];
          bag[j] = tmp;
        }
      }
      for (var k = 0; k < bag.length; k++) {
        if (
          bag[k] >= lo &&
          bag[k] <= hi &&
          (hi - lo < 2 || Math.abs(bag[k] - lastLv) >= 2)
        ) {
          var picked = bag.splice(k, 1)[0];
          lastLv = picked;
          return picked;
        }
      }
      var fb = lo + Math.floor(rand() * (hi - lo + 1));
      lastLv = fb;
      return fb;
    }

    var out = [];
    for (var n = 0; n < raw.length; n++) {
      var item = raw[n];
      var hi = Math.min(plan.maxLv || 10, item.capMax);
      var lo = Math.min(plan.minLv || 1, hi);
      out.push({
        el: item.el,
        level: drawLevel(lo, hi),
        seed: Math.floor(rand() * 900000) + n * 131 + 17,
        photo: item.photo
      });
    }
    return out;
  }

  function renderBoxSurfaces() {
    clearDecorations();
    if (!currentPlan) return;

    var needBoxOverflow =
      currentPlan.boxMode === "snow" ||
      currentPlan.boxMode === "rain" ||
      currentPlan.frost > 0.05;

    if (needBoxOverflow) {
      root.setAttribute("data-wx-boxes", "on");
    } else {
      root.removeAttribute("data-wx-boxes");
      return;
    }

    if (!assignedBoxes) {
      assignedBoxes = assignBoxSeedsAndLevels(currentPlan);
    }

    var windBias = currentPlan.windSpeed >= 16 ? currentPlan.windSign : null;
    for (var i = 0; i < assignedBoxes.length; i++) {
      var b = assignedBoxes[i];
      if (currentPlan.boxMode === "snow") {
        attachSnowByLevel(b.el, b.level, b.seed, windBias);
      } else if (currentPlan.boxMode === "rain") {
        attachRainRimAndDrops(b.el, currentPlan.rainTier, b.seed + 333, b.photo);
      }
      if (currentPlan.frost > 0.05) {
        // Scale frost gently with box snow level when snow is present
        var frostScale =
          currentPlan.boxMode === "snow" ? 0.72 + (b.level / 10) * 0.45 : 1.0;
        attachCornerFrost(b.el, currentPlan.frost * frostScale, b.seed + 777, b.photo);
      }
    }
  }

  /* ---------- Viewport Sky Canvas: Snow / Rain / Hail / Storm Flash / Stars / Smog Motes ---------- */
  var skyCanvas = null;
  var skyCtx = null;
  var animId = null;
  var viewW = 0;
  var viewH = 0;
  var skyDpr = 1;
  var particles = [];
  var smogMotes = [];
  var stars = [];
  var stormFlash = 0;
  var nextStormAt = 0;
  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function ensureSkyCanvas() {
    if (!skyCanvas) {
      skyCanvas = document.createElement("canvas");
      skyCanvas.id = "xmasSnowCanvas";
      skyCanvas.setAttribute("aria-hidden", "true");
      document.body.appendChild(skyCanvas);
      skyCtx = skyCanvas.getContext("2d");
    }
    resizeSkyCanvas();
  }

  function resizeSkyCanvas() {
    if (!skyCanvas || !skyCtx) return;
    viewW = window.innerWidth || document.documentElement.clientWidth;
    viewH = window.innerHeight || document.documentElement.clientHeight;
    skyDpr = Math.min(2, window.devicePixelRatio || 1);
    skyCanvas.width = Math.round(viewW * skyDpr);
    skyCanvas.height = Math.round(viewH * skyDpr);
    skyCtx.setTransform(skyDpr, 0, 0, skyDpr, 0, 0);
  }

  function seedSkyEntities() {
    particles = [];
    smogMotes = [];
    stars = [];
    if (!currentPlan) return;

    var rand = mulberry32(pageBaseSeed + 2026);
    var mobileScale = viewW < 640 ? 0.58 : 1.0;

    if (currentPlan.skyParticles === "snow") {
      var baseSnow =
        currentPlan.particleTier === 1 ? 28 : currentPlan.particleTier === 2 ? 58 : 98;
      var sCount = Math.round(baseSnow * mobileScale);
      var speedMul = currentPlan.isGraupel ? 1.65 : 1.0;
      var windVxBase = Math.sin(currentPlan.slantRad) * (1.2 + currentPlan.windSpeed * 0.045);

      for (var i = 0; i < sCount; i++) {
        var tier = rand();
        var radius, alpha, vy;
        if (tier < 0.55) {
          radius = 0.85 + rand() * 0.65;
          alpha = 0.22 + rand() * 0.26;
          vy = (0.24 + rand() * 0.20) * speedMul;
        } else if (tier < 0.88) {
          radius = 1.55 + rand() * 0.65;
          alpha = 0.45 + rand() * 0.28;
          vy = (0.38 + rand() * 0.26) * speedMul;
        } else {
          radius = 2.2 + rand() * 0.55;
          alpha = 0.70 + rand() * 0.20;
          vy = (0.55 + rand() * 0.30) * speedMul;
        }
        particles.push({
          kind: "snow",
          x: rand() * viewW,
          y: rand() * viewH,
          r: radius,
          a: alpha,
          vy: vy,
          vx: windVxBase * (0.65 + tier * 0.65),
          swayAmp: 0.14 + rand() * 0.28,
          swayFreq: 0.008 + rand() * 0.014,
          phase: rand() * Math.PI * 2
        });
      }
    } else if (currentPlan.skyParticles === "rain") {
      var baseRain =
        currentPlan.particleTier === 1 ? 46 : currentPlan.particleTier === 2 ? 96 : 165;
      var rCount = Math.round(baseRain * mobileScale);
      var dxU = Math.sin(currentPlan.slantRad);
      var dyU = Math.cos(currentPlan.slantRad);

      for (var r = 0; r < rCount; r++) {
        var rt = rand();
        var len, lw, rAlpha, spd;
        if (currentPlan.particleTier === 1) {
          len = 10 + rand() * 10;
          lw = 0.5;
          rAlpha = 0.12 + rand() * 0.10;
          spd = 3.2 + rand() * 1.8;
        } else if (rt < 0.55) {
          len = 18 + rand() * 15;
          lw = 0.58;
          rAlpha = 0.14 + rand() * 0.11;
          spd = 5.5 + rand() * 2.5;
        } else if (rt < 0.86) {
          len = 30 + rand() * 18;
          lw = 0.82;
          rAlpha = 0.23 + rand() * 0.14;
          spd = 7.8 + rand() * 3.0;
        } else {
          len = 46 + rand() * 22;
          lw = 1.05;
          rAlpha = 0.34 + rand() * 0.15;
          spd = 10.2 + rand() * 3.5;
        }
        particles.push({
          kind: "rain",
          x: rand() * viewW,
          y: rand() * viewH,
          len: len,
          lw: lw,
          a: rAlpha,
          dxU: dxU,
          dyU: dyU,
          vx: dxU * spd,
          vy: dyU * spd
        });
      }

      if (currentPlan.isHail) {
        var hCount = Math.round(14 * mobileScale);
        for (var h = 0; h < hCount; h++) {
          particles.push({
            kind: "hail",
            x: rand() * viewW,
            y: rand() * viewH,
            r: 1.5 + rand() * 1.2,
            a: 0.65 + rand() * 0.25,
            vx: dxU * 9.5,
            vy: dyU * 9.5
          });
        }
      }

      if (currentPlan.isStorm) {
        nextStormAt = Date.now() + 4000 + rand() * 7000;
      }
    } else if (currentPlan.skyParticles === "stars") {
      var starCount = Math.round((currentPlan.particleTier === 2 ? 40 : 19) * mobileScale);
      for (var st = 0; st < starCount; st++) {
        stars.push({
          x: rand() * viewW,
          docY: 58 + Math.pow(rand(), 1.25) * 430,
          r: 0.55 + rand() * 1.15,
          a: 0.22 + rand() * 0.52,
          warm: rand() < 0.25,
          glint: st < 5,
          twinklePhase: rand() * Math.PI * 2,
          twinkleSpeed: 0.012 + rand() * 0.018
        });
      }
    }

    // Suspended out-of-focus smog / dust motes when AQI > 105 (unless heavy rain washes air)
    if (
      currentPlan.hazeT > 0.06 &&
      !(currentPlan.skyParticles === "rain" && currentPlan.particleTier >= 2)
    ) {
      var mCount = Math.round(64 * currentPlan.hazeT * mobileScale);
      for (var m = 0; m < mCount; m++) {
        smogMotes.push({
          x: rand() * viewW,
          y: rand() * (viewH * 0.85),
          r: 1.5 + rand() * 3.6,
          a: (0.045 + rand() * 0.11) * Math.min(1.2, currentPlan.hazeT + 0.2),
          vx: (0.06 + rand() * 0.16) * currentPlan.windSign,
          vy: (rand() - 0.5) * 0.05,
          phase: rand() * Math.PI * 2
        });
      }
    }
  }

  function drawSkyFrame() {
    if (!skyCtx || !currentPlan) return;
    skyCtx.clearRect(0, 0, viewW, viewH);

    var isDark = isDarkTheme();
    var scrollY = window.scrollY || window.pageYOffset || 0;

    // 1. Distant gentle cloud lightning glow during thunderstorms
    if (currentPlan.isStorm && stormFlash > 0.004) {
      var gFlash = skyCtx.createRadialGradient(
        viewW * 0.35,
        0,
        10,
        viewW * 0.35,
        0,
        Math.max(viewW, 650) * 0.75
      );
      gFlash.addColorStop(0, "rgba(195, 222, 255, " + stormFlash.toFixed(3) + ")");
      gFlash.addColorStop(1, "rgba(195, 222, 255, 0)");
      skyCtx.fillStyle = gFlash;
      skyCtx.fillRect(0, 0, viewW, viewH * 0.65);
    }

    // 2. Clear-night masthead stars (scroll naturally with top masthead sky, dark theme only)
    if (isDark && stars.length > 0 && scrollY < 540) {
      for (var s = 0; s < stars.length; s++) {
        var st = stars[s];
        var sy = st.docY - scrollY;
        if (sy < -10 || sy > viewH) continue;
        var skyFade = Math.max(0, 1 - (st.docY - 58) / 450);
        var tw = 0.82 + 0.18 * Math.sin(st.twinklePhase);
        var sa = st.a * skyFade * tw;
        if (sa <= 0.02) continue;
        var col = st.warm ? "255, 242, 224" : "224, 238, 255";

        skyCtx.beginPath();
        skyCtx.arc(st.x, sy, st.r, 0, Math.PI * 2);
        skyCtx.fillStyle = "rgba(" + col + ", " + sa.toFixed(3) + ")";
        skyCtx.fill();

        if (st.glint && sa > 0.3) {
          var arm = 4.2;
          skyCtx.strokeStyle = "rgba(" + col + ", " + (sa * 0.42).toFixed(3) + ")";
          skyCtx.lineWidth = 0.45;
          skyCtx.beginPath();
          skyCtx.moveTo(st.x - arm, sy);
          skyCtx.lineTo(st.x + arm, sy);
          skyCtx.moveTo(st.x, sy - arm);
          skyCtx.lineTo(st.x, sy + arm);
          skyCtx.stroke();
        }
      }
    }

    // 3. Suspended smog / dust motes
    if (smogMotes.length > 0) {
      var moteRgb =
        currentPlan.hazeType === "dust"
          ? isDark
            ? "208, 166, 108"
            : "178, 134, 76"
          : isDark
          ? "178, 168, 152"
          : "136, 128, 116";
      for (var m = 0; m < smogMotes.length; m++) {
        var mt = smogMotes[m];
        var gm = skyCtx.createRadialGradient(mt.x, mt.y, 0, mt.x, mt.y, mt.r);
        gm.addColorStop(0, "rgba(" + moteRgb + ", " + mt.a.toFixed(3) + ")");
        gm.addColorStop(0.5, "rgba(" + moteRgb + ", " + (mt.a * 0.48).toFixed(3) + ")");
        gm.addColorStop(1, "rgba(" + moteRgb + ", 0)");
        skyCtx.fillStyle = gm;
        skyCtx.beginPath();
        skyCtx.arc(mt.x, mt.y, mt.r, 0, Math.PI * 2);
        skyCtx.fill();
      }
    }

    // 4. Falling Snow / Rain / Hail
    var strongWind = currentPlan.windSpeed >= 20;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (p.kind === "snow") {
        if (strongWind && p.r > 1.3) {
          var tx = p.x - p.vx * 4.5;
          var ty = p.y - p.vy * 4.5;
          var lgS = skyCtx.createLinearGradient(tx, ty, p.x, p.y);
          var trailRgb = isDark ? "235, 244, 255" : "155, 188, 226";
          lgS.addColorStop(0, "rgba(" + trailRgb + ", 0)");
          lgS.addColorStop(1, "rgba(" + trailRgb + ", " + (p.a * 0.5).toFixed(3) + ")");
          skyCtx.strokeStyle = lgS;
          skyCtx.lineWidth = p.r * 1.1;
          skyCtx.lineCap = "round";
          skyCtx.beginPath();
          skyCtx.moveTo(tx, ty);
          skyCtx.lineTo(p.x, p.y);
          skyCtx.stroke();
        }

        skyCtx.beginPath();
        skyCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        if (isDark) {
          skyCtx.fillStyle = "rgba(235, 244, 255, " + p.a.toFixed(3) + ")";
          skyCtx.shadowColor = "rgba(200, 226, 255, 0.35)";
          skyCtx.shadowBlur = p.r > 1.8 ? 3 : 0;
          skyCtx.fill();
          skyCtx.shadowBlur = 0;
        } else {
          var docY = p.y + scrollY;
          if (docY < 460) {
            skyCtx.fillStyle =
              "rgba(255, 255, 255, " + Math.min(0.95, p.a + 0.18).toFixed(3) + ")";
            skyCtx.shadowColor = "rgba(110, 152, 205, 0.42)";
            skyCtx.shadowBlur = 3.5;
          } else {
            skyCtx.fillStyle = "rgba(168, 196, 230, " + (p.a * 0.58).toFixed(3) + ")";
            skyCtx.shadowBlur = 0;
          }
          skyCtx.fill();
          skyCtx.shadowBlur = 0;
        }
      } else if (p.kind === "rain") {
        var x2 = p.x + p.dxU * p.len;
        var y2 = p.y + p.dyU * p.len;
        var rCol = isDark ? "205, 230, 255" : "92, 138, 194";
        var lgR = skyCtx.createLinearGradient(p.x, p.y, x2, y2);
        lgR.addColorStop(0, "rgba(" + rCol + ", 0)");
        lgR.addColorStop(0.55, "rgba(" + rCol + ", " + (p.a * 0.55).toFixed(3) + ")");
        lgR.addColorStop(1, "rgba(" + rCol + ", " + p.a.toFixed(3) + ")");
        skyCtx.beginPath();
        skyCtx.moveTo(p.x, p.y);
        skyCtx.lineTo(x2, y2);
        skyCtx.strokeStyle = lgR;
        skyCtx.lineWidth = p.lw;
        skyCtx.lineCap = "round";
        skyCtx.stroke();
      } else if (p.kind === "hail") {
        skyCtx.beginPath();
        skyCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        skyCtx.fillStyle = isDark
          ? "rgba(235, 245, 255, " + p.a.toFixed(3) + ")"
          : "rgba(130, 172, 222, " + p.a.toFixed(3) + ")";
        skyCtx.fill();
      }
    }
  }

  function hasAnimatedEntities() {
    return (
      particles.length > 0 ||
      smogMotes.length > 0 ||
      stars.length > 0 ||
      (currentPlan && currentPlan.isStorm)
    );
  }

  function stepSky() {
    if (!currentPlan) {
      animId = null;
      return;
    }

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (p.kind === "snow") {
        p.phase += p.swayFreq;
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.phase) * p.swayAmp;
        if (p.y > viewH + 8) {
          p.y = -8;
          p.x = (p.x + viewW * 0.37) % viewW;
        }
      } else {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y > viewH + 60) {
          p.y = -60;
          p.x = Math.random() * viewW;
        }
      }
      if (p.x < -40) p.x = viewW + 30;
      else if (p.x > viewW + 40) p.x = -30;
    }

    for (var m = 0; m < smogMotes.length; m++) {
      var mt = smogMotes[m];
      mt.phase += 0.008;
      mt.x += mt.vx;
      mt.y += mt.vy + Math.sin(mt.phase) * 0.04;
      if (mt.x > viewW + 12) mt.x = -12;
      else if (mt.x < -12) mt.x = viewW + 12;
    }

    for (var s = 0; s < stars.length; s++) {
      stars[s].twinklePhase += stars[s].twinkleSpeed;
    }

    if (currentPlan.isStorm) {
      var now = Date.now();
      if (now >= nextStormAt) {
        stormFlash = 0.068;
        nextStormAt = now + 8000 + Math.random() * 11000;
      } else if (stormFlash > 0) {
        stormFlash *= 0.91;
        if (stormFlash < 0.003) stormFlash = 0;
      }
    }

    drawSkyFrame();
    animId = window.requestAnimationFrame(stepSky);
  }

  function startSkyLoop() {
    if (reduceMotion || animId != null || !hasAnimatedEntities()) return;
    animId = window.requestAnimationFrame(stepSky);
  }

  function stopSkyLoop() {
    if (animId != null) {
      window.cancelAnimationFrame(animId);
      animId = null;
    }
  }

  /* ---------- Apply Complete Plan & Lifecycle Listeners ---------- */
  var domReady = document.readyState === "complete";
  var pendingWeather = window.__ztowWeather || null;
  var appliedOnce = false;

  function applyWeatherFX(weatherObj) {
    stopSkyLoop();
    currentPlan = resolveFXPlan(weatherObj);
    assignedBoxes = null; // Re-draw appropriate level range for this weather

    if (currentPlan.skyMood && currentPlan.skyMood !== "clean") {
      root.setAttribute("data-wx-sky", currentPlan.skyMood);
    } else {
      root.removeAttribute("data-wx-sky");
    }

    applyHazeLayer(currentPlan);
    ensureSkyCanvas();
    seedSkyEntities();
    drawSkyFrame();
    renderBoxSurfaces();
    startSkyLoop();
    appliedOnce = true;
  }

  window.addEventListener("ztow:weather", function (e) {
    pendingWeather = e && e.detail ? e.detail : window.__ztowWeather;
    if (domReady) {
      applyWeatherFX(pendingWeather);
    }
  });

  window.addEventListener("ztow:weather-error", function () {
    if (domReady && !appliedOnce) {
      applyWeatherFX(null);
    }
  });

  document.addEventListener("visibilitychange", function () {
    if (reduceMotion) return;
    if (document.hidden) stopSkyLoop();
    else startSkyLoop();
  });

  var resizeTimer = null;
  var lastWidth = window.innerWidth || 0;

  window.addEventListener(
    "resize",
    function () {
      var curW = window.innerWidth || 0;
      resizeSkyCanvas();
      drawSkyFrame();
      if (Math.abs(curW - lastWidth) > 4) {
        lastWidth = curW;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(renderBoxSurfaces, 180);
      }
    },
    { passive: true }
  );

  window.addEventListener(
    "scroll",
    function () {
      if (reduceMotion && stars.length > 0) {
        drawSkyFrame();
      }
    },
    { passive: true }
  );

  window.addEventListener("ztow:themechange", function () {
    renderBoxSurfaces();
    drawSkyFrame();
  });

  function onLoadReady() {
    domReady = true;
    if (window.__ztowWeather) {
      applyWeatherFX(window.__ztowWeather);
    } else if (pendingWeather) {
      applyWeatherFX(pendingWeather);
    } else {
      // Wait briefly for live fetch; if still pending after 2.2s in holiday season, show gentle fallback until live weather arrives
      setTimeout(function () {
        if (!appliedOnce && !window.__ztowWeather) {
          applyWeatherFX(null);
        }
      }, 2200);
    }
  }

  if (document.readyState === "complete") {
    onLoadReady();
  } else {
    window.addEventListener("load", onLoadReady);
  }
})();
