const crypto = require('crypto');
const config = require('../config');

/**
 * Redis cache for the equipment catalogue. MongoDB is always the source of truth.
 *
 * Invalidation uses version counters embedded in the cache keys:
 *   eq:list:ver        bumped on ANY equipment/inventory change  -> all list pages become unreachable
 *   eq:ver:<id>        bumped when that item changes             -> its detail entry becomes unreachable
 * Readers read the version BEFORE querying MongoDB, so a slow reader that loaded stale data can only
 * write it under an already-outdated version key that nobody reads again (no stale-write race).
 * Old keys simply expire via TTL. Every Redis failure falls back to MongoDB (fail-open).
 */
const LIST_VER = 'eq:list:ver';
let client = null;
const stats = { hits: 0, misses: 0, errors: 0 };

function init(redisClient) {
  client = redisClient || null;
}
function isEnabled() {
  return !!client;
}
function status() {
  return client ? client.status || 'ready' : 'disabled';
}
function resetStats() {
  stats.hits = 0;
  stats.misses = 0;
  stats.errors = 0;
}

function variantKey(obj) {
  const role = obj.role || 'any';
  const h = crypto.createHash('sha1').update(JSON.stringify(obj)).digest('hex').slice(0, 16);
  return `${role}:${h}`;
}

async function cached(verKey, keyFn, loader) {
  if (!client) return { value: await loader(), status: 'BYPASS' };
  let key = null;
  try {
    const ver = (await client.get(verKey)) || '0';
    key = keyFn(ver);
    const hit = await client.get(key);
    if (hit !== null && hit !== undefined) {
      stats.hits += 1;
      return { value: JSON.parse(hit), status: 'HIT' };
    }
  } catch {
    stats.errors += 1;
    key = null;
  }
  const value = await loader(); // loader errors propagate (they are database errors, not cache errors)
  if (key && value !== null && value !== undefined) {
    try {
      await client.set(key, JSON.stringify(value), 'EX', config.cacheTtlSeconds);
      stats.misses += 1;
    } catch {
      stats.errors += 1;
      return { value, status: 'BYPASS' };
    }
  }
  return { value, status: key ? 'MISS' : 'BYPASS' };
}

const cachedList = (variant, loader) => cached(LIST_VER, (v) => `eq:list:${v}:${variant}`, loader);
const cachedDetail = (id, loader) => cached(`eq:ver:${id}`, (v) => `eq:detail:${id}:${v}`, loader);

/** Call after ANY write that changes an equipment document (CRUD or available_quantity). */
async function invalidateEquipment(id) {
  if (!client) return;
  try {
    const p = client.pipeline().incr(LIST_VER);
    if (id) p.incr(`eq:ver:${id}`);
    await p.exec();
  } catch {
    stats.errors += 1;
  }
}

module.exports = { init, isEnabled, status, stats, resetStats, variantKey, cachedList, cachedDetail, invalidateEquipment };
