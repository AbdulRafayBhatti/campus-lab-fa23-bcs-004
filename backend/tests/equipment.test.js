const { app, request, startDb, stopDb, clearDb, loginAs, bearer } = require('./helpers');
const Booking = require('../src/models/Booking');
const Equipment = require('../src/models/Equipment');

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const sample = { name: 'Oscilloscope', description: '100MHz', category: 'Electronics', total_quantity: 5 };

async function createItem(token, body = sample) {
  const res = await request(app).post('/api/lab/equipment').set(bearer(token)).send(body);
  return res;
}

describe('Equipment RBAC', () => {
  test('unauthenticated requests get 401', async () => {
    expect((await request(app).get('/api/lab/equipment')).status).toBe(401);
  });

  test('student can read but not create/update/delete', async () => {
    const staff = await loginAs('staff');
    const student = await loginAs('student');
    const created = await createItem(staff.token);

    expect((await request(app).get('/api/lab/equipment').set(bearer(student.token))).status).toBe(200);
    expect((await request(app).get(`/api/lab/equipment/${created.body.data.id}`).set(bearer(student.token))).status).toBe(200);
    expect((await createItem(student.token)).status).toBe(403);
    expect((await request(app).put(`/api/lab/equipment/${created.body.data.id}`).set(bearer(student.token)).send({ name: 'x' })).status).toBe(403);
    expect((await request(app).delete(`/api/lab/equipment/${created.body.data.id}`).set(bearer(student.token))).status).toBe(403);
  });

  test('admin has full CRUD access', async () => {
    const admin = await loginAs('admin');
    const created = await createItem(admin.token);
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    expect((await request(app).put(`/api/lab/equipment/${id}`).set(bearer(admin.token)).send({ name: 'Scope 2' })).status).toBe(200);
    expect((await request(app).delete(`/api/lab/equipment/${id}`).set(bearer(admin.token))).status).toBe(204);
  });
});

describe('Equipment CRUD (staff)', () => {
  test('create sets available_quantity = total_quantity and ignores client-supplied available_quantity', async () => {
    const { token } = await loginAs('staff');
    const res = await createItem(token, { ...sample, available_quantity: 999 });
    expect(res.status).toBe(201);
    expect(res.body.data.available_quantity).toBe(5);
    expect(res.body.data.condition).toBe('good');
    expect(res.body.data.status).toBe('active');
    expect(res.body.data.created_at).toBeTruthy();
  });

  test('create validates input', async () => {
    const { token } = await loginAs('staff');
    expect((await createItem(token, { name: 'x' })).status).toBe(400);
    expect((await createItem(token, { ...sample, total_quantity: -1 })).status).toBe(400);
    expect((await createItem(token, { ...sample, total_quantity: 2.5 })).status).toBe(400);
    expect((await createItem(token, { ...sample, condition: 'broken' })).status).toBe(400);
  });

  test('get with invalid id is 400 and unknown id is 404', async () => {
    const { token } = await loginAs('staff');
    expect((await request(app).get('/api/lab/equipment/not-an-id').set(bearer(token))).status).toBe(400);
    expect((await request(app).get('/api/lab/equipment/507f1f77bcf86cd799439011').set(bearer(token))).status).toBe(404);
  });

  test('update changes fields and bumps updated_at', async () => {
    const { token } = await loginAs('staff');
    const created = await createItem(token);
    const id = created.body.data.id;
    await new Promise((r) => setTimeout(r, 15));
    const res = await request(app).put(`/api/lab/equipment/${id}`).set(bearer(token)).send({ name: 'Scope Pro', condition: 'fair' });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Scope Pro');
    expect(res.body.data.condition).toBe('fair');
    expect(new Date(res.body.data.updated_at).getTime()).toBeGreaterThan(new Date(created.body.data.updated_at).getTime());
  });

  test('update cannot set available_quantity directly', async () => {
    const { token } = await loginAs('staff');
    const id = (await createItem(token)).body.data.id;
    const res = await request(app).put(`/api/lab/equipment/${id}`).set(bearer(token)).send({ available_quantity: 100 });
    expect(res.status).toBe(200);
    expect(res.body.data.available_quantity).toBe(5);
  });

  test('a string starting with $ is stored literally (no pipeline injection)', async () => {
    const { token } = await loginAs('staff');
    const id = (await createItem(token)).body.data.id;
    const res = await request(app).put(`/api/lab/equipment/${id}`).set(bearer(token)).send({ description: '$total_quantity' });
    expect(res.body.data.description).toBe('$total_quantity');
  });

  test('changing total_quantity keeps reserved units reserved', async () => {
    const { token } = await loginAs('staff');
    const id = (await createItem(token)).body.data.id;
    // Simulate 2 units reserved by bookings.
    await Equipment.updateOne({ _id: id }, { available_quantity: 3 });
    const res = await request(app).put(`/api/lab/equipment/${id}`).set(bearer(token)).send({ total_quantity: 10 });
    expect(res.status).toBe(200);
    expect(res.body.data.total_quantity).toBe(10);
    expect(res.body.data.available_quantity).toBe(8);
  });

  test('lowering total_quantity below reserved units returns 409', async () => {
    const { token } = await loginAs('staff');
    const id = (await createItem(token)).body.data.id;
    await Equipment.updateOne({ _id: id }, { available_quantity: 1 }); // 4 reserved
    const res = await request(app).put(`/api/lab/equipment/${id}`).set(bearer(token)).send({ total_quantity: 3 });
    expect(res.status).toBe(409);
    const unchanged = await Equipment.findById(id);
    expect(unchanged.total_quantity).toBe(5);
    expect(unchanged.available_quantity).toBe(1);
  });

  test('update/delete of a missing item returns 404', async () => {
    const { token } = await loginAs('staff');
    expect((await request(app).put('/api/lab/equipment/507f1f77bcf86cd799439011').set(bearer(token)).send({ name: 'x' })).status).toBe(404);
    expect((await request(app).delete('/api/lab/equipment/507f1f77bcf86cd799439011').set(bearer(token))).status).toBe(404);
  });

  test('delete is blocked (409) while pending/confirmed bookings exist, allowed otherwise', async () => {
    const { token } = await loginAs('staff');
    const student = await loginAs('student');
    const id = (await createItem(token)).body.data.id;
    const b = await Booking.create({ equipment_id: id, student_id: student.user.id, quantity: 1, status: 'pending', expected_return_date: new Date(Date.now() + 864e5) });
    expect((await request(app).delete(`/api/lab/equipment/${id}`).set(bearer(token))).status).toBe(409);
    await Booking.updateOne({ _id: b._id }, { status: 'cancelled' });
    expect((await request(app).delete(`/api/lab/equipment/${id}`).set(bearer(token))).status).toBe(204);
    expect((await request(app).get(`/api/lab/equipment/${id}`).set(bearer(token))).status).toBe(404);
  });
});

describe('Equipment listing', () => {
  test('supports search, category filter, availability filter and pagination', async () => {
    const { token } = await loginAs('staff');
    await createItem(token, { ...sample, name: 'Oscilloscope', category: 'Electronics' });
    await createItem(token, { ...sample, name: 'Arduino Kit', category: 'Microcontrollers' });
    const c = await createItem(token, { ...sample, name: 'Router', category: 'Networking' });
    await Equipment.updateOne({ _id: c.body.data.id }, { available_quantity: 0 });

    const all = await request(app).get('/api/lab/equipment').set(bearer(token));
    expect(all.body.pagination.total).toBe(3);

    const search = await request(app).get('/api/lab/equipment?search=ardu').set(bearer(token));
    expect(search.body.data.map((i) => i.name)).toEqual(['Arduino Kit']);

    const cat = await request(app).get('/api/lab/equipment?category=Networking').set(bearer(token));
    expect(cat.body.data).toHaveLength(1);

    const avail = await request(app).get('/api/lab/equipment?available=true').set(bearer(token));
    expect(avail.body.pagination.total).toBe(2);

    const page = await request(app).get('/api/lab/equipment?limit=2&page=2').set(bearer(token));
    expect(page.body.data).toHaveLength(1);
    expect(page.body.pagination.pages).toBe(2);
  });

  test('regex characters in search are treated literally', async () => {
    const { token } = await loginAs('staff');
    await createItem(token);
    const res = await request(app).get('/api/lab/equipment?search=.*').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  test('retired equipment is hidden from students but visible to staff', async () => {
    const staff = await loginAs('staff');
    const student = await loginAs('student');
    const id = (await createItem(staff.token, { ...sample, status: 'retired' })).body.data.id;
    expect((await request(app).get('/api/lab/equipment').set(bearer(student.token))).body.data).toHaveLength(0);
    expect((await request(app).get(`/api/lab/equipment/${id}`).set(bearer(student.token))).status).toBe(404);
    expect((await request(app).get('/api/lab/equipment').set(bearer(staff.token))).body.data).toHaveLength(1);
  });
});
