import { InvalidTransitionError } from '../errors/DomainError';

export type ClockState = 'IDLE' | 'WORKING' | 'ON_BREAK' | 'DONE';
export type ClockActionType = 'CLOCK_IN' | 'BREAK_START' | 'BREAK_END' | 'CLOCK_OUT';

export function transitionClockState(current: ClockState, action: ClockActionType): ClockState {
  switch (action) {
    case 'CLOCK_IN':
      if (current === 'IDLE') return 'WORKING';
      throw new InvalidTransitionError(current, action);
    case 'BREAK_START':
      if (current === 'WORKING') return 'ON_BREAK';
      throw new InvalidTransitionError(current, action);
    case 'BREAK_END':
      if (current === 'ON_BREAK') return 'WORKING';
      throw new InvalidTransitionError(current, action);
    case 'CLOCK_OUT':
      if (current === 'WORKING' || current === 'ON_BREAK') return 'DONE';
      throw new InvalidTransitionError(current, action);
  }
}
