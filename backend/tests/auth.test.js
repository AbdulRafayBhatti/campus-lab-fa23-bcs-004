const { app, request, startDb, stopDb, clearDb, loginAs, bearer } = require('./helpers');

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('Auth', () => {
  const valid = { name: 'Ali Khan', email: 'ali@test.com', password: 'Password123' };

  test('register creates a student and returns a token without the password', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);
    expect(res.status).toBe(201);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.role).toBe('student');
    expect(res.body.data.user.password).toBeUndefined();
  });

  test('register ignores a client-supplied role (no privilege escalation)', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('student');
  });

  test('register stores a bcrypt hash, not the plain password', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const User = require('../src/models/User');
    const u = await User.findOne({ email: valid.email }).select('+password');
    expect(u.password).not.toBe(valid.password);
    expect(u.password).toMatch(/^\$2[aby]\$/);
  });

  test('register validates input (400)', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: '', email: 'bad', password: '123' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details)).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  test('duplicate email returns 409', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const res = await request(app).post('/api/auth/register').send({ ...valid, email: 'ALI@test.com' });
    expect(res.status).toBe(409);
  });

  test('login succeeds with correct credentials', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const res = await request(app).post('/api/auth/login').send({ email: valid.email, password: valid.password });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeTruthy();
  });

  test('login fails with wrong password and unknown email using the same 401 message', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const a = await request(app).post('/api/auth/login').send({ email: valid.email, password: 'WrongPass123' });
    const b = await request(app).post('/api/auth/login').send({ email: 'nobody@test.com', password: 'Password123' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  test('GET /me requires a token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(bearer('garbage'))).status).toBe(401);
  });

  test('GET /me returns the current user', async () => {
    const { token } = await loginAs('staff');
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('staff');
  });

  test('a deactivated user cannot use an existing token', async () => {
    const { token, user } = await loginAs('student');
    const User = require('../src/models/User');
    await User.updateOne({ _id: user.id }, { isActive: false });
    expect((await request(app).get('/api/auth/me').set(bearer(token))).status).toBe(401);
  });
});
