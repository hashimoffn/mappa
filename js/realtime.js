(function () {
  window.Mappa = window.Mappa || {};

  const STORAGE_KEY = 'mappa_incidents_v3';
  const API_BASE =
    window.location.protocol === 'http:' || window.location.protocol === 'https:'
      ? window.location.origin
      : 'http://localhost:3001';

  class RealtimeService {
    constructor(handlers = {}) {
      this.handlers = handlers;
      this.backendConnected = false;
      this.socket = null;
      this.channel =
        typeof BroadcastChannel !== 'undefined'
          ? new BroadcastChannel('mappa_live_sync_v3')
          : null;

      if (this.channel) {
        this.channel.onmessage = (event) => {
          const msg = event.data || {};
          if (msg.type === 'incident:created' && this.handlers.onCreated) {
            this.handlers.onCreated(msg.payload);
          } else if (msg.type === 'incident:updated' && this.handlers.onUpdated) {
            this.handlers.onUpdated(msg.payload);
          } else if (msg.type === 'incident:resolved' && this.handlers.onResolved) {
            this.handlers.onResolved(msg.payload);
          }
        };
      }
    }

    getLocalFeatures() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (_) {}
      const seed = JSON.parse(JSON.stringify(window.Mappa.INITIAL_FEATURES));
      this.saveLocalFeatures(seed);
      return seed;
    }

    saveLocalFeatures(features) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(features));
      } catch (_) {}
    }

    async init() {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1800);
        const res = await fetch(`${API_BASE}/api/incidents.geojson`, {
          signal: controller.signal
        });
        clearTimeout(timer);

        if (res.ok) {
          const geojson = await res.json();
          this.backendConnected = true;
          this.connectSocket();
          return Array.isArray(geojson.features) ? geojson.features : [];
        }
      } catch (_) {}

      this.backendConnected = false;
      return this.getLocalFeatures();
    }

    connectSocket() {
      if (typeof window.io !== 'function') return;
      try {
        this.socket = window.io(API_BASE, {
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 5
        });

        this.socket.on('incident:created', (feature) => {
          if (this.handlers.onCreated) this.handlers.onCreated(feature);
        });
        this.socket.on('incident:updated', (feature) => {
          if (this.handlers.onUpdated) this.handlers.onUpdated(feature);
        });
        this.socket.on('incident:resolved', (data) => {
          if (this.handlers.onResolved) this.handlers.onResolved(data);
        });
      } catch (_) {}
    }

    async createIncident(payload) {
      if (this.backendConnected) {
        try {
          const res = await fetch(`${API_BASE}/api/incidents`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          if (res.ok) return await res.json();
        } catch (_) {}
      }

      const sevInfo =
        window.Mappa.SEVERITIES[payload.severity] || window.Mappa.SEVERITIES.medium;
      const catInfo =
        window.Mappa.CATEGORIES[payload.category] || window.Mappa.CATEGORIES.accident;
      const id = `inc-${Date.now()}`;

      const newFeature = {
        type: 'Feature',
        id,
        geometry: {
          type: 'Point',
          coordinates: [
            Number(Number(payload.lng).toFixed(6)),
            Number(Number(payload.lat).toFixed(6))
          ]
        },
        properties: {
          id,
          category: payload.category || 'accident',
          title: (payload.title || '').trim() || catInfo.defaultTitle,
          description: (payload.description || '').trim(),
          severity: sevInfo.id,
          reporter: (payload.reporter || '').trim() || 'Sürücü',
          address: payload.address || 'Cari Konum',
          confirmations: 1,
          createdAt: new Date().toISOString()
        }
      };

      const list = this.getLocalFeatures();
      list.unshift(newFeature);
      this.saveLocalFeatures(list);

      if (this.channel) {
        this.channel.postMessage({ type: 'incident:created', payload: newFeature });
      }
      if (this.handlers.onCreated) this.handlers.onCreated(newFeature);
      return newFeature;
    }

    async confirmIncident(id) {
      if (this.backendConnected) {
        try {
          const res = await fetch(`${API_BASE}/api/incidents/${id}/confirm`, {
            method: 'POST'
          });
          if (res.ok) return await res.json();
        } catch (_) {}
      }

      const list = this.getLocalFeatures();
      const idx = list.findIndex((f) => f.id === id);
      if (idx === -1) return null;

      list[idx].properties.confirmations = (list[idx].properties.confirmations || 1) + 1;
      list[idx].properties.lastConfirmedAt = new Date().toISOString();
      this.saveLocalFeatures(list);

      if (this.channel) {
        this.channel.postMessage({ type: 'incident:updated', payload: list[idx] });
      }
      if (this.handlers.onUpdated) this.handlers.onUpdated(list[idx]);
      return list[idx];
    }

    async resolveIncident(id) {
      if (this.backendConnected) {
        try {
          const res = await fetch(`${API_BASE}/api/incidents/${id}/resolve`, {
            method: 'POST'
          });
          if (res.ok) return await res.json();
        } catch (_) {}
      }

      const list = this.getLocalFeatures().filter((f) => f.id !== id);
      this.saveLocalFeatures(list);

      if (this.channel) {
        this.channel.postMessage({ type: 'incident:resolved', payload: { id } });
      }
      if (this.handlers.onResolved) this.handlers.onResolved({ id });
      return { ok: true, id };
    }
  }

  window.Mappa.RealtimeService = RealtimeService;
})();
