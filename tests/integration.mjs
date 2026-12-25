// Supertest fallback permitted by Q3. Requests go through real Next.js Route Handlers,
// NextAuth and middleware; only the external API is a deterministic test double.
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import request from 'supertest';
const fixtureURL='http://127.0.0.1:5100',frontURL='http://127.0.0.1:3100';
const children=[];let logs='';
function start(command,args,env={}){
 const p=spawn(command,args,{env:{...process.env,...env},stdio:['ignore','pipe','pipe'],shell:false});
 children.push(p);p.stdout.on('data',d=>{logs+=d.toString()});p.stderr.on('data',d=>{logs+=d.toString()});
 return p;
}
async function wait(url){for(let i=0;i<100;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(1500)});if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw new Error('Server did not become ready: '+url);}
async function login(username){
 const agent=request.agent(frontURL);
 const csrf=await agent.get('/api/auth/csrf').expect(200);
 await agent.post('/api/auth/callback/credentials').type('form').send({csrfToken:csrf.body.csrfToken,username,password:'pass1234',callbackUrl:frontURL+'/dashboard',json:'true'}).expect(200);
 const session=await agent.get('/api/auth/session').expect(200);
 assert.equal(session.body.user.role,username==='student1'?'student':'staff');
 return agent;
}
try{
 start(process.execPath,['tests/fixture-api.mjs']);
 await wait(fixtureURL+'/api/health');
 start(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port','3100'],{API_BASE_URL:fixtureURL,NEXTAUTH_URL:frontURL,NEXTAUTH_SECRET:'integration-tests-only-secret-not-used-in-production'});
 await wait(frontURL);
 const http=request(frontURL);
 await http.get('/api/bookings/mine').expect(401);console.log('PASS Route Handler: unauthenticated /api/bookings/mine returns 401');
 const student=await login('student1');
 await student.get('/api/bookings/mine').expect(200);console.log('PASS Route Handler: authenticated student returns 200');
 await student.get('/api/staff/bookings').expect(403);
 const future=new Date(Date.now()+7*86400000).toISOString();
 const loan=await student.post('/api/bookings').send({equipment_id:'arduino',quantity:2,expected_return_date:future}).expect(201);
 const listed=await student.get('/api/bookings/mine').expect(200);assert.ok(listed.body.data.some(x=>x.id===loan.body.data.id));
 const conflict=await student.post('/api/bookings').send({equipment_id:'arduino',quantity:999,expected_return_date:future}).expect(409);
 assert.match(conflict.body.error.message,/Not enough units left/);console.log('PASS Loan creation: 201, listed, 409 conflict and original error message');
 await student.post('/api/bookings').send({equipment_id:'arduino',quantity:0,expected_return_date:future}).expect(422);
 const staff=await login('staff1');
 await staff.get('/api/staff/bookings').expect(200);
 await staff.patch('/api/bookings/'+loan.body.data.id+'/status').send({status:'confirmed'}).expect(200);
 await staff.patch('/api/bookings/'+loan.body.data.id+'/status').send({status:'pending'}).expect(409);
 console.log('PASS Server-side roles and forward-only status transitions');
 const apiHealth=await http.get('/api/health').set('x-correlation-id','exam-FA23-BCS-004').expect(200);
 assert.equal(apiHealth.headers['x-correlation-id'],'exam-FA23-BCS-004');assert.equal(apiHealth.body.dependencies.api,'up');
 await request(fixtureURL).post('/__test/health').send({healthy:false}).expect(200);
 await http.get('/api/health').expect(503);
 await request(fixtureURL).post('/__test/health').send({healthy:true}).expect(200);
 console.log('PASS Health: 200/503 and correlation-ID response header');
 const curl=spawn('curl',['-sS','-i','-H','x-correlation-id: exam-FA23-BCS-004',frontURL+'/api/health'],{stdio:['ignore','pipe','pipe']});
 let curlOutput='';curl.stdout.on('data',d=>curlOutput+=d);await new Promise((resolve,reject)=>{curl.on('close',code=>code===0?resolve():reject(new Error('curl failed')));curl.on('error',reject)});
 await new Promise(r=>setTimeout(r,500));
 const logLines=logs.split('\n').filter(l=>l.includes('"correlationId":"exam-FA23-BCS-004"'));
 assert.ok(logLines.length>=2);
 mkdirSync('evidence',{recursive:true});
 writeFileSync('evidence/logs.txt','Local integration test against the isolated upstream API fixture.\n\n$ curl -i -H "x-correlation-id: exam-FA23-BCS-004" '+frontURL+'/api/health\n'+curlOutput+'\n\nStructured Pino output (matching correlation ID):\n'+logLines.slice(-4).join('\n')+'\n');
 console.log('PASS Correlation evidence: actual curl request and matching Pino log lines');
 const res=await http.get('/resources/does-not-exist');assert.match(res.text,/Equipment not found/);console.log('PASS Unknown resource renders custom 404');
 console.log('Supertest integration checks passed (isolated upstream fixture).');
}catch(e){console.error(e);console.error(logs.slice(-14000));process.exitCode=1;}
finally{for(const p of children.reverse())p.kill('SIGTERM');}
