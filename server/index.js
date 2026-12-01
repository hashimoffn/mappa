import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');
const DATA_PATH = path.join(ROOT_DIR, 'data', 'incidents.geojson');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'DELETE']
  }
});

app.use(cors({ origin: '*' }));
app.use(express.json());

function readGeoJSON() {
  try {
    const raw = fs.readFileSync(DATA_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch (_) {
    return {
      type: 'FeatureCollection',
      metadata: { name: 'Mappa Incidents', updatedAt: new Date().toISOString() },
      features: []
    };
  }
}

function writeGeoJSON(data) {
  data.metadata = {
    ...(data.metadata || {}),
    name: 'Mappa Incidents',
    updatedAt: new Date().toISOString()
  };
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'Mappa' });
});

app.get('/api/incidents.geojson', (req, res) => {
  const geojson = readGeoJSON();
  res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
  res.send(JSON.stringify(geojson, null, 2));
});

app.post('/api/incidents', (req, res) => {
  const {
    lng,
    lat,
    category = 'accident',
    title,
    description = '',
    severity = 'medium',
    reporter = 'Sürücü',
    address = 'Cari Konum'
  } = req.body || {};

  const parsedLng = Number(lng);
  const parsedLat = Number(lat);

  if (
    Number.isNaN(parsedLng) ||
    Number.isNaN(parsedLat) ||
    parsedLng < -180 ||
    parsedLng > 180 ||
    parsedLat < -90 ||
    parsedLat > 90
  ) {
    return res.status(400).json({ error: 'Düzgün koordinatlar göndərilməyib.' });
  }

  const defaultTitles = {
    accident: 'Avtoqəza baş verib',
    traffic: 'Yolda güclü tıxac var',
    roadwork: 'Yol təmiri işləri gedir',
    hazard: 'Yolda təhlükəli maneə var',
    police: 'Yol patrul nəzarəti',
    weather: 'Yolda su yığılması / çətin keçid'
  };

  const id = `inc-${Date.now()}`;
  const cleanSeverity = ['low', 'medium', 'high'].includes(severity) ? severity : 'medium';

  const newFeature = {
    type: 'Feature',
    id,
    geometry: {
      type: 'Point',
      coordinates: [Number(parsedLng.toFixed(6)), Number(parsedLat.toFixed(6))]
    },
    properties: {
      id,
      category,
      title: (title && String(title).trim()) || defaultTitles[category] || 'Yol problemi',
      description: String(description || '').trim(),
      severity: cleanSeverity,
      reporter: (reporter && String(reporter).trim()) || 'Sürücü',
      address:
        (address && String(address).trim()) ||
        `${parsedLat.toFixed(4)}, ${parsedLng.toFixed(4)}`,
      confirmations: 1,
      createdAt: new Date().toISOString()
    }
  };

  const geojson = readGeoJSON();
  geojson.features.unshift(newFeature);
  writeGeoJSON(geojson);

  io.emit('incident:created', newFeature);
  res.status(201).json(newFeature);
});

app.post('/api/incidents/:id/confirm', (req, res) => {
  const { id } = req.params;
  const geojson = readGeoJSON();
  const idx = geojson.features.findIndex((f) => f.id === id || f.properties?.id === id);

  if (idx === -1) {
    return res.status(404).json({ error: 'Hadisə tapılmadı.' });
  }

  geojson.features[idx].properties.confirmations =
    (geojson.features[idx].properties.confirmations || 1) + 1;
  geojson.features[idx].properties.lastConfirmedAt = new Date().toISOString();

  writeGeoJSON(geojson);
  io.emit('incident:updated', geojson.features[idx]);
  res.json(geojson.features[idx]);
});

app.post('/api/incidents/:id/resolve', (req, res) => {
  const { id } = req.params;
  const geojson = readGeoJSON();
  const idx = geojson.features.findIndex((f) => f.id === id || f.properties?.id === id);

  if (idx === -1) {
    return res.status(404).json({ error: 'Hadisə tapılmadı.' });
  }

  const [removed] = geojson.features.splice(idx, 1);
  writeGeoJSON(geojson);
  io.emit('incident:resolved', { id: removed.id });
  res.json({ ok: true, id: removed.id });
});

// Serve Mappa static assets
app.use('/assets', express.static(path.join(ROOT_DIR, 'assets')));
app.use('/css', express.static(path.join(ROOT_DIR, 'css')));
app.use('/js', express.static(path.join(ROOT_DIR, 'js')));
app.use('/data', express.static(path.join(ROOT_DIR, 'data')));
app.get('/', (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Mappa Server http://localhost:${PORT} ünvanında işləyir`);
});
