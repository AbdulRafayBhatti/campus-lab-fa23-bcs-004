'use client';
import {useState,useEffect} from 'react';
import {signIn} from 'next-auth/react';
import {ArrowRight} from 'lucide-react';
export default function LoginForm({callbackUrl}:{callbackUrl?:string}){
 const [ready,setReady]=useState(false);useEffect(()=>setReady(true),[]);
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setError('');setBusy(true);
  const form=new FormData(e.currentTarget);
  const safe=callbackUrl?.startsWith('/')&&!callbackUrl.startsWith('//')&&!callbackUrl.includes('\\')?callbackUrl:'/dashboard';
  try{const result=await signIn('credentials',{username:form.get('username'),password:form.get('password'),redirect:false,callbackUrl:safe});if(result?.ok){window.location.assign(safe);}else setError('Invalid username or password, or the API is unavailable.');}catch{setError('Sign-in failed. Please retry.');}finally{setBusy(false);}
 }
 return <form method="post" onSubmit={submit} className="grid gap-4"><label className="field">Username<input name="username" autoComplete="username" placeholder="Enter username" required/></label><label className="field">Password<input name="password" type="password" autoComplete="current-password" placeholder="Enter password" required/></label>{error&&<p role="alert" className="alert">{error}</p>}<button type="submit" className="btn btn-primary w-full" disabled={busy||!ready}>{busy?'Signing in…':'Sign in'}<ArrowRight size={17}/></button></form>;
}
