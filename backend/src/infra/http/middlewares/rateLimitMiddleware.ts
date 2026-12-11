import { NextFunction, Request, Response } from 'express';
import { RateLimitedError } from '../../../domain/errors/DomainError';

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
  keyFn?: (req: Request) => string;
  enabled?: boolean;
}) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (options.enabled === false) {
      next();
      return;
    }
    const key = options.keyFn ? options.keyFn(req) : req.ip || 'unknown';
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || now >= bucket.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    bucket.count += 1;
    if (bucket.count > options.maxRequests) {
      next(new RateLimitedError());
      return;
    }
    next();
  };
}
