/* ztow Blog — Holiday / Winter subtle snow & frost effect */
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

  function isDarkTheme() {
    return root.getAttribute("data-theme") === "dark";
  }

  /* ---------- 1. Organic Snow Cap SVG on top edge ---------- */
  function attachSnowCap(el, opts) {
    if (!el) return;
    var rect = el.getBoundingClientRect();
    var W = Math.round(rect.width);
    if (W < 60) return;

    var isDark = isDarkTheme();
    var rand = mulberry32(opts.seed || 101);
    var inset = opts.inset != null ? opts.inset : 20;
    var baseH = opts.height || 5.8;
    var svgH = 22;
    var baseline = 16;

    var p1 = rand() * Math.PI * 2;
    var p2 = rand() * Math.PI * 2;
    var p3 = rand() * Math.PI * 2;
    var p4 = rand() * Math.PI * 2;

    var f1 = ((2.4 + rand() * 1.2) * Math.PI * 2) / W;
    var f2 = ((7.2 + rand() * 2.5) * Math.PI * 2) / W;
    var f3 = ((16.5 + rand() * 5.0) * Math.PI * 2) / W;
    var f4 = ((34.0 + rand() * 8.0) * Math.PI * 2) / W;

    function smoothstep(edge0, edge1, x) {
      var t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    }

    var startX = inset;
    var endX = W - inset;
    if (endX - startX < 24) return;
    var taper = Math.min(32, (endX - startX) * 0.14);

    var ptsTop = [];
    var ptsMid = [];
    var step = 2.5;
    for (var x = startX; x <= endX; x += step) {
      var envL = smoothstep(startX, startX + taper, x);
      var envR = smoothstep(endX, endX - taper, x);
      var env = envL * envR;

      var wave =
        Math.sin(x * f1 + p1) * 1.25 +
        Math.sin(x * f2 + p2) * 0.85 +
        Math.sin(x * f3 + p3) * 0.48 +
        Math.sin(x * f4 + p4) * 0.24;

      var h = Math.max(0.35, (baseH + wave) * env);
      ptsTop.push([x, baseline - h]);
      ptsMid.push([x, baseline - h * 0.44]);
    }
    ptsTop.push([endX, baseline + 0.5]);
    ptsMid.push([endX, baseline + 0.7]);

    function buildPath(pts, bottomOffset) {
      var d = "M " + startX.toFixed(1) + " " + (baseline + bottomOffset).toFixed(1);
      for (var i = 0; i < pts.length; i++) {
        d += " L " + pts[i][0].toFixed(1) + " " + pts[i][1].toFixed(2);
      }
      d += " L " + endX.toFixed(1) + " " + (baseline + bottomOffset).toFixed(1) + " Z";
      return d;
    }

    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "xmas-snow-cap");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("viewBox", "0 0 " + W + " " + svgH);
    svg.setAttribute("width", W);
    svg.setAttribute("height", svgH);
    svg.style.top = -baseline + 0.5 + "px";

    var defs = document.createElementNS(svgNS, "defs");
    var gradId = "xmasSnowGrad_" + (opts.seed || 1) + "_" + W;
    var lg = document.createElementNS(svgNS, "linearGradient");
    lg.setAttribute("id", gradId);
    lg.setAttribute("x1", "0");
    lg.setAttribute("y1", "0");
    lg.setAttribute("x2", "0");
    lg.setAttribute("y2", "1");

    var s1 = document.createElementNS(svgNS, "stop");
    s1.setAttribute("offset", "0%");
    s1.setAttribute("stop-color", isDark ? "#f2f8ff" : "#ffffff");

    var s2 = document.createElementNS(svgNS, "stop");
    s2.setAttribute("offset", "65%");
    s2.setAttribute("stop-color", isDark ? "#d7e7fb" : "#e3eefc");

    var s3 = document.createElementNS(svgNS, "stop");
    s3.setAttribute("offset", "100%");
    s3.setAttribute("stop-color", isDark ? "#b9d0ee" : "#c8dbf3");

    lg.appendChild(s1);
    lg.appendChild(s2);
    lg.appendChild(s3);
    defs.appendChild(lg);
    svg.appendChild(defs);

    var pathBase = document.createElementNS(svgNS, "path");
    pathBase.setAttribute("d", buildPath(ptsTop, 1.2));
    pathBase.setAttribute("fill", "url(#" + gradId + ")");
    if (!isDark) {
      pathBase.setAttribute("stroke", "rgba(138, 176, 220, 0.48)");
      pathBase.setAttribute("stroke-width", "0.7");
    } else {
      pathBase.setAttribute("stroke", "rgba(240, 248, 255, 0.35)");
      pathBase.setAttribute("stroke-width", "0.4");
    }
    svg.appendChild(pathBase);

    var pathCrest = document.createElementNS(svgNS, "path");
    var dCrest = "M " + ptsTop[0][0].toFixed(1) + " " + ptsTop[0][1].toFixed(2);
    for (var j = 1; j < ptsTop.length; j++) {
      dCrest += " L " + ptsTop[j][0].toFixed(1) + " " + ptsTop[j][1].toFixed(2);
    }
    for (var k = ptsMid.length - 1; k >= 0; k--) {
      dCrest += " L " + ptsMid[k][0].toFixed(1) + " " + ptsMid[k][1].toFixed(2);
    }
    dCrest += " Z";
    pathCrest.setAttribute("d", dCrest);
    pathCrest.setAttribute("fill", isDark ? "rgba(246, 251, 255, 0.85)" : "rgba(255, 255, 255, 0.92)");
    svg.appendChild(pathCrest);

    el.appendChild(svg);
  }

  /* ---------- 2. Window-Pane Matte Frost Grain & Hairline Ice Filaments ---------- */
  function attachCornerFrost(el, opts) {
    if (!el) return;
    var rect = el.getBoundingClientRect();
    var W = Math.round(rect.width);
    var H = Math.round(rect.height);
    if (W < 60 || H < 36) return;

    var isDark = isDarkTheme();
    var dpr = Math.min(2, window.devicePixelRatio || 1);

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

    var rand = mulberry32(opts.seed || 202);
    var reach = opts.reach || Math.min(110, Math.max(54, Math.min(W, H) * 0.52));
    var intensity = opts.intensity != null ? opts.intensity : 1.0;
    var onPhotoTop = !!opts.onPhotoTop;

    var corners = [
      [W, 0, -1, 1, 1.05 * intensity, true],
      [W, H, -1, -1, 0.88 * intensity, false],
      [0, H, 1, -1, 0.72 * intensity, false],
      [0, 0, 1, 1, 0.55 * intensity, true]
    ];

    corners.forEach(function (c) {
      var cx = c[0],
        cy = c[1],
        dx = c[2],
        dy = c[3],
        w = c[4],
        isTop = c[5];
      if (w <= 0.05) return;

      var lightFrost = isDark || (isTop && onPhotoTop);
      var rgb = lightFrost ? "232, 242, 255" : "126, 166, 215";
      var mistAlpha = (lightFrost ? 0.17 : 0.13) * w;

      var rMist = reach * (0.88 + rand() * 0.24);
      var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rMist);
      grad.addColorStop(0, "rgba(" + rgb + ", " + mistAlpha.toFixed(3) + ")");
      grad.addColorStop(0.42, "rgba(" + rgb + ", " + (mistAlpha * 0.48).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(" + rgb + ", 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      var grainCount = Math.round((opts.compact ? 170 : 280) * w);
      for (var d = 0; d < grainCount; d++) {
        var r = Math.pow(rand(), 2.1) * reach * 0.92;
        var theta = rand() * (Math.PI * 0.5);
        var px = cx + dx * Math.cos(theta) * r * 1.18;
        var py = cy + dy * Math.sin(theta) * r * 0.88;
        var falloff = Math.max(0, 1 - r / (reach * 0.94));
        var pAlpha = (lightFrost ? 0.46 : 0.38) * falloff * (0.2 + rand() * 0.8) * w;
        var pSize = 0.32 + rand() * 0.72;
        ctx.beginPath();
        ctx.arc(px, py, pSize, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + rgb + ", " + pAlpha.toFixed(3) + ")";
        ctx.fill();
      }

      var filamentCount = Math.round((opts.compact ? 22 : 34) * w);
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

        var lineAlpha = (lightFrost ? 0.09 + rand() * 0.22 : 0.1 + rand() * 0.2) * w;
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

  function renderAllDecorations() {
    clearDecorations();

    // Home page targets
    var catBar = document.querySelector(".cat-bar");
    if (catBar) {
      attachSnowCap(catBar, { seed: 14, inset: 22, height: 5.8 });
      attachCornerFrost(catBar, { seed: 140, reach: 68, compact: true, intensity: 1.05 });
    }

    var featured = document.querySelector(".featured-post");
    if (featured) {
      attachSnowCap(featured, { seed: 23, inset: 20, height: 6.8 });
      attachCornerFrost(featured, { seed: 230, reach: 112, intensity: 1.0, onPhotoTop: true });
    }

    var sideAbout = document.querySelector(".home-side .side-about");
    if (sideAbout) {
      attachSnowCap(sideAbout, { seed: 31, inset: 14, height: 5.6 });
      attachCornerFrost(sideAbout, { seed: 310, reach: 82, intensity: 0.9 });
    }

    var cards = document.querySelectorAll(".post-card");
    for (var i = 0; i < cards.length; i++) {
      attachSnowCap(cards[i], { seed: 47 + i * 19, inset: 16, height: 5.0 });
      attachCornerFrost(cards[i], { seed: 470 + i * 31, reach: 78, intensity: 0.72, onPhotoTop: true });
    }

    // Archive page sidebar top card
    var archiveSideCard = document.querySelector(".archive-side .side-card");
    if (archiveSideCard) {
      attachSnowCap(archiveSideCard, { seed: 61, inset: 14, height: 5.6 });
      attachCornerFrost(archiveSideCard, { seed: 610, reach: 82, intensity: 0.88 });
    }

    // About page cards
    var aboutHero = document.querySelector(".about-hero-card");
    if (aboutHero) {
      attachSnowCap(aboutHero, { seed: 71, inset: 20, height: 6.4 });
      attachCornerFrost(aboutHero, { seed: 710, reach: 105, intensity: 0.95 });
    }
    var aboutContact = document.querySelector(".about-contact");
    if (aboutContact) {
      attachSnowCap(aboutContact, { seed: 73, inset: 20, height: 5.6 });
      attachCornerFrost(aboutContact, { seed: 730, reach: 92, intensity: 0.85 });
    }

    // Post page bottom pager cards
    var pagers = document.querySelectorAll(".pager-card:not(.is-empty)");
    for (var p = 0; p < pagers.length; p++) {
      attachSnowCap(pagers[p], { seed: 83 + p * 11, inset: 14, height: 5.0 });
      attachCornerFrost(pagers[p], { seed: 830 + p * 23, reach: 74, intensity: 0.8 });
    }
  }

  /* ---------- 3. Gentle Ambient Pinpoint Snowfall ---------- */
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
    var rand = mulberry32(20261225);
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

  /* ---------- Lifecycle, Resize & Theme Sync ---------- */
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
