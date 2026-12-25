const RedisMock = require('ioredis-mock');
const { app, request, startDb, stopDb, clearDb, loginAs, bearer } = require('./helpers');
const cache = require('../src/services/cache');
const Equipment = require('../src/models/Equipment');

let redis;
beforeAll(async () => { await startDb(); redis = new RedisMock(); });
afterAll(async () => { cache.init(null); await stopDb(); });
beforeEach(async () => {
  await clearDb();
  await redis.flushall();
  cache.init(redis);
  cache.resetStats();
});

const future = () => new Date(Date.now() + 7 * 864e5).toISOString();
const mk = (name, total = 5, extra = {}) =>
  Equipment.create({ name, category: 'Electronics', total_quantity: total, available_quantity: total, ...extra });
const get = (token, url) => request(app).get(url).set(bearer(token));

describe('Redis cache: reads', () => {
  test('list: first call MISS, second call HIT with identical body; entry has a TTL', async () => {
    const { token } = await loginAs('student');
    await mk('Scope');
    const a = await get(token, '/api/lab/equipment');
    const b = await get(token, '/api/lab/equipment');
    expect(a.headers['x-cache']).toBe('MISS');
    expect(b.headers['x-cache']).toBe('HIT');
    expect(b.body).toEqual(a.body);
    const keys = await redis.keys('eq:list:*:*');
    expect(keys.length).toBe(1);
    const ttl = await redis.ttl(keys[0]);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60);
    expect(cache.stats.hits).toBe(1);
  });

  test('detail: MISS then HIT; unknown id is 404 and never cached', async () => {
    const { token } = await loginAs('student');
    const eq = await mk('Scope');
    expect((await get(token, `/api/lab/equipment/${eq.id}`)).headers['x-cache']).toBe('MISS');
    const hit = await get(token, `/api/lab/equipment/${eq.id}`);
    expect(hit.headers['x-cache']).toBe('HIT');
    expect(hit.body.data.name).toBe('Scope');
    const missing = '507f1f77bcf86cd799439011';
    expect((await get(token, `/api/lab/equipment/${missing}`)).status).toBe(404);
    expect((await get(token, `/api/lab/equipment/${missing}`)).status).toBe(404);
    expect(await redis.keys(`eq:detail:${missing}:*`)).toHaveLength(0);
  });

  test('different queries use different cache entries', async () => {
    const { token } = await loginAs('student');
    await mk('Scope');
    await mk('Arduino');
    const all = await get(token, '/api/lab/equipment');
    const search = await get(token, '/api/lab/equipment?search=ardu');
    expect(search.headers['x-cache']).toBe('MISS');
    expect(search.body.data).toHaveLength(1);
    expect(all.body.data).toHaveLength(2);
    expect((await get(token, '/api/lab/equipment?search=ardu')).headers['x-cache']).toBe('HIT');
  });

  test('role-safe: a staff-populated cache never leaks retired items to students (list and detail)', async () => {
    const staff = await loginAs('staff');
    const student = await loginAs('student');
    const retired = await mk('Old Scope', 3, { status: 'retired' });
    await mk('Scope');
    const staffList = await get(staff.token, '/api/lab/equipment');
    expect(staffList.body.data).toHaveLength(2);
    const studentList = await get(student.token, '/api/lab/equipment');
    expect(studentList.body.data).toHaveLength(1);
    expect(studentList.body.data[0].name).toBe('Scope');
    // detail: cached by staff, requested by student -> still 404
    expect((await get(staff.token, `/api/lab/equipment/${retired.id}`)).status).toBe(200);
    expect((await get(student.token, `/api/lab/equipment/${retired.id}`)).status).toBe(404);
  });
});

describe('Redis cache: invalidation', () => {
  test('create invalidates the list cache', async () => {
    const staff = await loginAs('staff');
    await mk('A');
    expect((await get(staff.token, '/api/lab/equipment')).body.data).toHaveLength(1);
    await request(app).post('/api/lab/equipment').set(bearer(staff.token)).send({ name: 'B', category: 'Tools', total_quantity: 2 });
    const after = await get(staff.token, '/api/lab/equipment');
    expect(after.headers['x-cache']).toBe('MISS');
    expect(after.body.data).toHaveLength(2);
  });

  test('update invalidates detail and list', async () => {
    const staff = await loginAs('staff');
    const eq = await mk('Scope');
    await get(staff.token, `/api/lab/equipment/${eq.id}`);
    await get(staff.token, '/api/lab/equipment');
    await request(app).put(`/api/lab/equipment/${eq.id}`).set(bearer(staff.token)).send({ name: 'Scope Pro' });
    const d = await get(staff.token, `/api/lab/equipment/${eq.id}`);
    const l = await get(staff.token, '/api/lab/equipment');
    expect(d.headers['x-cache']).toBe('MISS');
    expect(d.body.data.name).toBe('Scope Pro');
    expect(l.headers['x-cache']).toBe('MISS');
    expect(l.body.data[0].name).toBe('Scope Pro');
  });

  test('delete invalidates: cached detail becomes 404 and list shrinks', async () => {
    const staff = await loginAs('staff');
    const eq = await mk('Scope');
    await get(staff.token, `/api/lab/equipment/${eq.id}`);
    await get(staff.token, '/api/lab/equipment');
    expect((await request(app).delete(`/api/lab/equipment/${eq.id}`).set(bearer(staff.token))).status).toBe(204);
    expect((await get(staff.token, `/api/lab/equipment/${eq.id}`)).status).toBe(404);
    expect((await get(staff.token, '/api/lab/equipment')).body.data).toHaveLength(0);
  });

  test('inventory changes (booking create, approve-complete, cancel) never serve stale availability', async () => {
    const student = await loginAs('student');
    const staff = await loginAs('staff');
    const eq = await mk('Scope', 5);
    const url = `/api/lab/equipment/${eq.id}`;
    const avail = async () => (await get(student.token, url)).body.data.available_quantity;
    const listAvail = async () => (await get(student.token, '/api/lab/equipment')).body.data[0].available_quantity;

    expect(await avail()).toBe(5);
    expect((await get(student.token, url)).headers['x-cache']).toBe('HIT'); // warm

    const b = await request(app).post('/api/lab/booking').set(bearer(student.token))
      .send({ equipment_id: eq.id, quantity: 2, expected_return_date: future() });
    expect(b.status).toBe(201);
    expect(await avail()).toBe(3);
    expect(await listAvail()).toBe(3);

    await request(app).post(`/api/lab/booking/${b.body.data.id}/approve`).set(bearer(staff.token));
    expect(await avail()).toBe(3);
    await request(app).put(`/api/lab/booking/${b.body.data.id}/status`).set(bearer(staff.token)).send({ status: 'completed' });
    expect(await avail()).toBe(5);
    expect(await listAvail()).toBe(5);

    const b2 = await request(app).post('/api/lab/booking').set(bearer(student.token))
      .send({ equipment_id: eq.id, quantity: 4, expected_return_date: future() });
    expect(await avail()).toBe(1);
    await request(app).post(`/api/lab/booking/${b2.body.data.id}/cancel`).set(bearer(student.token));
    expect(await avail()).toBe(5);
    expect(await listAvail()).toBe(5);
  });

  test('a failed (409) booking does not break cached data', async () => {
    const student = await loginAs('student');
    const eq = await mk('Scope', 1);
    await get(student.token, `/api/lab/equipment/${eq.id}`);
    const res = await request(app).post('/api/lab/booking').set(bearer(student.token))
      .send({ equipment_id: eq.id, quantity: 3, expected_return_date: future() });
    expect(res.status).toBe(409);
    expect((await get(student.token, `/api/lab/equipment/${eq.id}`)).body.data.available_quantity).toBe(1);
  });

  test('stale-write race: data loaded before an invalidation is stored under the OLD version and never served', async () => {
    const student = await loginAs('student');
    const eq = await mk('Scope', 5);
    // Simulate a slow reader: it read the version, then an invalidation happens before it writes.
    const slow = cache.cachedDetail(eq.id, async () => {
      const stale = (await Equipment.findById(eq.id)).toJSON();
      await Equipment.updateOne({ _id: eq.id }, { name: 'Renamed' });
      await cache.invalidateEquipment(eq.id); // writer finishes while reader is still "loading"
      return stale;
    });
    await slow; // writes stale JSON under the old version key
    const res = await get(student.token, `/api/lab/equipment/${eq.id}`);
    expect(res.headers['x-cache']).toBe('MISS');
    expect(res.body.data.name).toBe('Renamed');
  });
});

describe('Redis cache: fail-open', () => {
  test('API keeps working from MongoDB when every Redis call fails', async () => {
    const boom = () => Promise.reject(new Error('redis down'));
    cache.init({ get: boom, set: boom, pipeline: () => { throw new Error('redis down'); } });
    const staff = await loginAs('staff');
    const student = await loginAs('student');
    const created = await request(app).post('/api/lab/equipment').set(bearer(staff.token)).send({ name: 'X', category: 'Tools', total_quantity: 2 });
    expect(created.status).toBe(201);
    const list = await get(student.token, '/api/lab/equipment');
    expect(list.status).toBe(200);
    expect(list.headers['x-cache']).toBe('BYPASS');
    expect(list.body.data).toHaveLength(1);
    const booking = await request(app).post('/api/lab/booking').set(bearer(student.token))
      .send({ equipment_id: created.body.data.id, quantity: 1, expected_return_date: future() });
    expect(booking.status).toBe(201);
    expect((await get(student.token, `/api/lab/equipment/${created.body.data.id}`)).body.data.available_quantity).toBe(1);
    expect(cache.stats.errors).toBeGreaterThan(0);
  });

  test('with no cache configured the API works and reports BYPASS', async () => {
    cache.init(null);
    const { token } = await loginAs('student');
    await mk('Scope');
    const res = await get(token, '/api/lab/equipment');
    expect(res.status).toBe(200);
    expect(res.headers['x-cache']).toBe('BYPASS');
  });
});
