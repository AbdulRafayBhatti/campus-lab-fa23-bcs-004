export class ApiError extends Error {
  constructor(public status:number, message:string){super(message);this.name='ApiError'}
}
export async function parseResponse<T>(res:Response):Promise<T>{
  const body=await res.json().catch(()=>null);
  if(!res.ok) throw new ApiError(res.status,body?.error?.message || body?.message || 'The service could not complete your request.');
  return body as T;
}
