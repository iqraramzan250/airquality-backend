const express = require('express');
const router = express.Router();

const OPENWEATHER_BASE = 'https://api.openweathermap.org/data/2.5';

/**
 * GET /api/weather
 * Current weather by lat/lon (OpenWeatherMap Current Weather API).
 *
 * Query params:
 *   lat (required) - Latitude
 *   lon (required) - Longitude
 *   units (optional) - standard | metric | imperial (default: metric)
 *   lang (optional) - Response language code (e.g. en, es)
 */
router.get('/', async (req, res) => {
  const { lat, lon, units = 'metric', lang } = req.query;
  const apiKey = process.env.OPENWEATHER_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: 'Server misconfiguration',
      message: 'OPENWEATHER_API_KEY is not set',
    });
  }

  if (lat === undefined || lat === '' || lon === undefined || lon === '') {
    return res.status(400).json({
      error: 'Bad request',
      message: 'Query parameters "lat" and "lon" are required',
    });
  }

  const numLat = Number(lat);
  const numLon = Number(lon);
  if (Number.isNaN(numLat) || Number.isNaN(numLon)) {
    return res.status(400).json({
      error: 'Bad request',
      message: '"lat" and "lon" must be valid numbers',
    });
  }

  const url = new URL(`${OPENWEATHER_BASE}/weather`);
  url.searchParams.set('lat', numLat);
  url.searchParams.set('lon', numLon);
  url.searchParams.set('appid', apiKey);
  url.searchParams.set('units', units);
  if (lang) url.searchParams.set('lang', lang);

  try {
    const response = await fetch(url.toString());
    const data = await response.json();

    if (!response.ok) {
      const code = data?.cod ?? response.status;
      const message = data?.message ?? 'OpenWeatherMap request failed';
      return res.status(response.status).json({
        error: 'OpenWeatherMap error',
        cod: code,
        message,
      });
    }

    res.json(data);
  } catch (err) {
    console.error('Weather API error:', err.message);
    res.status(502).json({
      error: 'Bad gateway',
      message: 'Failed to fetch weather data',
    });
  }
});

module.exports = router;
