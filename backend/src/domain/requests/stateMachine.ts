import { InvalidTransitionError } from '../errors/DomainError';

export type ShiftRequestType = 'SWAP' | 'GIVE_AWAY' | 'TIME_OFF' | 'PAID_LEAVE' | 'CORRECTION';
export type ShiftRequestStatus =
  | 'PENDING_PEER'
  | 'PENDING_MANAGER'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export type ShiftRequestAction = 'PEER_ACCEPT' | 'APPROVE' | 'REJECT' | 'CANCEL' | 'EXPIRE';

export function initialRequestStatus(type: ShiftRequestType): ShiftRequestStatus {
  if (type === 'SWAP' || type === 'GIVE_AWAY') {
    return 'PENDING_PEER';
  }
  return 'PENDING_MANAGER';
}

export function transitionRequestStatus(
  type: ShiftRequestType,
  current: ShiftRequestStatus,
  action: ShiftRequestAction,
): ShiftRequestStatus {
  if (action === 'PEER_ACCEPT') {
    if ((type === 'SWAP' || type === 'GIVE_AWAY') && current === 'PENDING_PEER') {
      return 'PENDING_MANAGER';
    }
    throw new InvalidTransitionError(current, action);
  }

  if (action === 'APPROVE') {
    if (current === 'PENDING_MANAGER') {
      return 'APPROVED';
    }
    throw new InvalidTransitionError(current, action);
  }

  if (action === 'REJECT') {
    if (current === 'PENDING_MANAGER' || current === 'PENDING_PEER') {
      return 'REJECTED';
    }
    throw new InvalidTransitionError(current, action);
  }

  if (action === 'CANCEL') {
    if (current === 'PENDING_PEER' || current === 'PENDING_MANAGER') {
      return 'CANCELLED';
    }
    throw new InvalidTransitionError(current, action);
  }

  if (action === 'EXPIRE') {
    if (current === 'PENDING_PEER' || current === 'PENDING_MANAGER') {
      return 'EXPIRED';
    }
    throw new InvalidTransitionError(current, action);
  }

  throw new InvalidTransitionError(current, action);
}
