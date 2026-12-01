(function () {
  window.Mappa = window.Mappa || {};

  // Convert [lng, lat] -> Leaflet [lat, lng]
  function toLatLng(coords) {
    return [coords[1], coords[0]];
  }

  class GoogleContourMap {
    constructor(containerId, callbacks = {}) {
      this.containerId = containerId;
      this.callbacks = callbacks;
      this.map = null;
      this.tileLayer = null;

      this.userLocation = window.Mappa.GeoService.DEFAULT_BAKU.slice();
      this.userAccuracy = 30;
      this.userMarker = null;
      this.accuracyCircle = null;

      this.pickedMarker = null;
      this.pickMode = null;

      this.incidents = [];
      this.selectedId = null;
      this.incidentMarkers = new Map();
    }

    init() {
      this.map = L.map(this.containerId, {
        center: toLatLng(this.userLocation),
        zoom: 15,
        zoomControl: false,
        attributionControl: false
      });

      L.control.zoom({ position: 'bottomright' }).addTo(this.map);

      // Standard Google Maps Road Map (lyrs=m = Road/Contour only, NEVER satellite!)
      // Styled via CSS on .leaflet-tile-pane as a pure Black & White Monochrome Contour Map
      this.tileLayer = L.tileLayer(
        'https://mt{s}.google.com/vt/lyrs=m&hl=az&x={x}&y={y}&z={z}',
        {
          subdomains: ['0', '1', '2', '3'],
          maxZoom: 21,
          minZoom: 4
        }
      ).addTo(this.map);

      this.map.on('click', (e) => {
        if (this.pickMode && this.callbacks.onMapPick) {
          this.callbacks.onMapPick([
            Number(e.latlng.lng.toFixed(6)),
            Number(e.latlng.lat.toFixed(6))
          ]);
        }
      });

      this.syncUserMarker();
      return this.map;
    }

    getCenterCoords() {
      if (!this.map) return this.userLocation.slice();
      const c = this.map.getCenter();
      return [Number(c.lng.toFixed(6)), Number(c.lat.toFixed(6))];
    }

    syncUserMarker() {
      if (!this.map || !Array.isArray(this.userLocation)) return;
      const latlng = toLatLng(this.userLocation);

      const clampedRadius = Math.min(220, Math.max(18, this.userAccuracy || 25));
      if (!this.accuracyCircle) {
        this.accuracyCircle = L.circle(latlng, {
          radius: clampedRadius,
          color: '#10b981',
          weight: 1,
          opacity: 0.45,
          fillColor: '#10b981',
          fillOpacity: 0.1,
          interactive: false
        }).addTo(this.map);
      } else {
        this.accuracyCircle.setLatLng(latlng);
        this.accuracyCircle.setRadius(clampedRadius);
      }

      if (!this.userMarker) {
        const icon = L.divIcon({
          className: 'user-loc-wrapper',
          html: `
            <div class="user-loc-pulse"></div>
            <div class="user-loc-dot" title="Mənim konumum (dəqiqləşdirmək üçün sürüşdürə bilərsiniz)"></div>
          `,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        this.userMarker = L.marker(latlng, {
          icon,
          draggable: true,
          zIndexOffset: 900
        }).addTo(this.map);

        // Allow dragging the user location dot directly to fine-tune exact position!
        this.userMarker.on('dragend', () => {
          const pos = this.userMarker.getLatLng();
          const newCoords = [Number(pos.lng.toFixed(6)), Number(pos.lat.toFixed(6))];
          this.userLocation = newCoords;
          this.userAccuracy = 12;
          this.syncUserMarker();
          if (this.callbacks.onUserDragged) {
            this.callbacks.onUserDragged(newCoords);
          }
        });
      } else {
        this.userMarker.setLatLng(latlng);
      }
    }

    setUserLocation(coords, { accuracy = 25, fly = false, zoom = 16 } = {}) {
      if (!Array.isArray(coords) || coords.length < 2) return;
      this.userLocation = coords.slice();
      this.userAccuracy = accuracy;
      this.syncUserMarker();

      if (fly && this.map) {
        this.map.flyTo(toLatLng(coords), zoom, {
          animate: true,
          duration: 1.1
        });
      }
    }

    setPickMode(mode) {
      this.pickMode = mode;
      const container = this.map && this.map.getContainer();
      if (container) {
        container.style.cursor = mode ? 'crosshair' : '';
      }
    }

    setPickedLocation(coords) {
      if (!this.map) return;
      if (!coords) {
        if (this.pickedMarker) {
          this.map.removeLayer(this.pickedMarker);
          this.pickedMarker = null;
        }
        return;
      }

      const latlng = toLatLng(coords);
      if (!this.pickedMarker) {
        const icon = L.divIcon({
          className: 'picked-target-icon',
          html: `<div class="picked-target-ring"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        });
        this.pickedMarker = L.marker(latlng, { icon, zIndexOffset: 950 }).addTo(this.map);
      } else {
        this.pickedMarker.setLatLng(latlng);
      }
    }

    setIncidents(features = [], selectedId = null) {
      this.incidents = features;
      this.selectedId = selectedId;
      this.syncIncidents();
    }

    syncIncidents() {
      if (!this.map) return;

      const activeIds = new Set(this.incidents.map((f) => f.id));
      for (const [id, marker] of this.incidentMarkers.entries()) {
        if (!activeIds.has(id)) {
          this.map.removeLayer(marker);
          this.incidentMarkers.delete(id);
        }
      }

      this.incidents.forEach((feature) => {
        const coords = feature && feature.geometry && feature.geometry.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return;

        const cat =
          window.Mappa.CATEGORIES[feature.properties && feature.properties.category] ||
          window.Mappa.CATEGORIES.accident;
        const sev =
          window.Mappa.SEVERITIES[feature.properties && feature.properties.severity] ||
          window.Mappa.SEVERITIES.medium;
        const isSelected = this.selectedId === feature.id;
        const isCritical = sev.id === 'high';
        const size = isSelected ? sev.dotSize + 5 : sev.dotSize;

        const html = `
          <div
            class="problem-dot-wrap ${isSelected ? 'is-selected' : ''} ${
          isCritical ? 'is-critical' : ''
        }"
            style="--dot-color:${cat.color};--dot-glow:${cat.glow};--dot-size:${size}px"
          >
            <span class="problem-dot-halo"></span>
            <span class="problem-dot-core"></span>
          </div>
        `;

        const icon = L.divIcon({
          className: 'problem-dot-icon',
          html,
          iconSize: [34, 34],
          iconAnchor: [17, 17]
        });

        const latlng = toLatLng(coords);
        let marker = this.incidentMarkers.get(feature.id);

        if (!marker) {
          marker = L.marker(latlng, {
            icon,
            zIndexOffset: isSelected ? 800 : 500
          }).addTo(this.map);

          marker.bindTooltip(
            `<strong>${cat.label}:</strong> ${(feature.properties && feature.properties.title) || ''}`,
            {
              direction: 'top',
              offset: [0, -10],
              className: 'mappa-dot-tooltip'
            }
          );

          marker.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            const current = this.incidents.find((item) => item.id === feature.id) || feature;
            if (this.callbacks.onSelectIncident) {
              this.callbacks.onSelectIncident(current);
            }
          });

          this.incidentMarkers.set(feature.id, marker);
        } else {
          marker.setLatLng(latlng);
          marker.setIcon(icon);
          marker.setZIndexOffset(isSelected ? 800 : 500);
          marker.setTooltipContent(
            `<strong>${cat.label}:</strong> ${(feature.properties && feature.properties.title) || ''}`
          );
        }
      });
    }

    flyToIncident(feature) {
      if (!this.map || !feature || !feature.geometry || !feature.geometry.coordinates) return;
      const targetZoom = Math.max(this.map.getZoom(), 16);
      this.map.flyTo(toLatLng(feature.geometry.coordinates), targetZoom, {
        animate: true,
        duration: 0.85
      });
    }
  }

  window.Mappa.GoogleContourMap = GoogleContourMap;
})();
