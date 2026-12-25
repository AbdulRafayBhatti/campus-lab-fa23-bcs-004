import Link from 'next/link';
import {ArrowUpRight} from 'lucide-react';
import type {Resource} from '@/lib/types';
import {EquipmentIcon} from './EquipmentIcon';
export default function ResourceCard({resource:r}:{resource:Resource}){
 const available=r.status==='active'&&r.available_quantity>0;
 const ratio=r.total_quantity?Math.max(0,Math.min(100,100*r.available_quantity/r.total_quantity)):0;
 return <article className="panel resource-card"><div className="equip-art"><EquipmentIcon category={r.category} name={r.name}/><span className={'absolute left-3 top-3 z-[2] badge '+(available?'green':'amber')}>{available?'Available':'Unavailable'}</span></div><div className="flex flex-col flex-1 p-5"><p className="text-xs font-bold text-teal-700 uppercase tracking-wider">{r.category}</p><h2 className="text-xl font-extrabold tracking-tight mt-1">{r.name}</h2><p className="text-sm muted mt-2 line-clamp-2">{r.description||'Campus laboratory equipment.'}</p><div className="mt-auto pt-5"><div className="flex items-center justify-between text-sm mb-2"><span className="muted">Availability</span><strong>{r.available_quantity} / {r.total_quantity} units</strong></div><div className="progress"><span style={{width:ratio+'%'}}/></div><Link href={'/resources/'+encodeURIComponent(r.id)} className="btn btn-secondary mt-4 w-full justify-between">View details <ArrowUpRight size={17}/></Link></div></div></article>;
}
