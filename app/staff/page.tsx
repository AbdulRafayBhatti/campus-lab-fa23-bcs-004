import {getServerSession} from 'next-auth';
import {redirect} from 'next/navigation';
import {authOptions} from '@/lib/auth';
import StaffDashboard from '@/components/StaffDashboard';
export const dynamic='force-dynamic';
export const metadata={title:'Staff portal'};
export default async function Page(){
 const session=await getServerSession(authOptions);if(!session)redirect('/login?callbackUrl=/staff');if(session.user.role!=='staff')redirect('/dashboard?forbidden=1');
 return <div className="wrap py-9 md:py-12"><p className="eyebrow">Staff portal</p><h1 className="page-title mt-2">Loan management</h1><p className="muted mt-2">Welcome, {session.user.name}. Review student requests and manage their progress.</p><StaffDashboard userId={session.user.id}/></div>;
}
