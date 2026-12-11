export interface AuditCanonicalInput {
  tenantId: string;
  seq: number;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  createdAtIso: string;
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortDeep);
  }
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      sorted[key] = sortDeep(obj[key]);
    }
    return sorted;
  }
  return value;
}

/**
 * Produces deterministic canonical JSON with recursively sorted keys for audit hashing.
 */
export function canonicalAuditJson(row: AuditCanonicalInput): string {
  const payload = {
    action: row.action,
    actorId: row.actorId,
    after: row.after ?? null,
    before: row.before ?? null,
    createdAtIso: row.createdAtIso,
    entityId: row.entityId,
    entityType: row.entityType,
    reason: row.reason ?? null,
    seq: row.seq,
    tenantId: row.tenantId,
  };
  return JSON.stringify(sortDeep(payload));
}

export interface AuditChainRow extends AuditCanonicalInput {
  prevHash: string;
  hash: string;
}

export interface AuditVerifyResult {
  intact: boolean;
  checkedCount: number;
  brokenSeq: number | null;
  expectedHash?: string;
  actualHash?: string;
}

export function verifyAuditChainRows(
  tenantId: string,
  rows: AuditChainRow[],
  sha256: (input: string) => string,
): AuditVerifyResult {
  const sorted = [...rows].sort((a, b) => a.seq - b.seq);
  let expectedPrev = sha256(tenantId);

  for (let i = 0; i < sorted.length; i++) {
    const row = sorted[i];
    const expectedSeq = i + 1;
    if (row.seq !== expectedSeq || row.prevHash !== expectedPrev) {
      return {
        intact: false,
        checkedCount: i,
        brokenSeq: row.seq,
        expectedHash: expectedPrev,
        actualHash: row.prevHash,
      };
    }
    const expectedHash = sha256(`${expectedPrev}${canonicalAuditJson(row)}`);
    if (row.hash !== expectedHash) {
      return {
        intact: false,
        checkedCount: i,
        brokenSeq: row.seq,
        expectedHash,
        actualHash: row.hash,
      };
    }
    expectedPrev = expectedHash;
  }

  return {
    intact: true,
    checkedCount: sorted.length,
    brokenSeq: null,
  };
}
