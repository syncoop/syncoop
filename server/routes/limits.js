import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import config from '../config.js';

/** Account of a token which is not checked yet: only to count its attempts. */
export const getSubject = (token) => (typeof token === 'string' ? String(jwt.decode(token)?._id) : 'none');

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
