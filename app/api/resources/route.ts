import {NextRequest,NextResponse} from 'next/server';
import {route,proxy} from '@/lib/route';
import type {Page,Resource} from '@/lib/types';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
 return route(req,async id=>{
  const first=await proxy<Page<Resource>>(req,id,'/api/v1/resources?limit=50&page=1');
  const data=[...first.data];
  for(let page=2;page<=first.meta.totalPages;page++){
   const result=await proxy<Page<Resource>>(req,id,'/api/v1/resources?limit=50&page='+page);data.push(...result.data);
  }
  return NextResponse.json({data,meta:{page:1,limit:data.length,total:first.meta.total,totalPages:1}});
 });
}
