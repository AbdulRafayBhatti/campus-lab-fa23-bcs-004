import LoginForm from '@/components/LoginForm';
import {LockKeyhole,ArrowLeft} from 'lucide-react';
import Link from 'next/link';
export const metadata={title:'Sign in'};
export default async function Page({searchParams}:{searchParams:Promise<{callbackUrl?:string}>}){
 const {callbackUrl}=await searchParams;
 return <div className="wrap py-12 md:py-16"><div className="panel max-w-md mx-auto p-7 md:p-9"><Link href="/" className="flex items-center gap-2 text-sm text-brand font-bold mb-6"><ArrowLeft size={16}/> Home</Link><div className="bg-teal-50 text-brand w-14 h-14 rounded-2xl grid place-items-center"><LockKeyhole size={28}/></div><h1 className="page-title mt-5">Welcome back.</h1><p className="muted mt-1 mb-6">Sign in to your campus account.</p><LoginForm callbackUrl={callbackUrl}/><div className="border-t border-slate-200 mt-6 pt-5 text-xs text-slate-500"><p className="font-bold text-slate-700 mb-2">Exam demonstration accounts</p><p>Student: student1 · pass1234</p><p>Staff: staff1 · pass1234</p></div></div></div>;
}
