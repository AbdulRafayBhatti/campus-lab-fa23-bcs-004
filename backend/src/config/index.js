require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET || (env === 'production' ? undefined : 'dev-only-secret-change-me');
if (!jwtSecret) throw new Error('JWT_SECRET is required in production');

module.exports = {
  env,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/cui_campus_booking',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS) || 60,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  bcryptRounds: env === 'test' ? 4 : 10,
};
