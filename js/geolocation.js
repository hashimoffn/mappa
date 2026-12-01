(function () {
  window.Mappa = window.Mappa || {};

  const SAVED_LOC_KEY = 'mappa_user_exact_v3';
  const DEFAULT_BAKU = [49.851, 40.3777]; // [lng, lat]

  function requestBrowserGPS(options) {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) {
        reject(new Error('NO_GEOLOCATION'));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });
  }

  async function fetchCityByIP() {
    const endpoints = [
      {
        url: 'https://ipwho.is/',
        parse: (d) =>
          d && d.success !== false && typeof d.latitude === 'number' && typeof d.longitude === 'number'
            ? [Number(d.longitude.toFixed(6)), Number(d.latitude.toFixed(6))]
            : null
      },
      {
        url: 'https://get.geojs.io/v1/ip/geo.json',
        parse: (d) => {
          const lat = parseFloat(d && d.latitude);
          const lng = parseFloat(d && d.longitude);
          return !Number.isNaN(lat) && !Number.isNaN(lng)
            ? [Number(lng.toFixed(6)), Number(lat.toFixed(6))]
            : null;
        }
      }
    ];

    for (const ep of endpoints) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetch(ep.url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) {
          const json = await res.json();
          const coords = ep.parse(json);
          if (coords) return coords;
        }
      } catch (_) {}
    }
    return null;
  }

  async function reverseGeocode(coords) {
    if (!Array.isArray(coords) || coords.length < 2) return '';
    const [lng, lat] = coords;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4500);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=az`,
        { signal: ctrl.signal }
      );
      clearTimeout(timer);
      if (!res.ok) return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      const data = await res.json();
      const addr = data.address || {};
      const street =
        addr.road ||
        addr.pedestrian ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.suburb ||
        data.name ||
        '';
      const area =
        addr.suburb ||
        addr.city_district ||
        addr.town ||
        addr.city ||
        addr.state ||
        '';
      if (street && area && street !== area) return `${street}, ${area}`;
      if (street) return street;
      if (data.display_name) {
        return data.display_name.split(',').slice(0, 2).join(',').trim();
      }
    } catch (_) {}
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }

  async function searchPlaces(query) {
    const q = String(query || '').trim();
    if (q.length < 2) return [];

    async function queryNominatim(restrictAz) {
      const url =
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}` +
        (restrictAz ? '&countrycodes=az' : '') +
        '&addressdetails=1&limit=6&accept-language=az';
      const res = await fetch(url);
      if (!res.ok) return [];
      const arr = await res.json();
      if (!Array.isArray(arr)) return [];
      return arr.map((item) => {
        const parts = String(item.display_name || '')
          .split(',')
          .map((s) => s.trim());
        return {
          shortName: item.name || parts[0] || q,
          subTitle: parts.slice(1, 4).join(', '),
          fullAddress: parts.slice(0, 3).join(', '),
          coords: [
            Number(parseFloat(item.lon).toFixed(6)),
            Number(parseFloat(item.lat).toFixed(6))
          ]
        };
      });
    }

    try {
      let results = await queryNominatim(true);
      if (results.length === 0) {
        results = await queryNominatim(false);
      }
      return results;
    } catch (_) {
      return [];
    }
  }

  function getSavedLocation() {
    try {
      const raw = localStorage.getItem(SAVED_LOC_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        Array.isArray(parsed.coords) &&
        parsed.coords.length === 2 &&
        typeof parsed.coords[0] === 'number' &&
        typeof parsed.coords[1] === 'number'
      ) {
        return parsed;
      }
    } catch (_) {}
    return null;
  }

  function saveConfirmedLocation(coords, address = '') {
    try {
      localStorage.setItem(
        SAVED_LOC_KEY,
        JSON.stringify({
          coords: [Number(coords[0].toFixed(6)), Number(coords[1].toFixed(6))],
          address,
          savedAt: new Date().toISOString()
        })
      );
    } catch (_) {}
  }

  function clearSavedLocation() {
    try {
      localStorage.removeItem(SAVED_LOC_KEY);
    } catch (_) {}
  }

  /**
   * Reliable Geolocation Strategy:
   * 1. Check user-confirmed exact location in localStorage first (unless forceFresh is true).
   * 2. Give browser GPS ample time (20s timeout so user can click "Allow" and Wi-Fi/GPS can scan!).
   * 3. If high-accuracy times out on desktop, try network geolocation (enableHighAccuracy: false).
   * 4. If browser geolocation is blocked (e.g. file:// in Chromium) or returns ultra-coarse ISP IP (> 2000m),
   *    flag needsConfirmation: true so user can confirm/drag their exact spot in 1 click!
   */
  async function detectLocation({ forceFresh = false } = {}) {
    if (!forceFresh) {
      const saved = getSavedLocation();
      if (saved) {
        const addr = saved.address || (await reverseGeocode(saved.coords));
        return {
          coords: saved.coords,
          accuracy: 15,
          source: 'saved',
          needsConfirmation: false,
          address: addr
        };
      }
    }

    let pos = null;
    try {
      pos = await requestBrowserGPS({
        enableHighAccuracy: true,
        timeout: 18000,
        maximumAge: 0
      });
    } catch (err) {
      // Only retry low-accuracy if user didn't explicitly deny permission (code 1 = PERMISSION_DENIED)
      if (!err || err.code !== 1) {
        try {
          pos = await requestBrowserGPS({
            enableHighAccuracy: false,
            timeout: 12000,
            maximumAge: 30000
          });
        } catch (_) {}
      }
    }

    if (pos && pos.coords) {
      const coords = [
        Number(pos.coords.longitude.toFixed(6)),
        Number(pos.coords.latitude.toFixed(6))
      ];
      const acc = Math.round(pos.coords.accuracy || 100);
      const addr = await reverseGeocode(coords);
      const isCoarseISP = acc > 1800;

      return {
        coords,
        accuracy: acc,
        source: isCoarseISP ? 'coarse-browser' : 'gps',
        needsConfirmation: isCoarseISP,
        address: addr
      };
    }

    // Fallback when navigator.geolocation fails (e.g. Linux without geoclue or file:// origin)
    const ipCoords = await fetchCityByIP();
    if (ipCoords) {
      const addr = await reverseGeocode(ipCoords);
      return {
        coords: ipCoords,
        accuracy: 2500,
        source: 'ip',
        needsConfirmation: true,
        address: addr
      };
    }

    return {
      coords: DEFAULT_BAKU.slice(),
      accuracy: 2500,
      source: 'fallback',
      needsConfirmation: true,
      address: 'Bakı'
    };
  }

  function startContinuousWatch(onBetterFix) {
    if (!('geolocation' in navigator)) return null;
    let bestAccuracy = Infinity;

    return navigator.geolocation.watchPosition(
      async (pos) => {
        if (!pos || !pos.coords) return;
        const acc = Math.round(pos.coords.accuracy || 500);
        // Accept any genuine GPS/Wi-Fi fix (<= 1500m) that improves or tracks real movement
        if (acc <= 1500 && (acc <= bestAccuracy * 1.25 || acc <= 120)) {
          bestAccuracy = Math.min(bestAccuracy, acc);
          const coords = [
            Number(pos.coords.longitude.toFixed(6)),
            Number(pos.coords.latitude.toFixed(6))
          ];
          onBetterFix({ coords, accuracy: acc });
        }
      },
      () => {},
      {
        enableHighAccuracy: true,
        timeout: 25000,
        maximumAge: 5000
      }
    );
  }

  window.Mappa.GeoService = {
    DEFAULT_BAKU,
    detectLocation,
    startContinuousWatch,
    reverseGeocode,
    searchPlaces,
    getSavedLocation,
    saveConfirmedLocation,
    clearSavedLocation
  };
})();
