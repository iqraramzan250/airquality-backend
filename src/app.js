const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const airQualityRoutes = require('./routes/airQuality');
const weatherRoutes = require('./routes/weather');

const app = express();

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(morgan('dev'));
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'air-quality-api' });
});

// API routes
app.use('/api/air-quality', airQualityRoutes);
app.use('/api/weather', weatherRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ message: 'Not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Internal server error' });
});

module.exports = app;
