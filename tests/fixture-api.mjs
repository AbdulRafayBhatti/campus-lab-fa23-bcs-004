// Isolated, deterministic test double for browser tests. Never deploy this as the backend.
import http from 'node:http';
const resources=[
 ['oscilloscope','Digital Oscilloscope','Dual-channel 100 MHz oscilloscope','Electronics',6],
 ['arduino','Arduino Uno Kit','Arduino Uno R3 with sensors and jumper wires','Microcontrollers',20],
 ['raspberry','Raspberry Pi 4 (4GB)','Single-board computer with power supply','Microcontrollers',10],
 ['multimeter','Digital Multimeter','Auto-ranging handheld multimeter','Electronics',15],
 ['breadboard','Breadboard Set','Solderless breadboard with power module','Electronics',30],
 ['generator','Function Generator','Signal generator up to 10 MHz','Electronics',5],
 ['switch','Network Switch (24-port)','Managed gigabit switch for networking lab','Networking',4],
 ['solder','Soldering Station','Temperature-controlled soldering station','Tools',8],
].map(([id,name,description,category,total_quantity])=>({id,name,description,category,total_quantity,available_quantity:total_quantity,condition:'good',status:'active'}));
const users={student1:{id:'student-test',name:'Exam Student',role:'student'},staff1:{id:'staff-test',name:'Exam Staff',role:'staff'}};
const loans=[];let healthy=true;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');const path=url.pathname;
 res.setHeader('Content-Type','application/json');const send=(status,body)=>{res.statusCode=status;res.end(JSON.stringify(body));};const err=(status,message)=>send(status,{error:{message}});
 let body={};if(['POST','PATCH'].includes(req.method)){try{let s='';for await(const x of req)s+=x;body=JSON.parse(s||'{}');}catch{return err(422,'Invalid JSON');}}
 const role=req.headers.authorization==='Bearer test-student'?'student':req.headers.authorization==='Bearer test-staff'?'staff':null;
 const guard=required=>{if(!role){err(401,'Authentication required');return false;}if(role!==required){err(403,'Access denied');return false;}return true;};
 if(path==='/__test/health'&&req.method==='POST'){healthy=body.healthy;return send(200,{healthy});}
 if(path==='/api/health')return send(healthy?200:503,{status:healthy?'ok':'degraded'});
 if(path==='/api/v1/auth/login'&&req.method==='POST'){const user=users[body.username];return user&&body.password==='pass1234'?send(200,{accessToken:'test-'+user.role,user}):err(401,'Invalid username or password');}
 const paginated=(data)=>{const page=Math.max(1,Number(url.searchParams.get('page'))||1),limit=Number(url.searchParams.get('limit'))||100;return {data:data.slice((page-1)*limit,page*limit),meta:{page,limit,total:data.length,totalPages:Math.ceil(data.length/limit)}};};
 if(path==='/api/v1/resources'){const q=(url.searchParams.get('q')||'').toLowerCase();return send(200,paginated(resources.filter(x=>[x.name,x.description,x.category].join(' ').toLowerCase().includes(q))));}
 if(path.startsWith('/api/v1/resources/')){const item=resources.find(x=>x.id===path.split('/').pop());return item?send(200,{data:item}):err(404,'Equipment not found');}
 if(path==='/api/v1/bookings/mine')return guard('student')&&send(200,paginated(loans));
 if(path==='/api/v1/bookings'&&req.method==='GET')return guard('staff')&&send(200,paginated(loans));
 if(path==='/api/v1/bookings'&&req.method==='POST'){
  if(!guard('student'))return;await delay(1200);const r=resources.find(x=>x.id===body.equipment_id);
  if(!Number.isInteger(body.quantity)||body.quantity<1||!(new Date(body.expected_return_date)>new Date()))return err(422,'Validation failed');
  if(!r)return err(404,'Equipment not found');
  if(r.available_quantity<body.quantity)return err(409,`Not enough units left (requested ${body.quantity}, available ${r.available_quantity})`);
  r.available_quantity-=body.quantity;
  const loan={id:'loan-'+crypto.randomUUID(),equipment_id:r.id,equipment:{name:r.name},student:{name:'Exam Student'},quantity:body.quantity,expected_return_date:body.expected_return_date,status:'pending',created_at:new Date().toISOString()};
  loans.unshift(loan);return send(201,{data:loan});
 }
 if(path.endsWith('/status')&&req.method==='PATCH'){
  if(!guard('staff'))return;const l=loans.find(x=>x.id===path.split('/')[4]);if(!l)return err(404,'Loan not found');const allowed={pending:['confirmed','cancelled'],confirmed:['completed','cancelled'],completed:[],cancelled:[]};if(!allowed[l.status].includes(body.status))return err(409,'Invalid status transition');l.status=body.status;if(['completed','cancelled'].includes(l.status))resources.find(x=>x.id===l.equipment_id).available_quantity+=l.quantity;return send(200,{data:l});
 }
 err(404,'Route not found');
}).listen(Number(process.env.FIXTURE_PORT||5100),'127.0.0.1',()=>console.log('Isolated test fixture API ready'));
