const Redis = require('ioredis');
const config = require('./index');

// Fail-fast client: with enableOfflineQueue=false, commands issued while Redis is down reject
// immediately instead of hanging, so the cache layer can fall back to MongoDB (fail-open).
function createRedis(url = config.redisUrl) {
  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (times) => Math.min(times * 200, 5000),
  });
  let lastLog = 0;
  client.on('error', (err) => {
    if (Date.now() - lastLog > 10000) {
      lastLog = Date.now();
      console.warn(`[redis] ${err.message} (cache bypassed until Redis is reachable)`);
    }
  });
  return client;
}

module.exports = { createRedis };
