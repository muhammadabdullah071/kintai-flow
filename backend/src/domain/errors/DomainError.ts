export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'DOUBLE_BOOKING'
  | 'INVALID_TRANSITION'
  | 'PERIOD_LOCKED'
  | 'RATE_LIMITED'
  | 'RETRY_LATER'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL';

export class DomainError extends Error {
  public readonly code: ErrorCode;
  public readonly messageKey: string;
  public readonly httpStatus: number;
  public readonly details?: Record<string, unknown>;

  constructor(params: {
    code: ErrorCode;
    messageKey: string;
    message: string;
    httpStatus: number;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = this.constructor.name;
    this.code = params.code;
    this.messageKey = params.messageKey;
    this.httpStatus = params.httpStatus;
    this.details = params.details;
  }
}

export class ValidationError extends DomainError {
  constructor(messageKey: string, message: string, details?: Record<string, unknown>) {
    super({ code: 'VALIDATION_FAILED', messageKey, message, httpStatus: 422, details });
  }
}

export class UnauthenticatedError extends DomainError {
  constructor(messageKey = 'errors.unauthenticated', message = 'Authentication required') {
    super({ code: 'UNAUTHENTICATED', messageKey, message, httpStatus: 401 });
  }
}

export class ForbiddenError extends DomainError {
  constructor(messageKey = 'errors.forbidden', message = 'Insufficient permissions') {
    super({ code: 'FORBIDDEN', messageKey, message, httpStatus: 403 });
  }
}

export class NotFoundError extends DomainError {
  constructor(messageKey = 'errors.notFound', message = 'Resource not found') {
    super({ code: 'NOT_FOUND', messageKey, message, httpStatus: 404 });
  }
}

export class ConflictError extends DomainError {
  constructor(messageKey: string, message: string, details?: Record<string, unknown>) {
    super({ code: 'CONFLICT', messageKey, message, httpStatus: 409, details });
  }
}

export class DoubleBookingError extends DomainError {
  constructor(conflictingShiftId: string, details?: Record<string, unknown>) {
    super({
      code: 'DOUBLE_BOOKING',
      messageKey: 'errors.doubleBooking',
      message: 'Employee already has a shift in that time range',
      httpStatus: 409,
      details: { conflictingShiftId, ...details },
    });
  }
}

export class InvalidTransitionError extends DomainError {
  constructor(fromState: string, action: string) {
    super({
      code: 'INVALID_TRANSITION',
      messageKey: 'errors.invalidTransition',
      message: `Cannot perform ${action} from state ${fromState}`,
      httpStatus: 409,
      details: { fromState, action },
    });
  }
}

export class PeriodLockedError extends DomainError {
  constructor(periodId: string) {
    super({
      code: 'PERIOD_LOCKED',
      messageKey: 'errors.periodLocked',
      message: 'Payroll period is locked',
      httpStatus: 423,
      details: { periodId },
    });
  }
}

export class RateLimitedError extends DomainError {
  constructor(messageKey = 'errors.rateLimited', message = 'Too many requests') {
    super({ code: 'RATE_LIMITED', messageKey, message, httpStatus: 429 });
  }
}

export class ServiceUnavailableError extends DomainError {
  constructor(messageKey = 'errors.internal', message = 'Service temporarily unavailable') {
    super({ code: 'SERVICE_UNAVAILABLE', messageKey, message, httpStatus: 503 });
  }
}
