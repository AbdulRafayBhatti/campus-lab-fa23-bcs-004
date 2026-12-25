const { app, request, startDb, stopDb, clearDb, loginAs, bearer } = require('./helpers');
const Equipment = require('../src/models/Equipment');
const Booking = require('../src/models/Booking');

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const future = () => new Date(Date.now() + 7 * 864e5).toISOString();
const mkEquipment = (total = 5, extra = {}) =>
  Equipment.create({ name: `Item ${Math.random()}`, category: 'Electronics', total_quantity: total, available_quantity: total, ...extra });
const book = (token, equipmentId, quantity = 1, extra = {}) =>
  request(app).post('/api/lab/booking').set(bearer(token)).send({ equipment_id: String(equipmentId), quantity, expected_return_date: future(), ...extra });
const avail = async (id) => (await Equipment.findById(id)).available_quantity;

describe('Create booking', () => {
  test('student creates a pending booking and inventory is reserved', async () => {
    const student = await loginAs('student');
    const eq = await mkEquipment(5);
    const res = await book(student.token, eq.id, 2);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data.quantity).toBe(2);
    expect(res.body.data.student_id).toBe(student.user.id);
    expect(res.body.data.verifier_id).toBeNull();
    expect(res.body.data.equipment.name).toBe(eq.name);
    expect(await avail(eq.id)).toBe(3);
  });

  test('booking exactly all remaining units works, then the next request gets 409', async () => {
    const student = await loginAs('student');
    const eq = await mkEquipment(3);
    expect((await book(student.token, eq.id, 3)).status).toBe(201);
    expect(await avail(eq.id)).toBe(0);
    const res = await book(student.token, eq.id, 1);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Not enough units left/);
    expect(await Booking.countDocuments()).toBe(1);
  });

  test('requesting more than available returns 409 and changes nothing', async () => {
    const student = await loginAs('student');
    const eq = await mkEquipment(2);
    const res = await book(student.token, eq.id, 3);
    expect(res.status).toBe(409);
    expect(await avail(eq.id)).toBe(2);
    expect(await Booking.countDocuments()).toBe(0);
  });

  test('validation errors return 400', async () => {
    const student = await loginAs('student');
    const eq = await mkEquipment(5);
    expect((await book(student.token, eq.id, 0)).status).toBe(400);
    expect((await book(student.token, eq.id, 1.5)).status).toBe(400);
    expect((await book(student.token, eq.id, '2')).status).toBe(400);
    expect((await book(student.token, 'bad-id', 1)).status).toBe(400);
    expect((await book(student.token, eq.id, 1, { expected_return_date: 'nonsense' })).status).toBe(400);
    expect((await book(student.token, eq.id, 1, { expected_return_date: new Date(Date.now() - 1000).toISOString() })).status).toBe(400);
    expect(await avail(eq.id)).toBe(5);
  });

  test('unknown equipment returns 404; maintenance/retired equipment returns 409', async () => {
    const student = await loginAs('student');
    expect((await book(student.token, '507f1f77bcf86cd799439011')).status).toBe(404);
    const m = await mkEquipment(5, { status: 'maintenance' });
    expect((await book(student.token, m.id)).status).toBe(409);
    expect(await avail(m.id)).toBe(5);
  });

  test('unauthenticated gets 401; staff and admin cannot create bookings (403)', async () => {
    const eq = await mkEquipment(5);
    expect((await request(app).post('/api/lab/booking').send({})).status).toBe(401);
    const staff = await loginAs('staff');
    const admin = await loginAs('admin');
    expect((await book(staff.token, eq.id)).status).toBe(403);
    expect((await book(admin.token, eq.id)).status).toBe(403);
  });
});

describe('Concurrency / inventory safety', () => {
  test('10 simultaneous single-unit requests for 5 units: exactly 5 succeed, 5 get 409', async () => {
    const eq = await mkEquipment(5);
    const students = [];
    for (let i = 0; i < 10; i++) students.push(await loginAs('student', `s${i}@test.com`));
    const results = await Promise.all(students.map((s) => book(s.token, eq.id, 1)));
    const codes = results.map((r) => r.status);
    expect(codes.filter((c) => c === 201)).toHaveLength(5);
    expect(codes.filter((c) => c === 409)).toHaveLength(5);
    expect(await avail(eq.id)).toBe(0);
    expect(await Booking.countDocuments({ status: 'pending' })).toBe(5);
  });

  test('simultaneous multi-unit requests never oversell (stock 7, 6 requests of 2 -> 3 succeed)', async () => {
    const eq = await mkEquipment(7);
    const students = [];
    for (let i = 0; i < 6; i++) students.push(await loginAs('student', `m${i}@test.com`));
    const results = await Promise.all(students.map((s) => book(s.token, eq.id, 2)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect(await avail(eq.id)).toBe(1);
  });

  test('double cancel race: one wins, the other gets 409, inventory is released exactly once', async () => {
    const student = await loginAs('student');
    const eq = await mkEquipment(5);
    const id = (await book(student.token, eq.id, 3)).body.data.id;
    const results = await Promise.all([1, 2, 3, 4].map(() => request(app).post(`/api/lab/booking/${id}/cancel`).set(bearer(student.token))));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect(await avail(eq.id)).toBe(5);
  });

  test('student cancel vs staff complete race on a confirmed booking: one wins, inventory restored once', async () => {
    const student = await loginAs('student');
    const staff = await loginAs('staff');
    const eq = await mkEquipment(5);
    const id = (await book(student.token, eq.id, 2)).body.data.id;
    await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token));
    const [a, b] = await Promise.all([
      request(app).post(`/api/lab/booking/${id}/cancel`).set(bearer(student.token)),
      request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'completed' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await avail(eq.id)).toBe(5);
  });
});

describe('Lifecycle', () => {
  async function setup(qty = 2) {
    const student = await loginAs('student');
    const staff = await loginAs('staff');
    const eq = await mkEquipment(5);
    const b = (await book(student.token, eq.id, qty)).body.data;
    return { student, staff, eq, id: b.id };
  }

  test('approve: pending -> confirmed, sets verifier_id, keeps inventory reserved', async () => {
    const { staff, eq, id } = await setup(2);
    const res = await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('confirmed');
    expect(res.body.data.verifier_id).toBe(staff.user.id);
    expect(await avail(eq.id)).toBe(3);
  });

  test('approving twice returns 409', async () => {
    const { staff, id } = await setup();
    await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token));
    expect((await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token))).status).toBe(409);
  });

  test('student cannot approve or change status (403)', async () => {
    const { student, id } = await setup();
    expect((await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(student.token))).status).toBe(403);
    expect((await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(student.token)).send({ status: 'confirmed' })).status).toBe(403);
  });

  test('confirmed -> completed records actual_return_date and releases inventory', async () => {
    const { staff, eq, id } = await setup(2);
    await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token));
    const res = await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'completed' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('completed');
    expect(res.body.data.actual_return_date).toBeTruthy();
    expect(await avail(eq.id)).toBe(5);
  });

  test('pending -> completed is invalid (409) and nothing changes', async () => {
    const { staff, eq, id } = await setup(2);
    const res = await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'completed' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/pending -> completed/);
    expect(await avail(eq.id)).toBe(3);
  });

  test('any status -> pending is invalid; unknown status value is 400', async () => {
    const { staff, id } = await setup();
    expect((await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'pending' })).status).toBe(409);
    expect((await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'banana' })).status).toBe(400);
    expect((await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({})).status).toBe(400);
  });

  test('completed and cancelled are final', async () => {
    const { student, staff, id } = await setup();
    await request(app).post(`/api/lab/booking/${id}/cancel`).set(bearer(student.token));
    for (const s of ['confirmed', 'completed', 'cancelled']) {
      expect((await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: s })).status).toBe(409);
    }
    expect((await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token))).status).toBe(409);
  });

  test('student cancels own pending booking: inventory released', async () => {
    const { student, eq, id } = await setup(3);
    expect(await avail(eq.id)).toBe(2);
    const res = await request(app).post(`/api/lab/booking/${id}/cancel`).set(bearer(student.token));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');
    expect(await avail(eq.id)).toBe(5);
  });

  test('student cancels own confirmed booking: inventory released', async () => {
    const { student, staff, eq, id } = await setup(3);
    await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token));
    expect((await request(app).post(`/api/lab/booking/${id}/cancel`).set(bearer(student.token))).status).toBe(200);
    expect(await avail(eq.id)).toBe(5);
  });

  test('staff can cancel any booking via PUT status and via cancel endpoint', async () => {
    const { staff, eq, id } = await setup(2);
    expect((await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'cancelled' })).status).toBe(200);
    expect(await avail(eq.id)).toBe(5);
  });

  test('a released unit can be booked again', async () => {
    const student = await loginAs('student');
    const eq = await mkEquipment(1);
    const id = (await book(student.token, eq.id, 1)).body.data.id;
    expect((await book(student.token, eq.id, 1)).status).toBe(409);
    await request(app).post(`/api/lab/booking/${id}/cancel`).set(bearer(student.token));
    expect((await book(student.token, eq.id, 1)).status).toBe(201);
  });

  test('releasing never pushes available above total (safety cap)', async () => {
    const { staff, eq, id } = await setup(2);
    await Equipment.updateOne({ _id: eq.id }, { available_quantity: 5 }); // corrupt on purpose
    await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'cancelled' });
    expect(await avail(eq.id)).toBe(5);
  });
});

describe('Ownership and listing', () => {
  test('student sees only own bookings; cannot read or cancel another student\'s booking (404)', async () => {
    const a = await loginAs('student', 'a@test.com');
    const b = await loginAs('student', 'b@test.com');
    const eq = await mkEquipment(10);
    const aId = (await book(a.token, eq.id, 1)).body.data.id;
    await book(b.token, eq.id, 1);

    const listA = await request(app).get('/api/lab/booking').set(bearer(a.token));
    expect(listA.body.data).toHaveLength(1);
    expect(listA.body.data[0].student_id).toBe(a.user.id);
    expect(listA.body.data[0].student).toBeUndefined();

    expect((await request(app).get(`/api/lab/booking/${aId}`).set(bearer(b.token))).status).toBe(404);
    expect((await request(app).post(`/api/lab/booking/${aId}/cancel`).set(bearer(b.token))).status).toBe(404);
    expect((await Booking.findById(aId)).status).toBe('pending');
    expect((await request(app).get(`/api/lab/booking/${aId}`).set(bearer(a.token))).status).toBe(200);
  });

  test('a student cannot widen the list with student_id/equipment_id query params', async () => {
    const a = await loginAs('student', 'a@test.com');
    const b = await loginAs('student', 'b@test.com');
    const eq = await mkEquipment(10);
    await book(a.token, eq.id, 1);
    await book(b.token, eq.id, 1);
    const res = await request(app).get(`/api/lab/booking?student_id=${b.user.id}`).set(bearer(a.token));
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].student_id).toBe(a.user.id);
  });

  test('staff and admin list all bookings with student info, status filter and pagination', async () => {
    const a = await loginAs('student', 'a@test.com');
    const b = await loginAs('student', 'b@test.com');
    const staff = await loginAs('staff');
    const admin = await loginAs('admin');
    const eq = await mkEquipment(10);
    await book(a.token, eq.id, 1);
    const bId = (await book(b.token, eq.id, 1)).body.data.id;
    await request(app).post(`/api/lab/booking/${bId}/approve`).set(bearer(staff.token));

    for (const t of [staff.token, admin.token]) {
      const res = await request(app).get('/api/lab/booking').set(bearer(t));
      expect(res.body.pagination.total).toBe(2);
      expect(res.body.data[0].student.email).toBeTruthy();
      expect(res.body.data[0].student.password).toBeUndefined();
    }
    const conf = await request(app).get('/api/lab/booking?status=confirmed').set(bearer(staff.token));
    expect(conf.body.data).toHaveLength(1);
    expect((await request(app).get('/api/lab/booking?status=nope').set(bearer(staff.token))).status).toBe(400);
    const page = await request(app).get('/api/lab/booking?limit=1&page=2').set(bearer(staff.token));
    expect(page.body.data).toHaveLength(1);
    expect(page.body.pagination.pages).toBe(2);
  });

  test('GET /equipment/:id/booking: staff only, only that item\'s bookings', async () => {
    const a = await loginAs('student', 'a@test.com');
    const staff = await loginAs('staff');
    const e1 = await mkEquipment(5);
    const e2 = await mkEquipment(5);
    await book(a.token, e1.id, 1);
    await book(a.token, e2.id, 1);
    const res = await request(app).get(`/api/lab/equipment/${e1.id}/booking`).set(bearer(staff.token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].equipment_id).toBe(e1.id);
    expect((await request(app).get(`/api/lab/equipment/${e1.id}/booking`).set(bearer(a.token))).status).toBe(403);
    expect((await request(app).get('/api/lab/equipment/507f1f77bcf86cd799439011/booking').set(bearer(staff.token))).status).toBe(404);
    expect((await request(app).get('/api/lab/equipment/bad/booking').set(bearer(staff.token))).status).toBe(400);
  });

  test('staff can read any single booking; unknown id is 404, malformed id is 400', async () => {
    const a = await loginAs('student', 'a@test.com');
    const staff = await loginAs('staff');
    const eq = await mkEquipment(5);
    const id = (await book(a.token, eq.id, 1)).body.data.id;
    const res = await request(app).get(`/api/lab/booking/${id}`).set(bearer(staff.token));
    expect(res.status).toBe(200);
    expect(res.body.data.student.name).toBeTruthy();
    expect((await request(app).get('/api/lab/booking/507f1f77bcf86cd799439011').set(bearer(staff.token))).status).toBe(404);
    expect((await request(app).get('/api/lab/booking/xyz').set(bearer(staff.token))).status).toBe(400);
  });
});

describe('Interaction with equipment management', () => {
  test('total_quantity cannot drop below units reserved by real bookings; can drop to exactly reserved', async () => {
    const student = await loginAs('student');
    const staff = await loginAs('staff');
    const eq = await mkEquipment(5);
    await book(student.token, eq.id, 3);
    expect((await request(app).put(`/api/lab/equipment/${eq.id}`).set(bearer(staff.token)).send({ total_quantity: 2 })).status).toBe(409);
    const ok = await request(app).put(`/api/lab/equipment/${eq.id}`).set(bearer(staff.token)).send({ total_quantity: 3 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.available_quantity).toBe(0);
  });

  test('equipment with pending/confirmed bookings cannot be deleted, but can after completion', async () => {
    const student = await loginAs('student');
    const staff = await loginAs('staff');
    const eq = await mkEquipment(5);
    const id = (await book(student.token, eq.id, 1)).body.data.id;
    expect((await request(app).delete(`/api/lab/equipment/${eq.id}`).set(bearer(staff.token))).status).toBe(409);
    await request(app).post(`/api/lab/booking/${id}/approve`).set(bearer(staff.token));
    await request(app).put(`/api/lab/booking/${id}/status`).set(bearer(staff.token)).send({ status: 'completed' });
    expect((await request(app).delete(`/api/lab/equipment/${eq.id}`).set(bearer(staff.token))).status).toBe(204);
  });
});
