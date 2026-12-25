import {NextRequest,NextResponse} from 'next/server';
import {route,proxy} from '@/lib/route';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){return route(req,async id=>NextResponse.json(await proxy(req,id,'/api/v1/bookings/mine?limit=100','student')));}
