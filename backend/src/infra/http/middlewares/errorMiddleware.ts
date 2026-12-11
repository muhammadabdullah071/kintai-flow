import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { DomainError } from '../../../domain/errors/DomainError';

export function errorMiddleware(isProd: boolean) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const requestId = (req.headers['x-request-id'] as string) || 'req_unknown';

    if (err instanceof DomainError) {
      res.status(err.httpStatus).json({
        error: {
          code: err.code,
          messageKey: err.messageKey,
          message: err.message,
          details: err.details,
          requestId,
        },
      });
      return;
    }

    if (err instanceof ZodError) {
      res.status(422).json({
        error: {
          code: 'VALIDATION_FAILED',
          messageKey: 'errors.validationFailed',
          message: 'Request validation failed',
          details: {
            issues: err.issues.map((i) => ({
              path: i.path.join('.'),
              message: i.message,
            })),
          },
          requestId,
        },
      });
      return;
    }

    res.status(500).json({
      error: {
        code: 'INTERNAL',
        messageKey: 'errors.internal',
        message: isProd ? 'Internal server error' : err instanceof Error ? err.message : 'Unknown error',
        requestId,
      },
    });
  };
}
