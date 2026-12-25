import pino from 'pino';
const logger=pino({level:process.env.LOG_LEVEL||'info',base:undefined,redact:['password','accessToken','authorization','cookie']});
export function requestLogger(correlationId:string){return logger.child({correlationId});}
export function correlationId(value:string|null){return value && /^[A-Za-z0-9._:-]{1,100}$/.test(value)?value:crypto.randomUUID();}
