(function () {
  const {
    CATEGORIES,
    SEVERITIES,
    GeoService,
    calculateDistanceKm,
    formatDistance,
    formatTimeAgo,
    GoogleContourMap,
    RealtimeService
  } = window.Mappa;

  const state = {
    incidents: [],
    userLocation: GeoService.DEFAULT_BAKU.slice(),
    userAddress: '',
    selectedCategory: 'all',
    selectedIncidentId: null,
    contourTheme: 'dark', // 'dark' (Qara fon, ağ kontur) | 'light' (Ağ fon, qara kontur)
    isSidebarOpen: true,
    pickMode: null, // null | 'pinpoint-user' | 'incident-spot'
    needsInitialConfirm: false,
    pickedLocation: null,
    pickedAddress: '',
    reportForm: {
      category: 'accident',
      severity: 'high',
      locationSource: 'gps'
    }
  };

  let mapInstance = null;
  let realtime = null;
  let toastTimer = null;
  let searchDebounce = null;

  const el = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, type = 'info') {
    const box = el('live-toast');
    if (!box) return;
    box.textContent = message;
    box.className = `live-toast toast-${type}`;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      box.hidden = true;
    }, 4200);
  }

  function getFilteredSortedIncidents() {
    return state.incidents
      .filter(
        (f) =>
          state.selectedCategory === 'all' ||
          (f.properties && f.properties.category === state.selectedCategory)
      )
      .map((f) => ({
        ...f,
        _distanceKm: calculateDistanceKm(
          state.userLocation,
          f.geometry && f.geometry.coordinates
        )
      }))
      .sort((a, b) => (a._distanceKm ?? 9999) - (b._distanceKm ?? 9999));
  }

  function renderFilterChips() {
    const container = el('filter-chips-row');
    if (!container) return;

    let html = `
      <button type="button" class="filter-chip ${
        state.selectedCategory === 'all' ? 'active' : ''
      }" data-cat="all">
        Hamısı (${state.incidents.length})
      </button>
    `;

    Object.values(CATEGORIES).forEach((cat) => {
      html += `
        <button type="button" class="filter-chip ${
          state.selectedCategory === cat.id ? 'active' : ''
        }" data-cat="${cat.id}">
          <span class="chip-color-dot" style="background:${cat.color}"></span>
          <span>${escapeHtml(cat.label)}</span>
        </button>
      `;
    });

    container.innerHTML = html;
    container.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCategory = btn.getAttribute('data-cat') || 'all';
        renderAll();
      });
    });
  }

  function renderSidebarList(filtered) {
    const countEl = el('sidebar-count-text');
    if (countEl) {
      countEl.textContent = `Yaxınlıq üzrə (${filtered.length})`;
    }

    const listEl = el('incident-list');
    if (!listEl) return;

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-feed">
          <p>Bu kateqoriyada qeydə alınmış problem yoxdur.</p>
          <span>Yol açıqdır.</span>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered
      .map((item) => {
        const cat = CATEGORIES[item.properties && item.properties.category] || CATEGORIES.accident;
        const sev = SEVERITIES[item.properties && item.properties.severity] || SEVERITIES.medium;
        const isSelected = state.selectedIncidentId === item.id;
        return `
          <div class="incident-card ${isSelected ? 'selected' : ''}" data-id="${escapeHtml(
          item.id
        )}">
            <div class="incident-dot-preview">
              <span class="list-dot-core" style="background:${cat.color};box-shadow:0 0 10px ${
          cat.glow
        }"></span>
            </div>
            <div class="incident-card-body">
              <div class="incident-card-top">
                <span class="incident-card-title">${escapeHtml(
                  item.properties && item.properties.title
                )}</span>
                <span class="sev-mini-badge" style="background:${sev.badgeBg};color:${
          sev.badgeColor
        }">${escapeHtml(sev.label)}</span>
              </div>
              <p class="incident-card-addr">${escapeHtml(
                item.properties && item.properties.address
              )}</p>
              <div class="incident-card-meta">
                <span class="dist-tag">${formatDistance(item._distanceKm)}</span>
                <span>• ${formatTimeAgo(item.properties && item.properties.createdAt)}</span>
                <span>• 👍 ${(item.properties && item.properties.confirmations) || 1}</span>
              </div>
            </div>
            <span class="card-arrow">›</span>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.incident-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-id');
        const target = state.incidents.find((f) => f.id === id);
        if (target) selectIncident(target, true);
      });
    });
  }

  function renderDetailSheet() {
    const sheet = el('incident-detail-sheet');
    if (!sheet) return;

    const current = state.incidents.find((f) => f.id === state.selectedIncidentId);
    if (!current) {
      sheet.hidden = true;
      return;
    }

    const cat = CATEGORIES[current.properties && current.properties.category] || CATEGORIES.accident;
    const sev = SEVERITIES[current.properties && current.properties.severity] || SEVERITIES.medium;
    const dist = formatDistance(
      calculateDistanceKm(state.userLocation, current.geometry && current.geometry.coordinates)
    );

    sheet.hidden = false;
    sheet.innerHTML = `
      <div class="detail-header">
        <div class="detail-cat-badge" style="background:${cat.color}">
          <span class="badge-white-dot"></span>
          <span>${escapeHtml(cat.label)}</span>
        </div>
        <span class="sev-mini-badge" style="background:${sev.badgeBg};color:${sev.badgeColor}">
          ${escapeHtml(sev.label)}
        </span>
        <button type="button" class="icon-btn ml-auto" id="detail-close-btn" title="Bağla">✕</button>
      </div>
      <h3 class="detail-title">${escapeHtml(current.properties && current.properties.title)}</h3>
      <p class="detail-addr">${escapeHtml(current.properties && current.properties.address)}</p>
      ${
        current.properties && current.properties.description
          ? `<p class="detail-desc">${escapeHtml(current.properties.description)}</p>`
          : ''
      }
      <div class="detail-meta-grid">
        <div>
          <span class="meta-label">Məsafə</span>
          <strong>${dist}</strong>
        </div>
        <div>
          <span class="meta-label">Paylaşdı</span>
          <strong>${escapeHtml(
            (current.properties && current.properties.reporter) || 'Sürücü'
          )}</strong>
        </div>
        <div>
          <span class="meta-label">Vaxt</span>
          <strong>${formatTimeAgo(current.properties && current.properties.createdAt)}</strong>
        </div>
      </div>
      <div class="detail-actions">
        <button type="button" class="confirm-btn" id="detail-confirm-btn">
          👍 Təsdiqlə (${(current.properties && current.properties.confirmations) || 1})
        </button>
        <button type="button" class="resolve-btn" id="detail-resolve-btn">
          ✓ Həll olundu
        </button>
      </div>
    `;

    el('detail-close-btn').addEventListener('click', () => {
      state.selectedIncidentId = null;
      renderAll();
    });

    el('detail-confirm-btn').addEventListener('click', async () => {
      await realtime.confirmIncident(current.id);
    });

    el('detail-resolve-btn').addEventListener('click', async () => {
      await realtime.resolveIncident(current.id);
    });
  }

  function renderLocationCalibrator() {
    const crosshair = el('center-calibrator');
    const banner = el('pick-mode-banner');
    const text = el('pick-mode-text');
    const pinBtn = el('pinpoint-loc-btn');

    const showCrosshair = state.needsInitialConfirm || state.pickMode === 'pinpoint-user';
    if (crosshair) {
      crosshair.hidden = !showCrosshair;
    }
    if (pinBtn) {
      pinBtn.classList.toggle('active', showCrosshair);
    }

    if (!banner || !text) return;
    if (state.pickMode === 'incident-spot') {
      banner.hidden = false;
      text.textContent = 'Hadisənin baş verdiyi nöqtəyə xəritədə klikləyin';
    } else if (showCrosshair) {
      banner.hidden = false;
      text.textContent =
        'Xəritəni olduğunuz küçəyə sürüşdürüb "Buradayam ✓" düyməsinə basın (və ya xəritədə klikləyin)';
    } else {
      banner.hidden = true;
    }
  }

  function renderAll() {
    renderFilterChips();
    const filtered = getFilteredSortedIncidents();
    renderSidebarList(filtered);
    renderDetailSheet();
    renderLocationCalibrator();

    if (mapInstance) {
      mapInstance.setIncidents(filtered, state.selectedIncidentId);
    }
  }

  function selectIncident(feature, fly = true) {
    state.selectedIncidentId = feature ? feature.id : null;
    renderAll();
    if (fly && feature && mapInstance) {
      mapInstance.flyToIncident(feature);
    }
  }

  async function confirmUserExactLocation(coords, knownAddress = '', fly = true) {
    state.userLocation = coords.slice();
    state.needsInitialConfirm = false;
    state.pickMode = null;
    if (mapInstance) {
      mapInstance.setPickMode(null);
      mapInstance.setUserLocation(coords, {
        accuracy: 15,
        fly,
        zoom: 16
      });
    }
    renderAll();

    const addr = knownAddress || (await GeoService.reverseGeocode(coords));
    state.userAddress = addr;
    GeoService.saveConfirmedLocation(coords, addr);
    showToast(`Konumunuz təsdiqləndi: ${addr}`, 'success');
  }

  function initPlaceSearch() {
    const input = el('place-search-input');
    const clearBtn = el('place-search-clear');
    const resultsBox = el('place-search-results');
    if (!input || !resultsBox) return;

    input.addEventListener('input', () => {
      const val = input.value.trim();
      clearBtn.hidden = val.length === 0;
      clearTimeout(searchDebounce);

      if (val.length < 2) {
        resultsBox.hidden = true;
        return;
      }

      searchDebounce = setTimeout(async () => {
        resultsBox.hidden = false;
        resultsBox.innerHTML = `<div class="search-loading">Axtarılır...</div>`;
        const places = await GeoService.searchPlaces(val);

        if (places.length === 0) {
          resultsBox.innerHTML = `<div class="search-loading">Nəticə tapılmadı</div>`;
          return;
        }

        resultsBox.innerHTML = places
          .map(
            (p, idx) => `
            <button type="button" class="search-result-item" data-idx="${idx}">
              <span class="search-pin-dot"></span>
              <div class="search-result-text">
                <strong>${escapeHtml(p.shortName)}</strong>
                <span>${escapeHtml(p.subTitle)}</span>
              </div>
            </button>
          `
          )
          .join('');

        resultsBox.querySelectorAll('.search-result-item').forEach((btn) => {
          btn.addEventListener('click', () => {
            const picked = places[Number(btn.getAttribute('data-idx'))];
            if (picked) {
              resultsBox.hidden = true;
              input.value = picked.shortName;
              confirmUserExactLocation(picked.coords, picked.fullAddress, true);
            }
          });
        });
      }, 300);
    });

    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.hidden = true;
      resultsBox.hidden = true;
    });

    document.addEventListener('click', (ev) => {
      if (!ev.target.closest('.search-box-wrapper')) {
        resultsBox.hidden = true;
      }
    });
  }

  function renderReportModalControls() {
    const catGrid = el('report-category-grid');
    if (catGrid) {
      catGrid.innerHTML = Object.values(CATEGORIES)
        .map(
          (cat) => `
          <button type="button" class="cat-card ${
            state.reportForm.category === cat.id ? 'active' : ''
          }" style="--cat-accent:${cat.color}" data-cat="${cat.id}">
            <span class="cat-dot-swatch" style="background:${cat.color};box-shadow:0 0 12px ${
            cat.glow
          }"></span>
            <span class="cat-card-title">${escapeHtml(cat.label)}</span>
          </button>
        `
        )
        .join('');

      catGrid.querySelectorAll('.cat-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.reportForm.category = btn.getAttribute('data-cat');
          const titleInput = el('report-title-input');
          if (titleInput) {
            titleInput.placeholder = CATEGORIES[state.reportForm.category].defaultTitle;
          }
          renderReportModalControls();
        });
      });
    }

    const sevRow = el('report-severity-row');
    if (sevRow) {
      sevRow.innerHTML = Object.values(SEVERITIES)
        .map(
          (sev) => `
          <button type="button" class="sev-pill ${
            state.reportForm.severity === sev.id ? 'active' : ''
          }" data-sev="${sev.id}">${escapeHtml(sev.label)}</button>
        `
        )
        .join('');

      sevRow.querySelectorAll('.sev-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.reportForm.severity = btn.getAttribute('data-sev');
          renderReportModalControls();
        });
      });
    }

    const gpsBtn = el('loc-source-gps');
    const pickBtn = el('loc-source-picked');
    if (gpsBtn && pickBtn) {
      gpsBtn.classList.toggle('active', state.reportForm.locationSource === 'gps');
      pickBtn.classList.toggle('active', state.reportForm.locationSource === 'picked');
      pickBtn.querySelector('span:last-child').textContent = state.pickedLocation
        ? 'Xəritədən seçildi ✓'
        : 'Xəritədə nöqtə seç';
    }

    const activeCoords =
      state.reportForm.locationSource === 'picked' && state.pickedLocation
        ? state.pickedLocation
        : state.userLocation;
    const activeAddr =
      state.reportForm.locationSource === 'picked' && state.pickedAddress
        ? state.pickedAddress
        : state.userAddress;

    const coordsEl = el('report-coords-readout');
    if (coordsEl && activeCoords) {
      coordsEl.innerHTML = `Ünvan: <strong>${escapeHtml(
        activeAddr || `${activeCoords[1].toFixed(4)}, ${activeCoords[0].toFixed(4)}`
      )}</strong>`;
    }
  }

  function openReportModal() {
    const savedName = localStorage.getItem('mappa_reporter_name') || '';
    const reporterInput = el('report-reporter-input');
    if (reporterInput && !reporterInput.value) {
      reporterInput.value = savedName;
    }
    const titleInput = el('report-title-input');
    if (titleInput) {
      titleInput.placeholder = CATEGORIES[state.reportForm.category].defaultTitle;
    }
    renderReportModalControls();
    el('report-modal').hidden = false;
  }

  function closeReportModal() {
    el('report-modal').hidden = true;
  }

  async function bootstrap() {
    initPlaceSearch();

    // 1. Initialize Black & White Contour Google Map
    mapInstance = new GoogleContourMap('map-canvas', {
      onSelectIncident: (feature) => selectIncident(feature, true),
      onUserDragged: async (newCoords) => {
        await confirmUserExactLocation(newCoords, '', false);
      },
      onMapPick: async (coords) => {
        if (state.pickMode === 'pinpoint-user' || state.needsInitialConfirm) {
          await confirmUserExactLocation(coords, '', true);
        } else if (state.pickMode === 'incident-spot') {
          state.pickedLocation = coords;
          state.pickedAddress = await GeoService.reverseGeocode(coords);
          state.reportForm.locationSource = 'picked';
          state.pickMode = null;
          mapInstance.setPickMode(null);
          mapInstance.setPickedLocation(coords);
          renderAll();
          openReportModal();
        }
      }
    });

    mapInstance.init();

    // 2. Initialize Real-time Incidents
    realtime = new RealtimeService({
      onCreated: (newFeature) => {
        if (state.incidents.some((f) => f.id === newFeature.id)) return;
        state.incidents.unshift(newFeature);
        showToast(
          `Yeni yol problemi: ${newFeature.properties && newFeature.properties.title}`,
          'alert'
        );
        renderAll();
      },
      onUpdated: (updatedFeature) => {
        state.incidents = state.incidents.map((f) =>
          f.id === updatedFeature.id ? updatedFeature : f
        );
        renderAll();
      },
      onResolved: ({ id }) => {
        state.incidents = state.incidents.filter((f) => f.id !== id);
        if (state.selectedIncidentId === id) {
          state.selectedIncidentId = null;
        }
        showToast('Problem həll olundu və xəritədən silindi.', 'success');
        renderAll();
      }
    });

    state.incidents = await realtime.init();
    renderAll();

    // 3. Detect User Location
    const initialLoc = await GeoService.detectLocation({ forceFresh: false });
    state.userLocation = initialLoc.coords;
    state.userAddress = initialLoc.address || '';
    state.needsInitialConfirm = Boolean(initialLoc.needsConfirmation);

    if (state.needsInitialConfirm) {
      mapInstance.setPickMode('pinpoint-user');
    }

    mapInstance.setUserLocation(initialLoc.coords, {
      accuracy: initialLoc.accuracy || 30,
      fly: true,
      zoom: state.needsInitialConfirm ? 13 : 16
    });
    renderAll();

    // Continuously refine if hardware/Wi-Fi GPS provides an accurate fix
    GeoService.startContinuousWatch(async ({ coords, accuracy }) => {
      if (GeoService.getSavedLocation()) return;
      state.userLocation = coords;
      state.needsInitialConfirm = false;
      mapInstance.setPickMode(null);
      mapInstance.setUserLocation(coords, {
        accuracy,
        fly: true,
        zoom: 16
      });
      state.userAddress = await GeoService.reverseGeocode(coords);
      renderAll();
    });

    // 4. Bind UI Buttons
    el('toggle-sidebar-btn').addEventListener('click', () => {
      state.isSidebarOpen = !state.isSidebarOpen;
      el('incidents-sidebar').classList.toggle('closed', !state.isSidebarOpen);
    });

    el('close-sidebar-btn').addEventListener('click', () => {
      state.isSidebarOpen = false;
      el('incidents-sidebar').classList.add('closed');
    });

    el('toggle-contour-btn').addEventListener('click', () => {
      state.contourTheme = state.contourTheme === 'dark' ? 'light' : 'dark';
      document.body.classList.toggle('contour-light', state.contourTheme === 'light');
      el('toggle-contour-label').textContent =
        state.contourTheme === 'dark' ? 'Ağ Kontur' : 'Qara Kontur';
    });

    el('confirm-center-loc-btn').addEventListener('click', async () => {
      const centerCoords = mapInstance.getCenterCoords();
      await confirmUserExactLocation(centerCoords, '', false);
    });

    el('cancel-pick-btn').addEventListener('click', () => {
      state.pickMode = null;
      state.needsInitialConfirm = false;
      mapInstance.setPickMode(null);
      renderLocationCalibrator();
    });

    el('recenter-gps-btn').addEventListener('click', async () => {
      const saved = GeoService.getSavedLocation();
      if (saved) {
        mapInstance.setUserLocation(saved.coords, { accuracy: 15, fly: true, zoom: 16 });
        return;
      }
      showToast('GPS konumunuz yoxlanılır...', 'info');
      const fresh = await GeoService.detectLocation({ forceFresh: true });
      state.userLocation = fresh.coords;
      state.userAddress = fresh.address || '';
      state.needsInitialConfirm = Boolean(fresh.needsConfirmation);
      if (state.needsInitialConfirm) {
        mapInstance.setPickMode('pinpoint-user');
      }
      mapInstance.setUserLocation(fresh.coords, {
        accuracy: fresh.accuracy || 30,
        fly: true,
        zoom: state.needsInitialConfirm ? 14 : 16
      });
      renderAll();
    });

    el('pinpoint-loc-btn').addEventListener('click', () => {
      const next = state.pickMode === 'pinpoint-user' ? null : 'pinpoint-user';
      state.pickMode = next;
      state.needsInitialConfirm = false;
      mapInstance.setPickMode(next);
      renderLocationCalibrator();
    });

    el('open-report-fab').addEventListener('click', () => {
      state.pickedLocation = null;
      state.pickedAddress = '';
      state.reportForm.locationSource = 'gps';
      mapInstance.setPickedLocation(null);
      state.pickMode = null;
      state.needsInitialConfirm = false;
      mapInstance.setPickMode(null);
      renderLocationCalibrator();
      openReportModal();
    });

    el('close-report-btn').addEventListener('click', closeReportModal);
    el('cancel-report-btn').addEventListener('click', closeReportModal);
    el('report-modal').addEventListener('click', (e) => {
      if (e.target.id === 'report-modal') closeReportModal();
    });

    el('loc-source-gps').addEventListener('click', () => {
      state.reportForm.locationSource = 'gps';
      renderReportModalControls();
    });

    el('loc-source-picked').addEventListener('click', () => {
      closeReportModal();
      state.pickMode = 'incident-spot';
      mapInstance.setPickMode('incident-spot');
      renderLocationCalibrator();
    });

    el('report-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = el('submit-report-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Paylaşılır...';

      const coords =
        state.reportForm.locationSource === 'picked' && state.pickedLocation
          ? state.pickedLocation
          : state.userLocation;

      const titleVal = el('report-title-input').value.trim();
      const reporterVal = el('report-reporter-input').value.trim();
      const descVal = el('report-desc-input').value.trim();

      if (reporterVal) {
        localStorage.setItem('mappa_reporter_name', reporterVal);
      }

      const resolvedAddress =
        state.reportForm.locationSource === 'picked' && state.pickedAddress
          ? state.pickedAddress
          : state.userAddress || (await GeoService.reverseGeocode(coords));

      const catInfo = CATEGORIES[state.reportForm.category] || CATEGORIES.accident;
      const created = await realtime.createIncident({
        lng: coords[0],
        lat: coords[1],
        category: state.reportForm.category,
        severity: state.reportForm.severity,
        title: titleVal || catInfo.defaultTitle,
        description: descVal,
        reporter: reporterVal || 'Sürücü',
        address: resolvedAddress
      });

      el('report-title-input').value = '';
      el('report-desc-input').value = '';
      state.pickedLocation = null;
      state.pickedAddress = '';
      mapInstance.setPickedLocation(null);

      submitBtn.disabled = false;
      submitBtn.textContent = 'Paylaş';
      closeReportModal();

      if (created) {
        if (!state.incidents.some((f) => f.id === created.id)) {
          state.incidents.unshift(created);
        }
        selectIncident(created, true);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
