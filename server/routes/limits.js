import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import config from '../config.js';

/** Who the attempts are counted for. The account of a challenge is only used when this server made it: anybody else could block this account. */
export const getSubject = (token, address) => {
  try {
    return [String(jwt.verify(token, config.tokenSecret, { algorithms: ['HS256'] })._id)];
  } catch {
    return ['unknown', ipKeyGenerator(address)];
  }
};

/**
 * Limit the attempts, by address and by the values of the key. They are counted for all the addresses together when it is `shared`, and only
 * when they failed with `failures`. The counters are in memory: there is only one server.
 */
export function createLimiter({ minutes, limit, key, shared = false, failures = false, enabled = config.limitAttempts }) {
  return rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    skip: () => !enabled,
    skipSuccessfulRequests: failures,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    validate: { trustProxy: false, xForwardedForHeader: false },
    keyGenerator: (req) => createHash('sha256').update(JSON.stringify([shared ? '' : ipKeyGenerator(req.ip), ...key(req)])).digest('hex'),
    handler: (req, res) => res.status(429).json({ message: 'Too many attempts, try again later.', code: 'too_many_attempts' })
  });
}
