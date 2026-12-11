import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import {
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
} from '../../../domain/errors/DomainError';
import { Role } from '../../../domain/value-objects/types';
import { requestContextStore } from '../../persistence/RequestContextStore';
import { verifyAccessToken } from '../../security/jwt';

export function authMiddleware(jwtAccessSecret: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
    const rawToken = header?.startsWith('Bearer ') ? header.slice(7) : queryToken;

    if (!rawToken) {
      next(new UnauthenticatedError());
      return;
    }

    try {
      const payload = verifyAccessToken(rawToken, jwtAccessSecret);
      const requestId = (req.headers['x-request-id'] as string) || `req_${crypto.randomUUID()}`;
      requestContextStore.run(
        {
          tenantId: payload.tenantId,
          userId: payload.sub,
          role: payload.role,
          storeIds: payload.storeIds,
          requestId,
          ip: req.ip,
          userAgent: req.headers['user-agent'],
        },
        () => next(),
      );
    } catch {
      next(new UnauthenticatedError('errors.invalidToken', 'Invalid or expired access token'));
    }
  };
}

export function requireRole(...allowedRoles: Role[]) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    const ctx = requestContextStore.require();
    if (!allowedRoles.includes(ctx.role)) {
      next(new ForbiddenError('errors.forbidden', 'Role not permitted for this action'));
      return;
    }
    next();
  };
}

export function requireStoreAccess(
  resolveStoreId: (req: Request) => string | undefined,
  storeExistsInTenant?: (tenantId: string, storeId: string) => Promise<boolean>,
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const ctx = requestContextStore.require();
      const storeId = resolveStoreId(req);
      if (!storeId) {
        next();
        return;
      }
      if (storeExistsInTenant) {
        const exists = await storeExistsInTenant(ctx.tenantId, storeId);
        if (!exists) {
          next(new NotFoundError('errors.notFound', 'Store not found'));
          return;
        }
      }
      if (ctx.role !== 'OWNER' && !ctx.storeIds.includes(storeId)) {
        next(new ForbiddenError('errors.storeAccessDenied', 'No access to this store'));
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
