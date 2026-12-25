'use client';
import Link from 'next/link';
import {useSession,signOut} from 'next-auth/react';
import {useQueryClient} from '@tanstack/react-query';
import {LogIn,LogOut,UserRound} from 'lucide-react';
export default function Navigation(){
 const {data:session,status}=useSession();const qc=useQueryClient();
 return <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-3 flex-wrap">
  <Link href="/resources" className="navlink">Equipment</Link>
  {session?.user?.role==='staff'?<Link href="/staff" className="navlink">Staff panel</Link>:<Link href="/dashboard" className="navlink">My loans</Link>}
  {session?<><span className="hidden md:flex items-center gap-1 text-sm text-slate-600"><UserRound size={16}/>{session.user.name}</span><button onClick={()=>{qc.clear();void signOut({callbackUrl:'/'});}} className="btn btn-secondary"><LogOut size={16}/> Sign out</button></>:status!=='loading'?<Link href="/login" className="btn btn-primary"><LogIn size={16}/> Sign in</Link>:null}
 </nav>;
}
