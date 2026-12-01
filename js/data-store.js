(function () {
  window.Mappa = window.Mappa || {};

  const CATEGORIES = {
    accident: {
      id: 'accident',
      label: 'Avtoqəza',
      color: '#ef4444',
      glow: 'rgba(239, 68, 68, 0.45)',
      defaultTitle: 'Avtoqəza baş verib'
    },
    traffic: {
      id: 'traffic',
      label: 'Sıxlıq / Tıxac',
      color: '#f97316',
      glow: 'rgba(249, 115, 22, 0.45)',
      defaultTitle: 'Yolda güclü tıxac var'
    },
    roadwork: {
      id: 'roadwork',
      label: 'Təmir / Bağlı yol',
      color: '#eab308',
      glow: 'rgba(234, 179, 8, 0.45)',
      defaultTitle: 'Yol təmiri işləri gedir'
    },
    hazard: {
      id: 'hazard',
      label: 'Təhlükə / Çuxur',
      color: '#a855f7',
      glow: 'rgba(168, 85, 247, 0.45)',
      defaultTitle: 'Yolda təhlükəli maneə var'
    },
    police: {
      id: 'police',
      label: 'Yol Patrul',
      color: '#3b82f6',
      glow: 'rgba(59, 130, 246, 0.45)',
      defaultTitle: 'Yol patrul nəzarəti'
    },
    weather: {
      id: 'weather',
      label: 'Su basması / Hava',
      color: '#06b6d4',
      glow: 'rgba(6, 182, 212, 0.45)',
      defaultTitle: 'Yolda su yığılması / çətin keçid'
    }
  };

  const SEVERITIES = {
    low: {
      id: 'low',
      label: 'Yüngül',
      dotSize: 13,
      badgeBg: 'rgba(34, 197, 94, 0.16)',
      badgeColor: '#4ade80'
    },
    medium: {
      id: 'medium',
      label: 'Orta',
      dotSize: 15,
      badgeBg: 'rgba(250, 204, 21, 0.16)',
      badgeColor: '#facc15'
    },
    high: {
      id: 'high',
      label: 'Kritik',
      dotSize: 18,
      badgeBg: 'rgba(239, 68, 68, 0.2)',
      badgeColor: '#f87171'
    }
  };

  const INITIAL_FEATURES = [
    {
      type: 'Feature',
      id: 'inc-1001',
      geometry: { type: 'Point', coordinates: [49.8532, 40.3798] },
      properties: {
        id: 'inc-1001',
        category: 'accident',
        title: 'Avtoqəza — sağ zolaq bağlıdır',
        description: '28 May stansiyası yaxınlığında iki avtomobil toqquşub, hərəkət zəifləyib.',
        severity: 'high',
        reporter: 'Orxan M.',
        address: 'Rəşid Behbudov küçəsi, Bakı',
        confirmations: 14,
        createdAt: new Date(Date.now() - 12 * 60 * 1000).toISOString()
      }
    },
    {
      type: 'Feature',
      id: 'inc-1002',
      geometry: { type: 'Point', coordinates: [49.8675, 40.3955] },
      properties: {
        id: 'inc-1002',
        category: 'traffic',
        title: 'Güclü tıxac — mərkəz istiqamətində',
        description: 'Heydər Əliyev prospektində sıxlıq müşahidə olunur.',
        severity: 'medium',
        reporter: 'Aysel K.',
        address: 'Heydər Əliyev prospekti, Bakı',
        confirmations: 23,
        createdAt: new Date(Date.now() - 8 * 60 * 1000).toISOString()
      }
    },
    {
      type: 'Feature',
      id: 'inc-1003',
      geometry: { type: 'Point', coordinates: [49.8395, 40.3692] },
      properties: {
        id: 'inc-1003',
        category: 'roadwork',
        title: 'Asfalt örtüyünün təmiri',
        description: 'Yolun orta zolağında təmir işləri aparılır.',
        severity: 'medium',
        reporter: 'Kamran T.',
        address: 'Neftçilər prospekti, Bakı',
        confirmations: 9,
        createdAt: new Date(Date.now() - 34 * 60 * 1000).toISOString()
      }
    },
    {
      type: 'Feature',
      id: 'inc-1004',
      geometry: { type: 'Point', coordinates: [49.8268, 40.3884] },
      properties: {
        id: 'inc-1004',
        category: 'hazard',
        title: 'Yolda dərin çuxur və təhlükə',
        description: 'Sol zolaqda dərin çuxur var, ehtiyatlı olun.',
        severity: 'high',
        reporter: 'Fərid H.',
        address: 'Tbilisi prospekti, Bakı',
        confirmations: 18,
        createdAt: new Date(Date.now() - 21 * 60 * 1000).toISOString()
      }
    },
    {
      type: 'Feature',
      id: 'inc-1005',
      geometry: { type: 'Point', coordinates: [49.8462, 40.3738] },
      properties: {
        id: 'inc-1005',
        category: 'police',
        title: 'Yol patrul tənzimləməsi',
        description: 'Kəsişmədə yol patrul əməkdaşları hərəkəti tənzimləyir.',
        severity: 'low',
        reporter: 'Elvin Q.',
        address: 'Bülbül prospekti, Bakı',
        confirmations: 11,
        createdAt: new Date(Date.now() - 16 * 60 * 1000).toISOString()
      }
    },
    {
      type: 'Feature',
      id: 'inc-1006',
      geometry: { type: 'Point', coordinates: [49.8732, 40.3788] },
      properties: {
        id: 'inc-1006',
        category: 'weather',
        title: 'Körpü altında su yığılması',
        description: 'Sağ zolaqda yağış suları yığılıb, sürəti azaldın.',
        severity: 'medium',
        reporter: 'Rəşad Ə.',
        address: 'Yusif Səfərov küçəsi, Bakı',
        confirmations: 6,
        createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString()
      }
    }
  ];

  // Coordinates are stored as [lng, lat]
  function calculateDistanceKm(coord1, coord2) {
    if (!Array.isArray(coord1) || !Array.isArray(coord2)) return null;
    const [lon1, lat1] = coord1;
    const [lon2, lat2] = coord2;
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  function formatDistance(km) {
    if (km === null || km === undefined || Number.isNaN(km)) return '';
    if (km < 1) return `${Math.max(5, Math.round(km * 1000))} m`;
    return `${km.toFixed(1)} km`;
  }

  function formatTimeAgo(isoDate) {
    if (!isoDate) return 'İndicə';
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
    if (diffSec < 45) return 'İndicə';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} dəq əvvəl`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} saat əvvəl`;
    return `${Math.floor(diffHr / 24)} gün əvvəl`;
  }

  Object.assign(window.Mappa, {
    CATEGORIES,
    SEVERITIES,
    INITIAL_FEATURES,
    calculateDistanceKm,
    formatDistance,
    formatTimeAgo
  });
})();
