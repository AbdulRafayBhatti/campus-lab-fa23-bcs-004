import {NextRequest,NextResponse} from 'next/server';
import {route} from '@/lib/route';
import {baseUrl} from '@/lib/api';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
  return route(req,async id=>{
    let up=false;
    try{const response=await fetch(baseUrl()+'/api/health',{cache:'no-store',signal:AbortSignal.timeout(3000),headers:{'x-correlation-id':id}});up=response.ok;}catch{}
    return NextResponse.json({status:up?'ok':'degraded',uptime:process.uptime(),timestamp:new Date().toISOString(),dependencies:{api:up?'up':'down'}},{status:up?200:503});
  });
}
