const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const requestLog = require('./middleware/requestLog');
const config = require('./config');
const { notFound, errorHandler } = require('./middleware/error');
const cache = require('./services/cache');
const mongoose = require('mongoose');

const app = express();
app.use(requestLog);
app.use(helmet());
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));


if (process.env.VERCEL === '1') {
  let connectionPromise;

  app.use(async (req, res, next) => {
    try {
      if (mongoose.connection.readyState !== 1) {
        connectionPromise ??= mongoose.connect(config.mongoUri, {
          serverSelectionTimeoutMS: 5000,
          maxPoolSize: 5
        }).catch(error => {
          connectionPromise = undefined;
          throw error;
        });
        await connectionPromise;
      }
      next();
    } catch {
      res.status(503).json({
        error: { message: 'Database unavailable' }
      });
    }
  });
}

app.get('/api/health', (req, res) => { const up = mongoose.connection.readyState === 1; res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'degraded', cache: cache.status() }); });
app.use('/api/v1', require('./routes/v1'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/lab/equipment', require('./routes/equipment'));
app.use('/api/lab/booking', require('./routes/booking'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;

