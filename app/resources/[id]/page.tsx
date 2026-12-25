import {notFound} from 'next/navigation';
import Link from 'next/link';
import {ArrowLeft,CalendarPlus,CheckCircle2} from 'lucide-react';
import {getResource} from '@/lib/api';
import {ApiError} from '@/lib/errors';
import {EquipmentIcon} from '@/components/EquipmentIcon';
export const revalidate=60;
export const dynamicParams=true;
export async function generateStaticParams(){return [];}
export default async function Detail({params}:{params:Promise<{id:string}>}){
 const {id}=await params;let resource;
 try{resource=(await getResource(id)).data;}catch(e){if(e instanceof ApiError&&e.status===404)notFound();throw e;}
 const r=resource;const available=r.status==='active'&&r.available_quantity>0;
 return <div className="wrap py-9 md:py-12"><Link href="/resources" className="inline-flex items-center gap-2 text-sm font-semibold text-brand"><ArrowLeft size={16}/> Back to catalogue</Link><div className="grid md:grid-cols-[.9fr_1.1fr] gap-7 mt-6"><div className="panel equip-art min-h-[310px] h-full rounded-2xl"><EquipmentIcon name={r.name} category={r.category} size={146}/></div><div className="panel p-6 md:p-8"><span className={'badge '+(available?'green':'amber')}>{available?'Available for loan':'Currently unavailable'}</span><p className="eyebrow mt-5">{r.category}</p><h1 className="page-title mt-2">{r.name}</h1><p className="muted mt-3">{r.description}</p><div className="grid grid-cols-2 gap-3 my-6"><div className="rounded-xl bg-slate-50 p-4"><p className="muted text-sm">Available units</p><strong className="text-3xl">{r.available_quantity}<span className="text-base muted"> / {r.total_quantity}</span></strong></div><div className="rounded-xl bg-slate-50 p-4"><p className="muted text-sm">Condition</p><strong className="text-xl capitalize">{r.condition}</strong></div></div><Link aria-disabled={!available} href={'/dashboard?equipment='+encodeURIComponent(r.id)} className="btn btn-primary w-full"><CalendarPlus size={19}/> Request a loan</Link><p className="muted text-xs mt-3 flex gap-2"><CheckCircle2 size={16}/> Stock is verified again when you submit a loan request.</p></div></div></div>;
}
