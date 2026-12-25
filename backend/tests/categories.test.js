const {startDb,stopDb,clearDb,loginAs,bearer,request,app}=require('./helpers');
const Equipment=require('../src/models/Equipment');
beforeAll(startDb);afterAll(stopDb);beforeEach(clearDb);
test('categories endpoint returns distinct sorted categories and excludes retired for students',async()=>{
 await Equipment.create([{name:'Scope',category:'Electronics',total_quantity:1,available_quantity:1},{name:'Meter',category:'Electronics',total_quantity:1,available_quantity:1},{name:'Switch',category:'Networking',total_quantity:1,available_quantity:1},{name:'Old kit',category:'Legacy',total_quantity:0,available_quantity:0,status:'retired'}]);
 const student=await loginAs('student');const staff=await loginAs('staff');
 const s=await request(app).get('/api/lab/equipment/categories').set(bearer(student.token));
 expect(s.status).toBe(200);expect(s.body.data).toEqual(['Electronics','Networking']);
 const t=await request(app).get('/api/lab/equipment/categories').set(bearer(staff.token));
 expect(t.body.data).toEqual(['Electronics','Legacy','Networking']);
});
