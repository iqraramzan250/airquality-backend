const express = require('express');
const router = express.Router();

const OPENWEATHER_GEO = 'https://api.openweathermap.org/geo/1.0/direct';
const OPENWEATHER_AIR = 'https://api.openweathermap.org/data/2.5/air_pollution';

function getApiKey() {
  return process.env.OPENWEATHER_API_KEY;
}

function jsonError(res, status, message) {
  return res.status(status).json({ message });
}

/** OpenWeatherMap AQI is 1–5; maps to 0–500 (fallback when no PM2.5). */
function aqiTo500(aqi) {
  if (aqi == null || aqi < 1 || aqi > 5) return 0;
  return Math.round(((aqi - 1) / 4) * 500);
}

/**
 * US EPA AQI (0–500) from PM2.5 µg/m³.
 * Uses standard breakpoints so values match common references (e.g. Google, IQAir).
 */
function aqiFromPm25(pm25) {
  if (pm25 == null || Number.isNaN(pm25) || pm25 < 0) return null;
  const c = Number(pm25);
  const breakpoints = [
    [0, 12, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 500.4, 301, 500],
  ];
  for (const [cLo, cHi, iLo, iHi] of breakpoints) {
    if (c >= cLo && c <= cHi) {
      return Math.round(((iHi - iLo) / (cHi - cLo)) * (c - cLo) + iLo);
    }
  }
  return c > 500.4 ? 500 : 0;
}

/** AQI 0–500 for a list item: from PM2.5 when available, else from OpenWeatherMap 1–5. */
function itemAqi(item) {
  const pm = item.components?.pm2_5;
  const fromPm = aqiFromPm25(pm);
  if (fromPm != null) return fromPm;
  return aqiTo500(item.main?.aqi);
}

/** Geocode city name to { lat, lon, name }. Returns null if not found. */
async function geocode(cityName, apiKey) {
  const q = encodeURIComponent(cityName.trim());
  const url = `${OPENWEATHER_GEO}?q=${q}&limit=1&appid=${apiKey}`;
  const res = await fetch(url);
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;
  const first = data[0];
  return {
    lat: first.lat,
    lon: first.lon,
    name: first.name || cityName,
  };
}

/** Transform one OpenWeatherMap list item to required API shape. */
function toCurrentShape(item, cityName, fetchedAt) {
  const comp = item.components || {};
  let dt = new Date().toISOString();
  if (item.dt != null) dt = new Date(item.dt * 1000).toISOString();
  const out = {
    city: cityName,
    aqi: Math.min(500, Math.max(0, itemAqi(item))),
    timestamp: dt,
    pm25: round(comp.pm2_5, 1),
    pm10: round(comp.pm10, 1),
    co: round(comp.co, 1),
    no2: round(comp.no2, 1),
    o3: round(comp.o3, 1),
    so2: round(comp.so2, 1),
  };
  if (fetchedAt) out.fetched_at = fetchedAt;
  return out;
}

function round(val, decimals) {
  if (val == null || Number.isNaN(Number(val))) return 0;
  const n = Number(val);
  return decimals === 0 ? Math.round(n) : Number(n.toFixed(decimals));
}

async function fetchAirPollution(lat, lon, apiKey) {
  const url = new URL(OPENWEATHER_AIR);
  url.searchParams.set('lat', lat);
  url.searchParams.set('lon', lon);
  url.searchParams.set('appid', apiKey);
  const res = await fetch(url.toString());
  const data = await res.json();
  if (!res.ok) return { ok: false, data };
  return { ok: true, data };
}

async function fetchAirPollutionForecast(lat, lon, apiKey) {
  const url = new URL(`${OPENWEATHER_AIR}/forecast`);
  url.searchParams.set('lat', lat);
  url.searchParams.set('lon', lon);
  url.searchParams.set('appid', apiKey);
  const res = await fetch(url.toString());
  const data = await res.json();
  if (!res.ok) return { ok: false, data };
  return { ok: true, data };
}

async function fetchAirPollutionHistory(lat, lon, start, end, apiKey) {
  const url = new URL(`${OPENWEATHER_AIR}/history`);
  url.searchParams.set('lat', lat);
  url.searchParams.set('lon', lon);
  url.searchParams.set('start', start);
  url.searchParams.set('end', end);
  url.searchParams.set('appid', apiKey);
  const res = await fetch(url.toString());
  const data = await res.json();
  if (!res.ok) return { ok: false, data };
  return { ok: true, data };
}

function getCityParam(req, res) {
  const raw = req.params.city;
  if (raw == null || String(raw).trim() === '') {
    jsonError(res, 400, 'City is required');
    return null;
  }
  try {
    return decodeURIComponent(String(raw).trim());
  } catch {
    jsonError(res, 400, 'Invalid city parameter');
    return null;
  }
}

// ---- Routes (order matters: compare before :city) ----

/**
 * GET /api/air-quality/compare?city1=...&city2=...
 */
router.get('/compare', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) return jsonError(res, 500, 'OPENWEATHER_API_KEY is not set');

  const city1 = (req.query.city1 || '').trim();
  const city2 = (req.query.city2 || '').trim();
  if (!city1 || !city2) return jsonError(res, 400, 'Query parameters city1 and city2 are required');

  try {
    const loc1 = await geocode(city1, apiKey);
    const loc2 = await geocode(city2, apiKey);
    if (!loc1) return jsonError(res, 404, `City not found: ${city1}`);
    if (!loc2) return jsonError(res, 404, `City not found: ${city2}`);

    const [poll1, poll2] = await Promise.all([
      fetchAirPollution(loc1.lat, loc1.lon, apiKey),
      fetchAirPollution(loc2.lat, loc2.lon, apiKey),
    ]);
    if (!poll1.ok) return jsonError(res, 502, poll1.data?.message || 'Failed to fetch air quality for city1');
    if (!poll2.ok) return jsonError(res, 502, poll2.data?.message || 'Failed to fetch air quality for city2');

    const list1 = poll1.data?.list || [];
    const list2 = poll2.data?.list || [];
    const item1 = list1[0];
    const item2 = list2[0];
    if (!item1) return jsonError(res, 404, 'No air quality data for city1');
    if (!item2) return jsonError(res, 404, 'No air quality data for city2');

    const now = new Date().toISOString();
    res.json({
      city1: toCurrentShape(item1, loc1.name, now),
      city2: toCurrentShape(item2, loc2.name, now),
    });
  } catch (err) {
    console.error('Compare error:', err);
    jsonError(res, 500, 'Internal server error');
  }
});

/**
 * GET /api/air-quality/:city/trend/24h
 */
router.get('/:city/trend/24h', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) return jsonError(res, 500, 'OPENWEATHER_API_KEY is not set');

  const city = getCityParam(req, res);
  if (city == null) return;

  try {
    const loc = await geocode(city, apiKey);
    if (!loc) return jsonError(res, 404, `City not found: ${city}`);

    const result = await fetchAirPollutionForecast(loc.lat, loc.lon, apiKey);
    if (!result.ok) return jsonError(res, 502, result.data?.message || 'Failed to fetch forecast');

    const list = result.data?.list || [];
    const take = 24;
    const timestamps = [];
    const values = [];
    for (let i = 0; i < Math.min(take, list.length); i++) {
      const item = list[i];
      timestamps.push(new Date((item.dt || 0) * 1000).toISOString());
      values.push(itemAqi(item));
    }

    res.json({ timestamps, values });
  } catch (err) {
    console.error('Trend 24h error:', err);
    jsonError(res, 500, 'Internal server error');
  }
});

/**
 * GET /api/air-quality/:city/forecast/daily
 * Daily AQI forecast (one value per day, like "Today", "Thu", "Fri").
 * Uses OpenWeatherMap 4-day hourly forecast aggregated by day.
 */
router.get('/:city/forecast/daily', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) return jsonError(res, 500, 'OPENWEATHER_API_KEY is not set');

  const city = getCityParam(req, res);
  if (city == null) return;

  try {
    const loc = await geocode(city, apiKey);
    if (!loc) return jsonError(res, 404, `City not found: ${city}`);

    const result = await fetchAirPollutionForecast(loc.lat, loc.lon, apiKey);
    if (!result.ok) return jsonError(res, 502, result.data?.message || 'Failed to fetch forecast');

    const list = result.data?.list || [];
    const daySec = 86400;
    const byDay = new Map();
    for (const item of list) {
      const dt = item.dt || 0;
      const dayKey = Math.floor(dt / daySec) * daySec;
      const aqi = itemAqi(item);
      if (!byDay.has(dayKey)) byDay.set(dayKey, []);
      byDay.get(dayKey).push(aqi);
    }
    const sortedDays = [...byDay.entries()].sort((a, b) => a[0] - b[0]);
    const timestamps = sortedDays.map(([t]) => new Date(t * 1000).toISOString());
    const values = sortedDays.map(([, aqis]) => Math.round(aqis.reduce((s, v) => s + v, 0) / aqis.length));

    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const todayStart = Math.floor(Date.now() / 1000 / daySec) * daySec;
    const daily = sortedDays.map(([t], i) => {
      const d = new Date(t * 1000);
      const dateStr = d.toISOString().slice(0, 10);
      const label = t === todayStart ? 'Today' : dayLabels[d.getUTCDay()];
      return {
        timestamp: new Date(t * 1000).toISOString(),
        date: dateStr,
        label,
        aqi: values[i],
      };
    });

    res.json({ city: loc.name, timestamps, values, daily });
  } catch (err) {
    console.error('Forecast daily error:', err);
    jsonError(res, 500, 'Internal server error');
  }
});

/**
 * GET /api/air-quality/:city/history/7d
 */
router.get('/:city/history/7d', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) return jsonError(res, 500, 'OPENWEATHER_API_KEY is not set');

  const city = getCityParam(req, res);
  if (city == null) return;

  try {
    const loc = await geocode(city, apiKey);
    if (!loc) return jsonError(res, 404, `City not found: ${city}`);

    const now = Math.floor(Date.now() / 1000);
    const daySec = 86400;
    const end = now;
    const start = now - 7 * daySec;

    const result = await fetchAirPollutionHistory(loc.lat, loc.lon, start, end, apiKey);
    if (!result.ok) return jsonError(res, 502, result.data?.message || 'Failed to fetch history');

    const list = result.data?.list || [];
    // Group by day (UTC), one AQI per day (average of that day's readings)
    const byDay = new Map();
    for (const item of list) {
      const dt = item.dt || 0;
      const dayKey = Math.floor(dt / daySec) * daySec;
      const aqi = itemAqi(item);
      if (!byDay.has(dayKey)) byDay.set(dayKey, []);
      byDay.get(dayKey).push(aqi);
    }
    const sortedDays = [...byDay.entries()].sort((a, b) => a[0] - b[0]).slice(-7);
    const timestamps = sortedDays.map(([t]) => new Date(t * 1000).toISOString());
    const values = sortedDays.map(([, aqis]) => Math.round(aqis.reduce((s, v) => s + v, 0) / aqis.length));

    res.json({ timestamps, values });
  } catch (err) {
    console.error('History 7d error:', err);
    jsonError(res, 500, 'Internal server error');
  }
});

/**
 * GET /api/air-quality/:city — current air quality
 */
router.get('/:city', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) return jsonError(res, 500, 'OPENWEATHER_API_KEY is not set');

  const city = getCityParam(req, res);
  if (city == null) return;

  try {
    const loc = await geocode(city, apiKey);
    if (!loc) return jsonError(res, 404, `City not found: ${city}`);

    const result = await fetchAirPollution(loc.lat, loc.lon, apiKey);
    if (!result.ok) return jsonError(res, 502, result.data?.message || 'Failed to fetch air quality');

    const list = result.data?.list || [];
    const item = list[0];
    if (!item) return jsonError(res, 404, 'No air quality data for this location');

    res.json(toCurrentShape(item, loc.name, new Date().toISOString()));
  } catch (err) {
    console.error('Current air quality error:', err);
    jsonError(res, 500, 'Internal server error');
  }
});

module.exports = router;
