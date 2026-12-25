import {NextRequest,NextResponse} from 'next/server';
import {getToken} from 'next-auth/jwt';
import {correlationId,requestLogger} from './lib/logger';
export async function middleware(req:NextRequest){
  const id=correlationId(req.headers.get('x-correlation-id'));
  const log=requestLogger(id);
  const path=req.nextUrl.pathname;
  const headers=new Headers(req.headers);headers.set('x-correlation-id',id);
  log.info({method:req.method,path},'request.received');
  let response:NextResponse;
  if(path.startsWith('/dashboard')||path.startsWith('/staff')){
    const token=await getToken({req,secret:process.env.NEXTAUTH_SECRET});
    if(!token){
      const login=new URL('/login',req.url);login.searchParams.set('callbackUrl',path+req.nextUrl.search);
      response=NextResponse.redirect(login);
    }else if(path.startsWith('/staff')&&token.role!=='staff'){
      response=NextResponse.redirect(new URL('/dashboard?forbidden=1',req.url));
    }else if(path.startsWith('/dashboard')&&token.role==='staff'){
      response=NextResponse.redirect(new URL('/staff',req.url));
    }else response=NextResponse.next({request:{headers}});
  }else response=NextResponse.next({request:{headers}});
  response.headers.set('x-correlation-id',id);
  log.info({path,action:response.status>=300?'redirect':'pass'},'middleware.completed');
  return response;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico).*)'],runtime:'nodejs'};
