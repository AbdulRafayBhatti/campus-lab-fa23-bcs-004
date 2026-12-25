import {NextRequest,NextResponse} from 'next/server';
import {getToken} from 'next-auth/jwt';
import {correlationId,requestLogger} from './logger';
import {ApiError} from './errors';
import {upstream} from './api';
import type {Role} from './types';

export async function route(req:NextRequest,action:(id:string)=>Promise<NextResponse>){
  const id=correlationId(req.headers.get('x-correlation-id'));
  const log=requestLogger(id);
  const start=Date.now();
  log.info({method:req.method,path:req.nextUrl.pathname},'handler.started');
  let res:NextResponse;
  try{res=await action(id);}
  catch(error){const status=error instanceof ApiError?error.status:500;
    const message=error instanceof ApiError?error.message:'Internal server error';
    log.warn({status},'handler.failed');res=NextResponse.json({error:{message}},{status});
  }
  res.headers.set('x-correlation-id',id);
  log.info({status:res.status,durationMs:Date.now()-start},'handler.finished');
  return res;
}
export async function proxy<T>(req:NextRequest,id:string,path:string,role?:Role,method='GET',body?:unknown){
  const token=role?await getToken({req,secret:process.env.NEXTAUTH_SECRET}):null;
  if(role&&!token?.accessToken)throw new ApiError(401,'Sign in to continue.');
  if(role&&token?.role!==role)throw new ApiError(403,'You do not have permission to perform this action.');
  return upstream<T>(path,{method,cache:'no-store',headers:{'x-correlation-id':id,...(token?{Authorization:'Bearer '+token.accessToken}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
}
