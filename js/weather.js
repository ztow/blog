/* ztow Blog — Fixed Harbin ("此时的哈尔滨") live weather & CN Standard AQI */
(function () {
  "use strict";

  var CACHE_KEY = "ztow_weather_v3";
  var CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

  // Author's home city: Harbin (fixed regardless of visitor location)
  var HARBIN = {
    city: "哈尔滨",
    prefix: "此时的哈尔滨",
    latitude: 45.7576,
    longitude: 126.6409
  };

  // All 28 WMO Weather interpretation codes -> [label, category, intensityTier(0..3)]
  var WMO_MAP = {
    0:  ["晴", "clear", 0],
    1:  ["少云", "clear", 1],
    2:  ["多云", "cloudy", 2],
    3:  ["阴", "cloudy", 3],
    45: ["雾", "fog", 1],
    48: ["冻雾", "fog", 2],
    51: ["毛毛雨", "rain", 1],
    53: ["毛毛雨", "rain", 1],
    55: ["密毛毛雨", "rain", 2],
    56: ["冻毛毛雨", "rain", 1],
    57: ["冻毛毛雨", "rain", 2],
    61: ["小雨", "rain", 1],
    63: ["中雨", "rain", 2],
    65: ["大雨", "rain", 3],
    66: ["冻雨", "rain", 2],
    67: ["强冻雨", "rain", 3],
    71: ["小雪", "snow", 1],
    73: ["中雪", "snow", 2],
    75: ["大雪", "snow", 3],
    77: ["雪粒", "snow", 2],
    80: ["小阵雨", "rain", 1],
    81: ["阵雨", "rain", 2],
    82: ["强阵雨", "rain", 3],
    85: ["阵雪", "snow", 2],
    86: ["强阵雪", "snow", 3],
    95: ["雷阵雨", "storm", 3],
    96: ["雷暴冰雹", "storm", 3],
    99: ["强雷暴冰雹", "storm", 3]
  };

  // CN Standard HJ 633-2012 IAQI calculation from PM2.5 & PM10 (μg/m³)
  function calcLinearIaqi(val, bp) {
    if (typeof val !== "number" || val < 0) return 0;
    for (var i = 0; i < bp.length - 1; i++) {
      if (val <= bp[i + 1][0]) {
        var cLow = bp[i][0],
          cHigh = bp[i + 1][0];
        var iLow = bp[i][1],
          iHigh = bp[i + 1][1];
        return ((iHigh - iLow) / (cHigh - cLow)) * (val - cLow) + iLow;
      }
    }
    return 500;
  }

  var BP_PM25 = [
    [0, 0],
    [35, 50],
    [75, 100],
    [115, 150],
    [150, 200],
    [250, 300],
    [350, 400],
    [500, 500]
  ];
  var BP_PM10 = [
    [0, 0],
    [50, 50],
    [150, 100],
    [250, 150],
    [350, 200],
    [420, 300],
    [500, 400],
    [600, 500]
  ];

  function evaluateAirQuality(aqCur) {
    if (!aqCur) {
      return { aqi: null, aqiLabel: "", aqiTier: "good", airType: "clean", pm25: null, pm10: null, dust: 0 };
    }
    var pm25 = typeof aqCur.pm2_5 === "number" ? aqCur.pm2_5 : null;
    var pm10 = typeof aqCur.pm10 === "number" ? aqCur.pm10 : null;
    var dust = typeof aqCur.dust === "number" ? aqCur.dust : 0;
    var usAqi = typeof aqCur.us_aqi === "number" ? aqCur.us_aqi : null;

    var iaqi25 = pm25 != null ? calcLinearIaqi(pm25, BP_PM25) : 0;
    var iaqi10 = pm10 != null ? calcLinearIaqi(pm10, BP_PM10) : 0;
    var aqi = pm25 != null || pm10 != null ? Math.round(Math.max(iaqi25, iaqi10)) : usAqi;

    if (aqi == null) {
      return { aqi: null, aqiLabel: "", aqiTier: "good", airType: "clean", pm25: pm25, pm10: pm10, dust: dust };
    }

    var isDust =
      aqi > 100 && (dust >= 55 || (pm10 != null && pm10 >= 180 && pm10 / Math.max(1, pm25 || 1) >= 2.3));

    var label = "优";
    var tier = "good";
    if (aqi <= 50) {
      label = "优";
      tier = "good";
    } else if (aqi <= 100) {
      label = "良";
      tier = "good";
    } else if (aqi <= 150) {
      label = isDust ? "浮尘" : "轻度";
      tier = "mod";
    } else if (aqi <= 200) {
      label = isDust ? "沙尘" : "中度";
      tier = "heavy";
    } else if (aqi <= 300) {
      label = isDust ? "沙尘" : "重度";
      tier = "heavy";
    } else {
      label = isDust ? "强沙尘" : "严重";
      tier = "severe";
    }

    return {
      aqi: aqi,
      aqiLabel: label,
      aqiTier: tier,
      airType: aqi <= 100 ? "clean" : isDust ? "dust" : "smog",
      pm25: pm25,
      pm10: pm10,
      dust: dust
    };
  }

  function fetchJsonWithTimeout(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (controller) controller.abort();
        reject(new Error("Timeout"));
      }, timeoutMs);

      fetch(url, controller ? { signal: controller.signal } : undefined)
        .then(function (res) {
          clearTimeout(timer);
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(resolve)
        .catch(function (err) {
          clearTimeout(timer);
          reject(err);
        });
    });
  }

  function fetchHarbinWeatherAndAir() {
    var lat = HARBIN.latitude.toFixed(4);
    var lon = HARBIN.longitude.toFixed(4);

    var wxUrl =
      "https://api.open-meteo.com/v1/forecast?latitude=" +
      lat +
      "&longitude=" +
      lon +
      "&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,rain,showers,snowfall,snow_depth,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m&timezone=Asia%2FShanghai";

    var aqUrl =
      "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" +
      lat +
      "&longitude=" +
      lon +
      "&current=us_aqi,pm10,pm2_5,dust";

    var pWx = fetchJsonWithTimeout(wxUrl, 4500);
    var pAq = fetchJsonWithTimeout(aqUrl, 4000).catch(function () {
      return null;
    });

    return Promise.all([pWx, pAq]).then(function (pair) {
      var data = pair[0];
      var aqData = pair[1];
      if (!data || !data.current) throw new Error("Open-Meteo empty");

      var cur = data.current;
      var code = typeof cur.weather_code === "number" ? cur.weather_code : 0;
      var mapped = WMO_MAP[code] || ["晴", "clear", 0];
      var condition = mapped[0];
      var category = mapped[1];
      var precipTier = mapped[2];

      if (code === 0 && cur.is_day === 0) {
        condition = "晴夜";
      } else if (code === 1 && cur.is_day === 0) {
        condition = "少云夜";
      }

      var air = evaluateAirQuality(aqData && aqData.current);
      if (category === "clear" || category === "cloudy") {
        if (air.airType === "dust" && air.aqi >= 150) {
          condition = air.aqiLabel;
        } else if (air.airType === "smog" && air.aqi >= 180) {
          condition = "霾";
        }
      }

      var snowDepthM = typeof cur.snow_depth === "number" ? cur.snow_depth : 0;
      var snowDepthCm = Math.round(snowDepthM * 100);
      var snowfall = typeof cur.snowfall === "number" ? cur.snowfall : 0;
      var isSnowing = category === "snow" || snowfall > 0;
      var isRaining = category === "rain" || category === "storm";

      return {
        city: HARBIN.city,
        latitude: HARBIN.latitude,
        longitude: HARBIN.longitude,
        temp: Math.round(cur.temperature_2m),
        tempRaw: cur.temperature_2m,
        feelsLike: Math.round(cur.apparent_temperature),
        humidity: cur.relative_humidity_2m || null,
        code: code,
        condition: condition,
        category: category,
        precipTier: precipTier,
        isDay: cur.is_day === 1,
        isSnowing: isSnowing,
        isRaining: isRaining,
        isStorm: category === "storm",
        isHail: code === 96 || code === 99,
        isGraupel: code === 77,
        isFog: category === "fog",
        isFreezingFog: code === 48,
        snowfallCm: snowfall,
        snowDepthCm: snowDepthCm,
        hasSnowOnGround: snowDepthCm > 0,
        precipitationMm: cur.precipitation || 0,
        cloudCover: typeof cur.cloud_cover === "number" ? cur.cloud_cover : 0,
        windSpeedKmh: cur.wind_speed_10m || 0,
        windGustsKmh: cur.wind_gusts_10m || cur.wind_speed_10m || 0,
        windDirDeg: typeof cur.wind_direction_10m === "number" ? cur.wind_direction_10m : 0,
        aqi: air.aqi,
        aqiLabel: air.aqiLabel,
        aqiTier: air.aqiTier,
        airType: air.airType,
        pm25: air.pm25,
        pm10: air.pm10,
        updatedAt: Date.now()
      };
    });
  }

  // Optional debug presets via ?wx=snowstorm|sunnyfreeze|rainstorm|drizzle|clearnight|smog|dust|fog
  function getDebugPreset() {
    try {
      var wx = new URLSearchParams(window.location.search).get("wx");
      if (!wx) return null;
      var presets = {
        snowstorm: {
          city: "哈尔滨", temp: -15, tempRaw: -15.2, feelsLike: -24, code: 75, condition: "大雪",
          category: "snow", precipTier: 3, isDay: false, isSnowing: true, isRaining: false,
          snowDepthCm: 16, hasSnowOnGround: true, windSpeedKmh: 30, windDirDeg: 315, cloudCover: 95,
          aqi: 42, aqiLabel: "优", aqiTier: "good", airType: "clean"
        },
        sunnyfreeze: {
          city: "哈尔滨", temp: -22, tempRaw: -22.1, feelsLike: -29, code: 1, condition: "少云",
          category: "clear", precipTier: 1, isDay: true, isSnowing: false, isRaining: false,
          snowDepthCm: 12, hasSnowOnGround: true, windSpeedKmh: 9, windDirDeg: 290, cloudCover: 18,
          aqi: 36, aqiLabel: "优", aqiTier: "good", airType: "clean"
        },
        rainstorm: {
          city: "哈尔滨", temp: 21, tempRaw: 21.3, feelsLike: 23, code: 95, condition: "雷阵雨",
          category: "storm", precipTier: 3, isDay: false, isSnowing: false, isRaining: true, isStorm: true,
          snowDepthCm: 0, hasSnowOnGround: false, windSpeedKmh: 34, windDirDeg: 135, cloudCover: 100,
          aqi: 26, aqiLabel: "优", aqiTier: "good", airType: "clean"
        },
        drizzle: {
          city: "哈尔滨", temp: 15, tempRaw: 15.1, feelsLike: 15, code: 53, condition: "毛毛雨",
          category: "rain", precipTier: 1, isDay: true, isSnowing: false, isRaining: true,
          snowDepthCm: 0, hasSnowOnGround: false, windSpeedKmh: 6, windDirDeg: 90, cloudCover: 88,
          aqi: 38, aqiLabel: "优", aqiTier: "good", airType: "clean"
        },
        clearnight: {
          city: "哈尔滨", temp: 14, tempRaw: 14.0, feelsLike: 13, code: 0, condition: "晴夜",
          category: "clear", precipTier: 0, isDay: false, isSnowing: false, isRaining: false,
          snowDepthCm: 0, hasSnowOnGround: false, windSpeedKmh: 5, windDirDeg: 0, cloudCover: 4,
          aqi: 28, aqiLabel: "优", aqiTier: "good", airType: "clean"
        },
        smog: {
          city: "哈尔滨", temp: -16, tempRaw: -16.4, feelsLike: -21, code: 2, condition: "霾",
          category: "cloudy", precipTier: 0, isDay: false, isSnowing: false, isRaining: false,
          snowDepthCm: 8, hasSnowOnGround: true, windSpeedKmh: 4, windDirDeg: 210, cloudCover: 65,
          aqi: 236, aqiLabel: "重度", aqiTier: "heavy", airType: "smog", pm25: 186, pm10: 210
        },
        dust: {
          city: "哈尔滨", temp: 11, tempRaw: 11.2, feelsLike: 8, code: 2, condition: "沙尘",
          category: "cloudy", precipTier: 0, isDay: true, isSnowing: false, isRaining: false,
          snowDepthCm: 0, hasSnowOnGround: false, windSpeedKmh: 28, windDirDeg: 300, cloudCover: 50,
          aqi: 285, aqiLabel: "沙尘", aqiTier: "severe", airType: "dust", pm25: 92, pm10: 410
        },
        fog: {
          city: "哈尔滨", temp: -5, tempRaw: -5.2, feelsLike: -9, code: 48, condition: "冻雾",
          category: "fog", precipTier: 2, isDay: false, isSnowing: false, isRaining: false, isFog: true, isFreezingFog: true,
          snowDepthCm: 0, hasSnowOnGround: false, windSpeedKmh: 3, windDirDeg: 0, cloudCover: 90,
          aqi: 142, aqiLabel: "轻度", aqiTier: "mod", airType: "smog", pm25: 108, pm10: 120
        }
      };
      if (presets[wx]) {
        var p = presets[wx];
        p.isDebugPreset = true;
        p.updatedAt = Date.now();
        return p;
      }
    } catch (e) {}
    return null;
  }

  function readCache() {
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.get("weather_refresh") === "1" || params.get("wx")) return null;
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.updatedAt) return null;
      if (Date.now() - parsed.updatedAt > CACHE_TTL_MS) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function writeCache(weather) {
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.get("wx")) return;
      localStorage.removeItem("ztow_weather_v1");
      localStorage.removeItem("ztow_weather_v2");
      localStorage.setItem(CACHE_KEY, JSON.stringify(weather));
    } catch (e) {}
  }

  function renderWeatherBadges(w) {
    if (!w) return;
    var summaryText = HARBIN.prefix + " · " + w.temp + "°C " + w.condition;
    var detailParts = [
      HARBIN.prefix + (w.isDebugPreset ? "（场景预览）" : ""),
      "实时 " + w.tempRaw + "°C（体感 " + w.feelsLike + "°C）",
      "天气：" + w.condition + " (WMO " + w.code + ")",
      "风速：" + w.windSpeedKmh + " km/h"
    ];
    if (w.snowDepthCm > 0) {
      detailParts.push("地面积雪：" + w.snowDepthCm + " cm");
    }
    if (w.aqi != null) {
      var aqDetail = "空气质量：AQI " + w.aqi + " " + w.aqiLabel;
      if (w.pm25 != null) aqDetail += " (PM2.5 " + Math.round(w.pm25) + " μg/m³)";
      detailParts.push(aqDetail);
    }
    var tooltip = detailParts.join(" · ");

    var showAqiPill = w.aqi != null && w.aqi > 100;

    var navBadge = document.getElementById("navWeather");
    if (navBadge) {
      var dotEl = navBadge.querySelector(".weather-dot");
      var textEl = navBadge.querySelector(".weather-text");
      var aqiEl = navBadge.querySelector(".weather-aqi");
      if (textEl) textEl.textContent = summaryText;
      if (dotEl) {
        dotEl.setAttribute("data-cat", showAqiPill && w.aqi >= 151 ? "haze" : w.category);
      }
      if (aqiEl) {
        if (showAqiPill) {
          aqiEl.textContent = "AQI " + w.aqi + " " + w.aqiLabel;
          aqiEl.setAttribute("data-tier", w.aqiTier);
          aqiEl.classList.add("is-visible");
        } else {
          aqiEl.textContent = "";
          aqiEl.removeAttribute("data-tier");
          aqiEl.classList.remove("is-visible");
        }
      }
      navBadge.setAttribute("title", tooltip);
      navBadge.classList.add("is-ready");
    }

    var footerBadge = document.getElementById("footerWeather");
    if (footerBadge) {
      footerBadge.textContent = showAqiPill
        ? summaryText + " · AQI " + w.aqi + " " + w.aqiLabel
        : summaryText;
      footerBadge.setAttribute("title", tooltip);
      footerBadge.classList.add("is-ready");
    }
  }

  function publishWeather(weather) {
    window.__ztowWeather = weather;
    renderWeatherBadges(weather);
    try {
      window.dispatchEvent(new CustomEvent("ztow:weather", { detail: weather }));
    } catch (e) {}
  }

  function init() {
    var preset = getDebugPreset();
    if (preset) {
      publishWeather(preset);
      return;
    }
    var cached = readCache();
    if (cached) {
      publishWeather(cached);
      return;
    }
    fetchHarbinWeatherAndAir()
      .then(function (weather) {
        writeCache(weather);
        publishWeather(weather);
      })
      .catch(function () {
        try {
          window.dispatchEvent(new CustomEvent("ztow:weather-error"));
        } catch (e) {}
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
