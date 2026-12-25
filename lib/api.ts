import 'server-only';
import {ApiError,parseResponse} from './errors';
import type {Resource,Page} from './types';
export function baseUrl(){
  const url=process.env.API_BASE_URL;
  if(!url) throw new ApiError(503,'API_BASE_URL is not configured.');
  return url.replace(/\/$/,'');
}
export async function upstream<T>(path:string,init:RequestInit & {next?:{revalidate:number}}={}):Promise<T>{
  let response;
  try { response=await fetch(baseUrl()+path,{...init,headers:{Accept:'application/json',...init.headers},signal:AbortSignal.timeout(8000)}); }
  catch(error){if(error instanceof ApiError) throw error;throw new ApiError(503,'The equipment API is temporarily unavailable. Please retry.');}
  return parseResponse<T>(response);
}
export function getResources(page=1,limit=6,q=''){
  return upstream<Page<Resource>>('/api/v1/resources?'+new URLSearchParams({page:String(page),limit:String(limit),q}),{cache:'no-store'});
}
export function getResource(id:string){
  return upstream<{data:Resource}>('/api/v1/resources/'+encodeURIComponent(id),{next:{revalidate:60}});
}
