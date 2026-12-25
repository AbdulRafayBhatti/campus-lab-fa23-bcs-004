const pino = require('pino');
const { randomUUID } = require('node:crypto');
const log = pino({ level: process.env.LOG_LEVEL || 'info', base: undefined, redact: ['password','accessToken','authorization','cookie'] });
module.exports = (req, res, next) => {
  const supplied = req.get('x-correlation-id');
  const correlationId = supplied && /^[A-Za-z0-9._:-]{1,100}$/.test(supplied) ? supplied : randomUUID();
  res.set('x-correlation-id', correlationId);
  req.log = log.child({ correlationId });
  const start = Date.now();
  req.log.info({ method: req.method, path: req.path }, 'api.request.started');
  res.on('finish', () => req.log.info({ status: res.statusCode, durationMs: Date.now() - start }, 'api.request.finished'));
  next();
};
