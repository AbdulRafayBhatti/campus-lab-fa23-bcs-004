const {startDb,stopDb,clearDb,loginAs,bearer,request,app}=require('./helpers');
const User=require('../src/models/User');
beforeAll(startDb);afterAll(stopDb);beforeEach(clearDb);
test('admin can list users, create staff, change role and deactivate accounts',async()=>{
 const admin=await loginAs('admin');
 const created=await request(app).post('/api/admin/users').set(bearer(admin.token)).send({name:'New Staff',email:'newstaff@cui.edu.pk',password:'Password123',role:'staff'});
 expect(created.status).toBe(201);expect(created.body.data.role).toBe('staff');
 const id=created.body.data.id;
 const changed=await request(app).patch(`/api/admin/users/${id}`).set(bearer(admin.token)).send({role:'admin'});
 expect(changed.status).toBe(200);expect(changed.body.data.role).toBe('admin');
 const disabled=await request(app).patch(`/api/admin/users/${id}`).set(bearer(admin.token)).send({isActive:false});
 expect(disabled.status).toBe(200);expect(disabled.body.data.isActive).toBe(false);
 const list=await request(app).get('/api/admin/users?limit=10').set(bearer(admin.token));
 expect(list.status).toBe(200);expect(list.body.pagination.total).toBe(2);
});
test('non-admin cannot access admin APIs and admin cannot deactivate self',async()=>{
 const staff=await loginAs('staff');const denied=await request(app).get('/api/admin/users').set(bearer(staff.token));expect(denied.status).toBe(403);
 const admin=await loginAs('admin');const me=await User.findOne({email:'admin@test.com'});
 const self=await request(app).patch(`/api/admin/users/${me.id}`).set(bearer(admin.token)).send({isActive:false});expect(self.status).toBe(409);
});
