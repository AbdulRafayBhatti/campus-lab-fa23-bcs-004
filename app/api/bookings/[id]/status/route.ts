import {NextRequest,NextResponse} from 'next/server';
import {route,proxy} from '@/lib/route';
import {ApiError} from '@/lib/errors';
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
  return route(req,async cid=>{
    const {id}=await params;
    const body=await req.json().catch(()=>{throw new ApiError(422,'Invalid JSON body.');});
    return NextResponse.json(await proxy(req,cid,'/api/v1/bookings/'+encodeURIComponent(id)+'/status','staff','PATCH',body));
  });
}
