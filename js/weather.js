/* ztow Blog — Visitor IP city detection + Open-Meteo live weather (Step 1: Data & UI readout) */
(function () {
  "use strict";

  var CACHE_KEY = "ztow_weather_v1";
  var CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

  var HARBIN_FALLBACK = {
    city: "哈尔滨",
    latitude: 45.7576,
    longitude: 126.6409,
    isFallback: true
  };

  // Fast coordinate lookup for major Chinese cities to save an extra geocoding round-trip
  var CN_CITY_COORDS = {
    "哈尔滨": [45.7576, 126.6409],
    "齐齐哈尔": [47.3543, 123.9182],
    "牡丹江": [44.5517, 129.6332],
    "佳木斯": [46.7999, 130.3189],
    "大庆": [46.5876, 125.1038],
    "鸡西": [45.2951, 130.9693],
    "长春": [43.8171, 125.3235],
    "吉林": [43.8379, 126.5496],
    "沈阳": [41.8057, 123.4315],
    "大连": [38.914, 121.6147],
    "北京": [39.9042, 116.4074],
    "天津": [39.0842, 117.201],
    "上海": [31.2304, 121.4737],
    "重庆": [29.563, 106.5516],
    "广州": [23.1291, 113.2644],
    "深圳": [22.5431, 114.0579],
    "珠海": [22.271, 113.5767],
    "佛山": [23.0215, 113.1214],
    "东莞": [23.0207, 113.7518],
    "杭州": [30.2741, 120.1551],
    "宁波": [29.8683, 121.544],
    "南京": [32.0603, 118.7969],
    "苏州": [31.2989, 120.5853],
    "无锡": [31.4912, 120.3119],
    "成都": [30.5728, 104.0668],
    "武汉": [30.5928, 114.3055],
    "西安": [34.3416, 108.9398],
    "长沙": [28.2282, 112.9388],
    "郑州": [34.7466, 113.6253],
    "济南": [36.6512, 117.1201],
    "青岛": [36.0671, 120.3826],
    "合肥": [31.8206, 117.2272],
    "福州": [26.0745, 119.2965],
    "厦门": [24.4798, 118.0894],
    "南昌": [28.682, 115.8579],
    "昆明": [25.0389, 102.7183],
    "贵阳": [26.647, 106.6302],
    "南宁": [22.817, 108.3665],
    "海口": [20.044, 110.1999],
    "三亚": [18.2528, 109.5119],
    "石家庄": [38.0428, 114.5149],
    "太原": [37.8706, 112.5489],
    "呼和浩特": [40.8426, 111.7492],
    "兰州": [36.0611, 103.8343],
    "西宁": [36.6171, 101.7782],
    "银川": [38.4872, 106.2309],
    "乌鲁木齐": [43.8256, 187.6168 - 100],
    "拉萨": [29.65, 91.1],
    "香港": [22.3193, 114.1694],
    "澳门": [22.1987, 113.5439],
    "台北": [25.033, 121.5654]
  };
  CN_CITY_COORDS["乌鲁木齐"] = [43.8256, 87.6168];

  // WMO Weather interpretation codes -> concise Chinese label & category
  var WMO_MAP = {
    0: ["晴", "clear"],
    1: ["少云", "clear"],
    2: ["多云", "cloudy"],
    3: ["阴", "cloudy"],
    45: ["雾", "fog"],
    48: ["冻雾", "fog"],
    51: ["毛毛雨", "rain"],
    53: ["毛毛雨", "rain"],
    55: ["密毛毛雨", "rain"],
    56: ["冻毛毛雨", "rain"],
    57: ["冻毛毛雨", "rain"],
    61: ["小雨", "rain"],
    63: ["中雨", "rain"],
    65: ["大雨", "rain"],
    66: ["冻雨", "rain"],
    67: ["强冻雨", "rain"],
    71: ["小雪", "snow"],
    73: ["中雪", "snow"],
    75: ["大雪", "snow"],
    77: ["雪粒", "snow"],
    80: ["小阵雨", "rain"],
    81: ["阵雨", "rain"],
    82: ["强阵雨", "rain"],
    85: ["阵雪", "snow"],
    86: ["强阵雪", "snow"],
    95: ["雷阵雨", "storm"],
    96: ["雷暴冰雹", "storm"],
    99: ["强雷暴冰雹", "storm"]
  };

  function cleanCityName(raw) {
    if (!raw || typeof raw !== "string") return "";
    var s = raw.trim();
    // Strip trailing administrative suffixes for a clean 2-3 char Chinese city display
    if (s.length > 2 && /市$/.test(s)) {
      s = s.replace(/市$/, "");
    } else if (s.length > 3 && /(地区|自治州|特别行政区)$/.test(s)) {
      s = s.replace(/(地区|自治州|特别行政区)$/, "");
    }
    return s;
  }

  function fetchJsonWithTimeout(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (controller) controller.abort();
        reject(new Error("Timeout: " + url));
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

  function geocodeCity(cityName) {
    var coords = CN_CITY_COORDS[cityName];
    if (coords) {
      return Promise.resolve({ latitude: coords[0], longitude: coords[1] });
    }
    var url =
      "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(cityName) +
      "&count=1&language=zh&format=json";
    return fetchJsonWithTimeout(url, 3500).then(function (data) {
      if (data && data.results && data.results.length > 0) {
        return {
          latitude: data.results[0].latitude,
          longitude: data.results[0].longitude
        };
      }
      throw new Error("Geocode empty");
    });
  }

  // 3-tier visitor IP geolocation:
  // Tier 1: Domestic direct IP API (avoids rule-based VPN routing visitor to Singapore/Tokyo)
  // Tier 2: Global zh-CN IP geolocation (ipwho.is / BigDataCloud)
  // Tier 3: Fallback to Harbin
  function detectLocation() {
    // Allow URL override for testing any city, e.g. ?city=哈尔滨 or ?city=三亚
    try {
      var overrideCity = new URLSearchParams(window.location.search).get("city");
      if (overrideCity) {
        var cleanedOverride = cleanCityName(overrideCity);
        return geocodeCity(cleanedOverride).then(function (pos) {
          return {
            city: cleanedOverride,
            latitude: pos.latitude,
            longitude: pos.longitude,
            isFallback: false
          };
        });
      }
    } catch (e) {}

    return fetchJsonWithTimeout("https://api.mir6.com/api/ip_json", 2600)
      .then(function (res) {
        var rawCity = res && res.data && (res.data.city || res.data.province);
        var city = cleanCityName(rawCity);
        if (!city) throw new Error("No CN city");
        return geocodeCity(city).then(function (pos) {
          return {
            city: city,
            latitude: pos.latitude,
            longitude: pos.longitude,
            isFallback: false
          };
        });
      })
      .catch(function () {
        return fetchJsonWithTimeout("https://ipwho.is/?lang=zh-CN", 2800).then(function (res) {
          if (!res || res.success === false || typeof res.latitude !== "number") {
            throw new Error("ipwho invalid");
          }
          var city = cleanCityName(res.city || res.region || res.country);
          if (!city) throw new Error("ipwho empty city");
          return {
            city: city,
            latitude: res.latitude,
            longitude: res.longitude,
            isFallback: false
          };
        });
      })
      .catch(function () {
        return fetchJsonWithTimeout(
          "https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=zh",
          3000
        ).then(function (res) {
          if (!res || typeof res.latitude !== "number") throw new Error("bdc invalid");
          var city = cleanCityName(res.city || res.locality || res.principalSubdivision);
          if (!city) throw new Error("bdc empty city");
          return {
            city: city,
            latitude: res.latitude,
            longitude: res.longitude,
            isFallback: false
          };
        });
      })
      .catch(function () {
        return HARBIN_FALLBACK;
      });
  }

  function fetchOpenMeteo(loc) {
    var url =
      "https://api.open-meteo.com/v1/forecast?latitude=" +
      Number(loc.latitude).toFixed(4) +
      "&longitude=" +
      Number(loc.longitude).toFixed(4) +
      "&current=temperature_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,snow_depth,weather_code,cloud_cover,wind_speed_10m&timezone=auto";

    return fetchJsonWithTimeout(url, 4500).then(function (data) {
      if (!data || !data.current) throw new Error("Open-Meteo empty current");
      var cur = data.current;
      var code = typeof cur.weather_code === "number" ? cur.weather_code : 0;
      var mapped = WMO_MAP[code] || ["晴", "clear"];
      var condition = mapped[0];
      var category = mapped[1];

      // Nighttime clear label refinement
      if (code === 0 && cur.is_day === 0) {
        condition = "晴夜";
      }

      var snowDepthM = typeof cur.snow_depth === "number" ? cur.snow_depth : 0;
      var snowDepthCm = Math.round(snowDepthM * 100);
      var snowfall = typeof cur.snowfall === "number" ? cur.snowfall : 0;
      var isSnowing = category === "snow" || snowfall > 0;

      return {
        city: loc.city,
        isFallbackCity: !!loc.isFallback,
        latitude: Number(loc.latitude.toFixed(4)),
        longitude: Number(loc.longitude.toFixed(4)),
        temp: Math.round(cur.temperature_2m),
        tempRaw: cur.temperature_2m,
        feelsLike: Math.round(cur.apparent_temperature),
        code: code,
        condition: condition,
        category: category,
        isDay: cur.is_day === 1,
        isSnowing: isSnowing,
        snowfallCm: snowfall,
        snowDepthCm: snowDepthCm,
        hasSnowOnGround: snowDepthCm > 0,
        precipitationMm: cur.precipitation || 0,
        cloudCover: cur.cloud_cover || 0,
        windSpeedKmh: cur.wind_speed_10m || 0,
        updatedAt: Date.now()
      };
    });
  }

  function readCache() {
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.get("weather_refresh") === "1" || params.get("city")) return null;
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
      if (params.get("city")) return; // Don't overwrite visitor cache during ?city= debug preview
      localStorage.setItem(CACHE_KEY, JSON.stringify(weather));
    } catch (e) {}
  }

  function renderWeatherBadges(w) {
    if (!w) return;
    var summaryText = w.city + " · " + w.temp + "°C " + w.condition;
    var detailParts = [
      w.city + (w.isFallbackCity ? "（默认回退）" : "（IP 自动识别）"),
      "实时 " + w.tempRaw + "°C（体感 " + w.feelsLike + "°C）",
      "天气：" + w.condition + " (WMO " + w.code + ")",
      "风速：" + w.windSpeedKmh + " km/h"
    ];
    if (w.snowDepthCm > 0) {
      detailParts.push("地面积雪：" + w.snowDepthCm + " cm");
    }
    var tooltip = detailParts.join(" · ");

    var navBadge = document.getElementById("navWeather");
    if (navBadge) {
      var dotEl = navBadge.querySelector(".weather-dot");
      var textEl = navBadge.querySelector(".weather-text");
      if (textEl) textEl.textContent = summaryText;
      if (dotEl) dotEl.setAttribute("data-cat", w.category);
      navBadge.setAttribute("title", tooltip);
      navBadge.classList.add("is-ready");
    }

    var footerBadge = document.getElementById("footerWeather");
    if (footerBadge) {
      footerBadge.textContent = summaryText;
      footerBadge.setAttribute("title", tooltip);
      footerBadge.classList.add("is-ready");
    }
  }

  function publishWeather(weather) {
    window.__ztowWeather = weather;
    renderWeatherBadges(weather);
    try {
      console.info("[ztow weather]", weather);
      window.dispatchEvent(new CustomEvent("ztow:weather", { detail: weather }));
    } catch (e) {}
  }

  function init() {
    var cached = readCache();
    if (cached) {
      publishWeather(cached);
      return;
    }
    detectLocation()
      .then(fetchOpenMeteo)
      .then(function (weather) {
        writeCache(weather);
        publishWeather(weather);
      })
      .catch(function () {
        // Silent fallback: leave badge hidden if network completely blocks Open-Meteo
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
