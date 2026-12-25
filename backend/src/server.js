const http = require('http');
const config = require('./config');
const app = require('./app');
const { connectDB } = require('./config/db');
const { createRedis } = require('./config/redis');
const cache = require('./services/cache');
const realtime = require('./realtime');

async function main() {
  await connectDB();

  // Redis is optional at runtime: if it is down the API still works from MongoDB.
  const redis = createRedis();
  cache.init(redis);
  redis.connect().catch((err) => console.warn(`[redis] initial connect failed: ${err.message}`));

  const server = http.createServer(app);
  realtime.attach(server);
  server.listen(config.port, () => console.log(`API + Socket.IO listening on :${config.port}`));
}

main().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
