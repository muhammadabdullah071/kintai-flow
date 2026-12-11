import crypto from 'crypto';
import {
  canonicalAuditJson,
  verifyAuditChainRows,
  AuditChainRow,
} from '../../../src/domain/audit/hashChain';
import {
  eraOf,
  formatJapanesePostalCode,
  normalizeInput,
  toHiragana,
  toKatakana,
} from '../../../src/domain/labor/eraAndNormalize';
import { transitionClockState } from '../../../src/domain/attendance/stateMachine';
import { initialRequestStatus, transitionRequestStatus } from '../../../src/domain/requests/stateMachine';
import { InvalidTransitionError } from '../../../src/domain/errors/DomainError';

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

describe('Era conversion, NFKC normalization, Audit hash chain & State machines', () => {
  it('converts Reiwa, Heisei, Showa era boundaries accurately', () => {
    expect(eraOf('2019-04-30').formattedJa).toBe('平成31年4月30日');
    expect(eraOf('2019-05-01').formattedJa).toBe('令和元年5月1日');
    expect(eraOf('2026-12-09').formattedWithWeekdayJa).toBe('令和8年12月9日(水)');
    expect(eraOf('1989-01-07').formattedJa).toBe('昭和64年1月7日');
    expect(eraOf('1989-01-08').formattedJa).toBe('平成元年1月8日');
  });

  it('normalizes NFKC full-width inputs and kana', () => {
    expect(normalizeInput('  ＡＢＣ　１２３  ｶﾀｶﾅ ')).toBe('ABC 123 カタカナ');
    expect(toHiragana('サトウ ケン')).toBe('さとう けん');
    expect(toKatakana('さとう けん')).toBe('サトウ ケン');
    expect(formatJapanesePostalCode('１５００００２')).toBe('150-0002');
  });

  it('verifies intact SHA-256 audit chain and catches tampering', () => {
    const tenantId = 'tenant-1';
    const h0 = sha256(tenantId);
    const r1Base = {
      tenantId,
      seq: 1,
      actorId: 'u1',
      action: 'SHIFT_CREATE',
      entityType: 'shift',
      entityId: 'sh1',
      before: null,
      after: { status: 'DRAFT' },
      reason: null,
      createdAtIso: '2026-12-01T00:00:00Z',
    };
    const h1 = sha256(`${h0}${canonicalAuditJson(r1Base)}`);
    const row1: AuditChainRow = { ...r1Base, prevHash: h0, hash: h1 };

    const r2Base = {
      tenantId,
      seq: 2,
      actorId: 'u1',
      action: 'SHIFT_PUBLISH',
      entityType: 'shift',
      entityId: 'sh1',
      before: { status: 'DRAFT' },
      after: { status: 'PUBLISHED' },
      reason: 'Ready',
      createdAtIso: '2026-12-01T01:00:00Z',
    };
    const h2 = sha256(`${h1}${canonicalAuditJson(r2Base)}`);
    const row2: AuditChainRow = { ...r2Base, prevHash: h1, hash: h2 };

    expect(verifyAuditChainRows(tenantId, [row1, row2], sha256)).toEqual({
      intact: true,
      checkedCount: 2,
      brokenSeq: null,
    });

    const tampered = [row1, { ...row2, reason: 'Tampered' }];
    const fail = verifyAuditChainRows(tenantId, tampered, sha256);
    expect(fail.intact).toBe(false);
    expect(fail.brokenSeq).toBe(2);
  });

  it('enforces clock and shift-request state machines', () => {
    expect(transitionClockState('IDLE', 'CLOCK_IN')).toBe('WORKING');
    expect(transitionClockState('WORKING', 'BREAK_START')).toBe('ON_BREAK');
    expect(transitionClockState('ON_BREAK', 'BREAK_END')).toBe('WORKING');
    expect(transitionClockState('WORKING', 'CLOCK_OUT')).toBe('DONE');
    expect(() => transitionClockState('IDLE', 'CLOCK_OUT')).toThrow(InvalidTransitionError);

    expect(initialRequestStatus('SWAP')).toBe('PENDING_PEER');
    expect(transitionRequestStatus('SWAP', 'PENDING_PEER', 'PEER_ACCEPT')).toBe('PENDING_MANAGER');
    expect(transitionRequestStatus('SWAP', 'PENDING_MANAGER', 'APPROVE')).toBe('APPROVED');
    expect(() => transitionRequestStatus('SWAP', 'PENDING_PEER', 'APPROVE')).toThrow(InvalidTransitionError);
  });
});
