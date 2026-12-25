'use client';
import Link from 'next/link';
export default function ErrorPage({reset}:{error:Error;reset:()=>void}){return <div className="wrap py-16"><div role="alert" className="panel max-w-lg mx-auto p-8 text-center"><h1 className="page-title">Something went wrong</h1><p className="muted my-4">The service may be unavailable temporarily. Please try again.</p><button className="btn btn-primary" onClick={reset}>Try again</button> <Link href="/" className="btn btn-secondary">Home</Link></div></div>;}
