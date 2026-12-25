import type {NextAuthOptions} from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import {upstream} from './api';
import type {Role} from './types';
export const authOptions:NextAuthOptions={
  providers:[CredentialsProvider({
    name:'Campus account',credentials:{username:{label:'Username',type:'text'},password:{label:'Password',type:'password'}},
    async authorize(credentials,req){
      if(!credentials?.username||!credentials.password)return null;
      try{
        const result=await upstream<{accessToken:string;user:{id:string;name:string;role:Role}}>('/api/v1/auth/login',{
          method:'POST',headers:{'Content-Type':'application/json',...(typeof req.headers?.['x-correlation-id']==='string'?{'x-correlation-id':req.headers['x-correlation-id']}:{})},body:JSON.stringify({username:credentials.username,password:credentials.password}),cache:'no-store'
        });
        if(!result.accessToken||!['student','staff'].includes(result.user.role))return null;
        return {...result.user,accessToken:result.accessToken};
      }catch{return null;}
    }
  })],
  session:{strategy:'jwt',maxAge:60*60*8},
  pages:{signIn:'/login'},
  callbacks:{
    jwt({token,user}){if(user){token.role=user.role;token.userId=user.id;token.accessToken=user.accessToken;}return token;},
    session({session,token}){if(session.user){session.user.role=token.role!;session.user.id=token.userId!;}return session;}
  },
  secret:process.env.NEXTAUTH_SECRET,
};
