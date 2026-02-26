function hash(str) {
  let h = 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h = Math.trunc((h << 5) - h + s.codePointAt(i));
  }
  return Math.abs(h);
}

function seeded(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function mockCurrentAirQuality(city, fetchedAt) {
  const seed = hash(city + new Date().toISOString().slice(0, 10));
  const baseAQI = 20 + (seed % 180);
  const r = (i) => seeded(seed + i);
  return {
    city: city.trim() || "Unknown",
    aqi: baseAQI,
    timestamp: new Date().toISOString(),
    pm25: Number((baseAQI * 0.4 + r(1) * 30).toFixed(1)),
    pm10: Number((baseAQI * 0.6 + r(2) * 40).toFixed(1)),
    co: Number((baseAQI * 0.1 + r(3) * 3).toFixed(1)),
    no2: Number((baseAQI * 0.3 + r(4) * 20).toFixed(1)),
    o3: Number((baseAQI * 0.4 + r(5) * 25).toFixed(1)),
    so2: Number((baseAQI * 0.2 + r(6) * 12).toFixed(1)),
    ...(fetchedAt && { fetched_at: fetchedAt }),
  };
}

function mockTrend(city, period) {
  const now = new Date();
  const count = period === "24h" ? 24 : 7;
  const intervalMs = period === "24h" ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const timestamps = [];
  const values = [];
  const seed = hash(city + new Date().toISOString().slice(0, 10));
  for (let i = count - 1; i >= 0; i--) {
    timestamps.push(new Date(now.getTime() - i * intervalMs).toISOString());
    const base = 50 + Math.sin((i / count) * Math.PI * 2) * 30;
    const v = base + (seeded(seed + i) - 0.5) * 40;
    values.push(Math.round(Math.max(0, Math.min(500, v))));
  }
  return { timestamps, values };
}

function mockForecastDaily(city) {
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const daySec = 86400;
  const now = Math.floor(Date.now() / 1000);
  const todayStart = Math.floor(now / daySec) * daySec;
  const seed = hash(city + new Date().toISOString().slice(0, 10));
  const timestamps = [];
  const values = [];
  const daily = [];
  for (let i = 0; i < 4; i++) {
    const t = todayStart + i * daySec;
    const d = new Date(t * 1000);
    const aqi = Math.trunc(40 + seeded(seed + i) * 120);
    timestamps.push(d.toISOString());
    values.push(aqi);
    daily.push({
      timestamp: d.toISOString(),
      date: d.toISOString().slice(0, 10),
      label: i === 0 ? "Today" : dayLabels[d.getUTCDay()],
      aqi,
    });
  }
  return {
    city: city.trim() || "Unknown",
    timestamps,
    values,
    daily,
  };
}

function mockCompare(city1, city2) {
  const now = new Date().toISOString();
  return {
    city1: mockCurrentAirQuality(city1, now),
    city2: mockCurrentAirQuality(city2, now),
  };
}

module.exports = {
  mockCurrentAirQuality,
  mockTrend,
  mockForecastDaily,
  mockCompare,
};
