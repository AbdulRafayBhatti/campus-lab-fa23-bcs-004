import type {Metadata} from 'next';
import Link from 'next/link';
import {Boxes,ShieldCheck} from 'lucide-react';
import Providers from '@/components/Providers';
import Navigation from '@/components/Navigation';
import './globals.css';
export const metadata:Metadata={title:{default:'CampusLab | Equipment loans',template:'%s | CampusLab'},description:'COMSATS Islamabad laboratory equipment catalogue and student loan management.'};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><Providers><div className="min-h-screen flex flex-col"><header className="site-header"><div className="wrap flex items-center justify-between py-3 gap-4"><Link href="/" className="logo"><span className="logo-mark"><Boxes size={23}/></span>CampusLab</Link><Navigation/></div></header><main className="flex-1">{children}</main><footer className="footer"><div className="wrap flex flex-col sm:flex-row items-center justify-between gap-2 py-5 text-sm"><div className="flex items-center gap-2 font-bold"><Boxes size={19} className="text-brand"/> CampusLab <span className="text-slate-400 font-normal">· CUI Islamabad</span></div><div className="text-slate-600 text-center">Abdul Rafay Muhammad <span className="text-teal-700 font-semibold">| FA23-BCS-004</span></div><Link className="flex items-center gap-1 text-slate-600" href="/api/health"><ShieldCheck size={16}/> API health</Link></div></footer></div></Providers></body></html>;
}
