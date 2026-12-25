// Lightweight per-process login/register limiter: 30 attempts per IP per 15 minutes.
const buckets=new Map();
module.exports=(req,res,next)=>{
 const now=Date.now(),key=req.ip||req.socket.remoteAddress||'unknown',windowMs=15*60*1000;
 let b=buckets.get(key);
 if(!b||now-b.start>=windowMs){b={start:now,count:0};buckets.set(key,b);}
 b.count+=1;res.set('RateLimit-Limit','30');res.set('RateLimit-Remaining',String(Math.max(0,30-b.count)));
 if(b.count>30)return res.status(429).json({message:'Too many authentication attempts. Please try again later.'});
 next();
};
