'use client';
import {SessionProvider} from 'next-auth/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {useState,type ReactNode} from 'react';
export default function Providers({children}:{children:ReactNode}){
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{staleTime:15000,retry:1},mutations:{retry:0}}}));
 return <SessionProvider><QueryClientProvider client={client}>{children}</QueryClientProvider></SessionProvider>;
}
