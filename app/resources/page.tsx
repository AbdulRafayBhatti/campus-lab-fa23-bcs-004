import Link from 'next/link';
import {Search,ChevronLeft,ChevronRight,Boxes} from 'lucide-react';
import {getResources} from '@/lib/api';
import ResourceCard from '@/components/ResourceCard';
export const dynamic='force-dynamic';
export const metadata={title:'Equipment catalogue'};
export default async function Resources({searchParams}:{searchParams:Promise<{q?:string;page?:string}>}){
 const p=await searchParams;
 const q=typeof p.q==='string'?p.q.trim().slice(0,100):'';
 const page=Math.max(1,Math.min(10000,Number.parseInt(p.page||'1')||1));
 const url=(n:number)=>'/resources?'+new URLSearchParams({q,page:String(n)});
 const result=await getResources(page,6,q).catch(()=>null);
 return <div className="wrap py-9 md:py-12"><p className="eyebrow">Laboratory equipment</p><h1 className="page-title mt-2">Equipment catalogue</h1><p className="muted mt-2">Explore equipment available for your lab sessions and projects.</p>
  <form action="/resources" className="panel mt-7 p-4 flex flex-col sm:flex-row gap-3 items-stretch"><label className="flex-1 relative"><Search size={19} className="absolute top-3.5 left-3 text-slate-400"/><span className="sr-only">Search equipment</span><input name="q" defaultValue={q} placeholder="Search by name, description or category" className="input search-input"/></label><button className="btn btn-primary" type="submit">Search</button>{q&&<Link className="btn btn-secondary" href="/resources">Clear</Link>}</form>
  {!result?<div className="alert mt-6" role="alert">The equipment API is currently unavailable. <Link className="underline font-bold" href={url(page)}>Try again</Link>.</div>:<><div className="flex items-center justify-between my-6 gap-3"><p className="text-sm muted"><strong className="text-ink">{result.meta.total}</strong> equipment items {q&&<>matching “{q}”</>}</p><span className="text-sm muted">Page {page} of {Math.max(1,result.meta.totalPages)}</span></div>
  {result.data.length?<div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{result.data.map(r=><ResourceCard key={r.id} resource={r}/>)}</div>:<div className="panel p-14 text-center"><Boxes size={42} className="mx-auto text-slate-400 mb-3"/><h2 className="subheading">No equipment found</h2><p className="muted">Try another search or return to the catalogue.</p><Link href="/resources" className="btn btn-secondary mt-5">Clear search</Link></div>}
  <nav aria-label="Pagination" className="flex justify-center items-center gap-4 mt-7">{page>1?<Link href={url(page-1)} className="btn btn-secondary"><ChevronLeft size={16}/> Previous</Link>:<button className="btn btn-secondary" disabled><ChevronLeft size={16}/>Previous</button>}<strong className="text-sm">{page}</strong>{page<result.meta.totalPages?<Link href={url(page+1)} className="btn btn-secondary">Next <ChevronRight size={16}/></Link>:<button className="btn btn-secondary" disabled>Next <ChevronRight size={16}/></button>}</nav></>}
 </div>;
}
