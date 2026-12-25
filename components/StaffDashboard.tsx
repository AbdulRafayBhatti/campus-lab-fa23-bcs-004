'use client';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {parseResponse} from '@/lib/errors';
import type {Loan,LoanStatus,Page} from '@/lib/types';
import LoanTable from './LoanTable';
import {useState} from 'react';
export default function StaffDashboard({userId}:{userId:string}){
 const qc=useQueryClient();const key=['staff-loans',userId];const [filter,setFilter]=useState('all');
 const query=useQuery({queryKey:key,queryFn:async()=>parseResponse<Page<Loan>>(await fetch('/api/staff/bookings'))});
 const mutation=useMutation({mutationFn:async({id,status}:{id:string;status:LoanStatus})=>parseResponse(await fetch('/api/bookings/'+encodeURIComponent(id)+'/status',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status})})),onSuccess:()=>{void qc.invalidateQueries({queryKey:key});void qc.invalidateQueries({queryKey:['resources']});}});
 const loans=query.data?.data||[];
 return <><div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-6">{(['pending','confirmed','completed','cancelled'] as const).map(status=><button key={status} className={'panel p-5 text-left '+(filter===status?'ring-2 ring-brand':'')} onClick={()=>setFilter(filter===status?'all':status)}><p className="muted capitalize text-sm">{status}</p><strong className="text-3xl">{loans.filter(l=>l.status===status).length}</strong></button>)}</div><section className="panel overflow-hidden"><div className="p-5 flex items-center justify-between"><div><h2 className="subheading">Loan requests</h2><p className="muted text-sm">Approve pending requests or mark returns complete.</p></div><select aria-label="Filter loans" className="border rounded-lg p-2" value={filter} onChange={e=>setFilter(e.target.value)}>{['all','pending','confirmed','completed','cancelled'].map(s=><option key={s} value={s}>{s==='all'?'All statuses':s}</option>)}</select></div>{mutation.isError&&<p className="alert m-4" role="alert">{mutation.error.message}</p>}{mutation.isSuccess&&<p className="bg-green-50 text-green-800 px-4 py-2 mx-4 rounded-lg" role="status">Loan status updated.</p>}{query.isPending?<p className="p-6 muted" role="status">Loading requests…</p>:query.isError?<div className="alert m-4" role="alert">{query.error.message} <button className="underline" onClick={()=>query.refetch()}>Retry</button></div>:<LoanTable staff loans={filter==='all'?loans:loans.filter(l=>l.status===filter)} updating={mutation.isPending} onUpdate={(id,status)=>mutation.mutate({id,status})}/>}</section></>;
}
