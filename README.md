# Air Quality Backend API

Express backend for the Air Quality Monitoring app. Provides city-based air quality data, 24h trend, 7-day history, **daily forecast** (Today, Thu, Fri…), and city comparison. Data is sourced from OpenWeatherMap (Air Pollution API + Geocoding).

**AQI note:** Our AQI is derived from OpenWeatherMap’s 1–5 scale, mapped to 0–500. Values can differ from Google/IQAir because they use different data sources and often a PM2.5-based (e.g. US EPA) AQI formula. Pollutant numbers (pm25, pm10, etc.) are from OpenWeatherMap.

**Base URL:** `http://localhost:5000/api`  
**CORS:** Allowed for `http://localhost:5173` (frontend).

---

## Setup

```bash
npm install
# or
yarn install
```

Copy environment example and add your OpenWeatherMap API key:

```bash
cp .env.example .env
```

Edit `.env` and set:

```
OPENWEATHER_API_KEY=your_api_key_here
```

Get a free API key at [OpenWeatherMap](https://home.openweathermap.org/users/sign_up).

---

## Run

```bash
# Production
npm start
# or
yarn start

# Development (auto-reload)
npm run dev
# or
yarn dev
```

Server runs on **port 5000** by default (`http://localhost:5000`). Override with `PORT` in `.env`.

---

## Endpoints

| # | Method | Endpoint | Params |
|---|--------|----------|--------|
| 1 | GET | `/api/air-quality/:city` | path: `city` (e.g. New York, London) |
| 2 | GET | `/api/air-quality/:city/trend/24h` | path: `city` |
| 3 | GET | `/api/air-quality/:city/history/7d` | path: `city` |
| 4 | GET | `/api/air-quality/:city/forecast/daily` | path: `city` — daily AQI forecast (Today, Thu, Fri…) |
| 5 | GET | `/api/air-quality/compare` | query: `city1`, `city2` |

### 1) Current air quality

**Request:** `GET /api/air-quality/:city`  
**Example:** `GET /api/air-quality/New%20York`

**Response (200):**
```json
{
  "city": "New York",
  "aqi": 75,
  "timestamp": "2026-02-06T14:30:00Z",
  "pm25": 25.5,
  "pm10": 45.2,
  "co": 0.8,
  "no2": 35.0,
  "o3": 60.5,
  "so2": 12.3
}
```

- `aqi`: 0–500  
- Other fields: numbers (μg/m³ where applicable).

---

### 2) 24-hour trend

**Request:** `GET /api/air-quality/:city/trend/24h`

**Response (200):**
```json
{
  "timestamps": ["2026-02-06T00:00:00Z", "2026-02-06T01:00:00Z", ...],
  "values": [65, 70, 75, 68, ...]
}
```

- 24 hourly entries; `values` are AQI (0–500).

---

### 3) 7-day history

**Request:** `GET /api/air-quality/:city/history/7d`

**Response (200):**
```json
{
  "timestamps": ["2026-02-19T00:00:00Z", ...],
  "values": [72, 68, 75, ...]
}
```

- 7 daily entries; `values` are AQI.

---

### 4) Daily AQI forecast

**Request:** `GET /api/air-quality/:city/forecast/daily`  
Use this to show a “Daily forecast” row like Google/IQAir (Today, Thu, Fri… with one AQI per day).

**Response (200):**
```json
{
  "city": "Bahawalpur",
  "timestamps": ["2026-02-25T00:00:00.000Z", "2026-02-26T00:00:00.000Z", ...],
  "values": [103, 102, 124, ...],
  "daily": [
    { "timestamp": "2026-02-25T00:00:00.000Z", "date": "2026-02-25", "label": "Today", "aqi": 103 },
    { "timestamp": "2026-02-26T00:00:00.000Z", "date": "2026-02-26", "label": "Thu", "aqi": 102 },
    { "timestamp": "2026-02-27T00:00:00.000Z", "date": "2026-02-27", "label": "Fri", "aqi": 124 }
  ]
}
```

- Up to **4 days** (OpenWeatherMap forecast limit). `daily[].label` is `"Today"` for the first day, then short weekday names.

---

### 5) Compare two cities

**Request:** `GET /api/air-quality/compare?city1=...&city2=...`

**Example:** `GET /api/air-quality/compare?city1=New%20York&city2=London`

**Response (200):**
```json
{
  "city1": { "city": "New York", "aqi": 75, "timestamp": "...", "pm25": 25.5, "pm10": 45.2, "co": 0.8, "no2": 35.0, "o3": 60.5, "so2": 12.3 },
  "city2": { "city": "London", "aqi": 62, "timestamp": "...", "pm25": 18.2, ... }
}
```

- Each city object has the same shape as endpoint 1.

---

## Error responses

All errors use JSON: `{ "message": "Error description" }`.

- **400** — Missing or invalid parameter (e.g. city, or `city1`/`city2` for compare).
- **404** — City not found or no data for location.
- **500** — Server/config error (e.g. missing API key).
- **502** — Upstream (OpenWeatherMap) error.

---

## Test with curl

```bash
# Health check
curl http://localhost:5000/health

# Current air quality (encode city in URL)
curl "http://localhost:5000/api/air-quality/London"
curl "http://localhost:5000/api/air-quality/New%20York"

# 24h trend
curl "http://localhost:5000/api/air-quality/Paris/trend/24h"

# 7-day history
curl "http://localhost:5000/api/air-quality/Tokyo/history/7d"

# Daily forecast (Today, Thu, Fri…)
curl "http://localhost:5000/api/air-quality/Bahawalpur/forecast/daily"

# Compare two cities
curl "http://localhost:5000/api/air-quality/compare?city1=London&city2=Berlin"
```

---

## Project structure

```
Backend/
├── src/
│   ├── app.js           # Express app, CORS, routes
│   ├── server.js        # Entry point (port 5000)
│   ├── config/          # Config (port, env)
│   └── routes/
│       ├── airQuality.js   # Air quality endpoints (city-based)
│       └── weather.js      # Current weather by lat/lon
├── .env.example
├── package.json
└── README.md
```
