import {defineConfig,devices} from '@playwright/test';
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
export default defineConfig({
 testDir:'./tests/e2e',fullyParallel:false,workers:1,timeout:60000,reporter:'list',
 use:{...devices['Desktop Chrome'],baseURL:'http://localhost:3100',viewport:{width:1440,height:1000},launchOptions:executablePath?{executablePath,args:['--no-sandbox','--single-process','--no-zygote','--disable-gpu']}:undefined,trace:'retain-on-failure'},
 webServer:[
  {command:'node tests/fixture-api.mjs',url:'http://127.0.0.1:5100/api/health',reuseExistingServer:false,timeout:30000},
  {command:process.env.E2E_PRODUCTION==='1'?'npm run start -- --hostname 127.0.0.1 --port 3100':'npm run dev -- --hostname 127.0.0.1 --port 3100',url:'http://127.0.0.1:3100',reuseExistingServer:false,timeout:120000,env:{API_BASE_URL:'http://127.0.0.1:5100',NEXTAUTH_URL:'http://localhost:3100',NEXTAUTH_SECRET:'integration-tests-only-secret-not-used-in-production'}}
 ]
});
