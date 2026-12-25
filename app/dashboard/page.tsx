import {getServerSession} from 'next-auth';
import {redirect} from 'next/navigation';
import {authOptions} from '@/lib/auth';
import Dashboard from '@/components/Dashboard';
export const dynamic='force-dynamic';
export const metadata={title:'My loans'};
export default async function Page({searchParams}:{searchParams:Promise<{equipment?:string;forbidden?:string}>}){
 const session=await getServerSession(authOptions);if(!session)redirect('/login');if(session.user.role==='staff')redirect('/staff');
 const p=await searchParams;
 return <div className="wrap py-9 md:py-12"><p className="eyebrow">Student portal</p><h1 className="page-title mt-2">My equipment loans</h1><p className="muted mt-2">Welcome, {session.user.name}. Request equipment and keep track of your loans.</p><Dashboard userId={session.user.id} selected={typeof p.equipment==='string'?p.equipment:''} forbidden={p.forbidden==='1'}/></div>;
}
