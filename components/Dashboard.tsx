'use client';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {parseResponse} from '@/lib/errors';
import type {Loan,NewLoan,Page,Resource} from '@/lib/types';
import BookingForm from './BookingForm';
import LoanTable from './LoanTable';
import {ClipboardList,Clock,CheckCircle2,RefreshCcw} from 'lucide-react';
export default function Dashboard({userId,selected,forbidden}:{userId:string;selected:string;forbidden:boolean}){
 const qc=useQueryClient();const key=['loans',userId] as const;
 const resources=useQuery({queryKey:['resources'],queryFn:async()=>parseResponse<Page<Resource>>(await fetch('/api/resources'))});
 const query=useQuery({queryKey:key,queryFn:async()=>parseResponse<Page<Loan>>(await fetch('/api/bookings/mine'))});
 const mutation=useMutation({
  mutationFn:async(body:NewLoan)=>parseResponse<{data:Loan}>(await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})),
  onMutate:async input=>{
   await qc.cancelQueries({queryKey:key});
   const previous=qc.getQueryData<Page<Loan>>(key);
   const optimistic:Loan={...input,id:'optimistic-'+crypto.randomUUID(),status:'pending',created_at:new Date().toISOString(),equipment:{name:resources.data?.data.find(r=>r.id===input.equipment_id)?.name||input.equipment_id},optimistic:true};
   qc.setQueryData<Page<Loan>>(key,old=>({data:[optimistic,...(old?.data||[])],meta:{page:1,limit:old?.meta.limit||100,total:(old?.meta.total||0)+1,totalPages:old?.meta.totalPages||1}}));
   return {previous,id:optimistic.id};
  },
  onError:(_err,_variables,context)=>{if(context?.previous)qc.setQueryData(key,context.previous);else qc.removeQueries({queryKey:key,exact:true});},
  onSuccess:(response,_variables,context)=>qc.setQueryData<Page<Loan>>(key,old=>old?{...old,data:old.data.map(l=>l.id===context?.id?response.data:l)}:old),
  onSettled:()=>{void qc.invalidateQueries({queryKey:key});void qc.invalidateQueries({queryKey:['resources']});}
 });
 const loans=query.data?.data||[];
 return <><div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-6">{[[ClipboardList,'Total loans',query.data?.meta.total||0],[Clock,'Pending',loans.filter(l=>l.status==='pending').length],[CheckCircle2,'Confirmed',loans.filter(l=>l.status==='confirmed').length]].map(([Icon,label,value],i)=>{const Symbol=Icon as typeof ClipboardList;return <div className="quick-stat" key={i}><div className="bg-teal-50 text-brand p-3 rounded-xl"><Symbol size={22}/></div><div><p className="muted text-sm">{String(label)}</p><strong className="text-2xl">{String(value)}</strong></div></div>})}</div>{forbidden&&<p className="alert mb-5" role="alert">Only staff members can access the staff portal.</p>}
 <div className="grid lg:grid-cols-[350px_1fr] gap-5 items-start"><section className="panel p-6"><h2 className="subheading mb-1">New loan request</h2><p className="muted text-sm mb-5">Choose an item and expected return date.</p>{resources.isPending?<p role="status" className="muted">Loading equipment…</p>:resources.isError?<div className="alert" role="alert">Could not load equipment. <button className="underline" onClick={()=>resources.refetch()}>Retry</button></div>:<BookingForm resources={resources.data.data} selected={selected} onSubmit={body=>mutation.mutate(body)} busy={mutation.isPending||query.isPending||query.isError} apiError={mutation.isError?mutation.error.message:''} success={mutation.isSuccess?'Loan request created successfully.':''}/>}</section><section className="panel overflow-hidden"><div className="p-5 flex items-center justify-between gap-2"><div><h2 className="subheading">My loans</h2><p className="muted text-sm">Track all of your borrowing requests.</p></div><button className="btn btn-secondary" aria-label="Refresh loans" onClick={()=>query.refetch()}><RefreshCcw size={16}/></button></div>{query.isPending?<p role="status" className="p-7 muted">Loading your loans…</p>:query.isError?<div role="alert" className="alert m-4">{query.error.message} <button className="underline" onClick={()=>query.refetch()}>Try again</button></div>:<LoanTable loans={loans}/>}</section></div></>;
}
