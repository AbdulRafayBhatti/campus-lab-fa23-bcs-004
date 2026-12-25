import Link from 'next/link';
import {SearchX,ArrowLeft} from 'lucide-react';
export default function NotFound(){return <div className="wrap py-20 text-center"><div className="panel max-w-xl mx-auto p-10"><SearchX size={55} className="mx-auto text-brand mb-5"/><p className="eyebrow">404 · Not found</p><h1 className="page-title mt-2">Equipment not found</h1><p className="muted mt-4">This resource may have been removed or the link is incorrect.</p><Link href="/resources" className="btn btn-primary mt-6"><ArrowLeft size={17}/> Return to catalogue</Link></div></div>;}
