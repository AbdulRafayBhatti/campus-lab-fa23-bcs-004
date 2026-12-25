const http = require('http');
const { io: connect } = require('socket.io-client');
const { app, request, startDb, stopDb, clearDb, loginAs, bearer } = require('./helpers');
const realtime = require('../src/realtime');
const Equipment = require('../src/models/Equipment');
const User = require('../src/models/User');

let server;
let url;
const sockets = [];

beforeAll(async () => {
  await startDb();
  server = http.createServer(app);
  realtime.attach(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => {
  realtime.close();
  await new Promise((r) => server.close(() => r()));
  await stopDb();
});
beforeEach(clearDb);
afterEach(() => {
  while (sockets.length) sockets.pop().close();
});

const future = () => new Date(Date.now() + 7 * 864e5).toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mk = (name, total = 5, extra = {}) =>
  Equipment.create({ name, category: 'Electronics', total_quantity: total, available_quantity: total, ...extra });

// Connects and records every event of interest so tests can assert on exactly what arrived.
function listen(token) {
  const s = connect(url, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false });
  sockets.push(s);
  const got = [];
  for (const ev of ['booking.created', 'booking.updated', 'booking.cancelled', 'availability.updated']) {
    s.on(ev, (payload) => got.push({ ev, payload }));
  }
  const ready = new Promise((resolve, reject) => {
    s.on('connect', () => resolve(s));
    s.on('connect_error', (e) => reject(e));
  });
  return { s, got, ready, names: () => got.map((g) => g.ev), of: (ev) => got.filter((g) => g.ev === ev) };
}

async function actors() {
  const a = await loginAs('student', 'a@test.com');
  const b = await loginAs('student', 'b@test.com');
  const staff = await loginAs('staff');
  const la = listen(a.token), lb = listen(b.token), ls = listen(staff.token);
  await Promise.all([la.ready, lb.ready, ls.ready]);
  return { a, b, staff, la, lb, ls };
}

const book = (token, eqId, quantity = 1) =>
  request(app).post('/api/lab/booking').set(bearer(token)).send({ equipment_id: String(eqId), quantity, expected_return_date: future() });

describe('Socket.IO authentication', () => {
  test('rejects connections without a token', async () => {
    await expect(listen(null).ready).rejects.toThrow('unauthorized');
  });

  test('rejects an invalid token', async () => {
    await expect(listen('not-a-jwt').ready).rejects.toThrow('unauthorized');
  });

  test('rejects a token signed with the wrong secret', async () => {
    const jwt = require('jsonwebtoken');
    const bad = jwt.sign({ sub: '507f1f77bcf86cd799439011', role: 'admin' }, 'wrong-secret');
    await expect(listen(bad).ready).rejects.toThrow('unauthorized');
  });

  test('rejects a valid token whose user no longer exists / is deactivated', async () => {
    const { token, user } = await loginAs('student');
    await User.updateOne({ _id: user.id }, { isActive: false });
    await expect(listen(token).ready).rejects.toThrow('unauthorized');
  });

  test('accepts a valid token (auth payload and Authorization header)', async () => {
    const { token } = await loginAs('student');
    await expect(listen(token).ready).resolves.toBeTruthy();
    const s = connect(url, { extraHeaders: { Authorization: `Bearer ${token}` }, transports: ['websocket'], reconnection: false });
    sockets.push(s);
    await new Promise((res, rej) => { s.on('connect', res); s.on('connect_error', rej); });
  });
});

describe('Private booking events', () => {
  test('booking.created goes to the owner and staff only, never to another student', async () => {
    const { a, la, lb, ls } = await actors();
    const eq = await mk('Scope', 5);
    expect((await book(a.token, eq.id, 2)).status).toBe(201);
    await sleep(200);
    expect(la.of('booking.created')).toHaveLength(1);
    expect(ls.of('booking.created')).toHaveLength(1);
    expect(lb.of('booking.created')).toHaveLength(0);
    const p = la.of('booking.created')[0].payload;
    expect(p.status).toBe('pending');
    expect(p.student_id).toBe(a.user.id);
    expect(p.quantity).toBe(2);
    expect(p.equipment).toEqual({ id: eq.id, name: 'Scope' });
    expect(typeof p.id).toBe('string');
  });

  test('approve emits booking.updated to owner and staff only', async () => {
    const { a, staff, la, lb, ls } = await actors();
    const eq = await mk('Scope');
    const id = (await book(a.token, eq.id)).body.data.id;
    await sleep(100);
    la.got.length = 0; lb.got.length = 0; ls.got.length = 0;
    await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token));
    await sleep(200);
    expect(la.of('booking.updated')).toHaveLength(1);
    expect(la.of('booking.updated')[0].payload.status).toBe('confirmed');
    expect(ls.of('booking.updated')).toHaveLength(1);
    expect(lb.names()).toEqual([]); // other student receives nothing at all (not even availability: stock unchanged)
  });

  test('student cancel emits booking.cancelled to owner+staff and public availability to everyone', async () => {
    const { a, la, lb, ls } = await actors();
    const eq = await mk('Scope', 5);
    const id = (await book(a.token, eq.id, 2)).body.data.id;
    await sleep(100);
    la.got.length = 0; lb.got.length = 0; ls.got.length = 0;
    await request(app).post(`/api/lab/booking/${id}/cancel`).set(bearer(a.token));
    await sleep(200);
    expect(la.of('booking.cancelled')).toHaveLength(1);
    expect(ls.of('booking.cancelled')).toHaveLength(1);
    expect(lb.of('booking.cancelled')).toHaveLength(0);
    for (const l of [la, lb, ls]) expect(l.of('availability.updated')[0].payload.available_quantity).toBe(5);
  });

  test('staff cancelling a booking notifies its owner (and not other students)', async () => {
    const { a, staff, la, lb } = await actors();
    const eq = await mk('Scope');
    const id = (await book(a.token, eq.id)).body.data.id;
    await sleep(100);
    la.got.length = 0; lb.got.length = 0;
    await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'cancelled' });
    await sleep(200);
    expect(la.of('booking.cancelled')).toHaveLength(1);
    expect(lb.of('booking.cancelled')).toHaveLength(0);
  });

  test('completion emits booking.updated (privately) and availability.updated (publicly)', async () => {
    const { a, staff, la, lb } = await actors();
    const eq = await mk('Scope', 4);
    const id = (await book(a.token, eq.id, 3)).body.data.id;
    await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token));
    await sleep(100);
    la.got.length = 0; lb.got.length = 0;
    await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'completed' });
    await sleep(200);
    const upd = la.of('booking.updated');
    expect(upd).toHaveLength(1);
    expect(upd[0].payload.status).toBe('completed');
    expect(upd[0].payload.actual_return_date).toBeTruthy();
    expect(lb.of('booking.updated')).toHaveLength(0);
    expect(lb.of('availability.updated')[0].payload.available_quantity).toBe(4);
  });

  test('a client cannot subscribe itself to another user\'s room', async () => {
    const { a, b, la, lb } = await actors();
    const eq = await mk('Scope');
    for (const room of [`user:${a.user.id}`, 'staff']) {
      lb.s.emit('join', room);
      lb.s.emit('subscribe', room);
    }
    await sleep(100);
    await book(a.token, eq.id);
    await sleep(200);
    expect(la.of('booking.created')).toHaveLength(1);
    expect(lb.of('booking.created')).toHaveLength(0);
  });

  test('failed bookings (409) emit no events', async () => {
    const { a, la, ls } = await actors();
    const eq = await mk('Scope', 1);
    expect((await book(a.token, eq.id, 5)).status).toBe(409);
    await sleep(200);
    expect(la.names()).toEqual([]);
    expect(ls.names()).toEqual([]);
  });
});

describe('Public availability events', () => {
  test('availability.updated is received by every authenticated client and contains no private data', async () => {
    const { a, la, lb, ls } = await actors();
    const eq = await mk('Scope', 5);
    await book(a.token, eq.id, 2);
    await sleep(200);
    for (const l of [la, lb, ls]) {
      const ev = l.of('availability.updated');
      expect(ev).toHaveLength(1);
      expect(ev[0].payload).toEqual({ equipment_id: eq.id, name: 'Scope', available_quantity: 3, total_quantity: 5, status: 'active' });
    }
    const keys = Object.keys(lb.of('availability.updated')[0].payload).join(',');
    expect(keys).not.toMatch(/student|booking|verifier|user|email|quantity_requested/);
  });

  test('equipment create / update / delete broadcast availability.updated', async () => {
    const { staff, la, lb } = await actors();
    const created = await request(app).post('/api/lab/equipment').set(bearer(staff.token)).send({ name: 'New', category: 'Tools', total_quantity: 3 });
    await sleep(150);
    expect(lb.of('availability.updated').pop().payload).toMatchObject({ equipment_id: created.body.data.id, available_quantity: 3, total_quantity: 3 });
    await request(app).put(`/api/lab/equipment/${created.body.data.id}`).set(bearer(staff.token)).send({ total_quantity: 6 });
    await sleep(150);
    expect(la.of('availability.updated').pop().payload).toMatchObject({ available_quantity: 6, total_quantity: 6 });
    await request(app).delete(`/api/lab/equipment/${created.body.data.id}`).set(bearer(staff.token));
    await sleep(150);
    expect(lb.of('availability.updated').pop().payload).toEqual({ equipment_id: created.body.data.id, removed: true });
  });
});
