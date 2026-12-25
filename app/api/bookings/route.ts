import {NextRequest,NextResponse} from 'next/server';
import {route,proxy} from '@/lib/route';
import {ApiError} from '@/lib/errors';
export async function POST(req:NextRequest){
  return route(req,async id=>{
    const body=await req.json().catch(()=>{throw new ApiError(422,'Invalid JSON body.');});
    return NextResponse.json(await proxy(req,id,'/api/v1/bookings','student','POST',body),{status:201});
  });
}
