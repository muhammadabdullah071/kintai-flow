import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/DomainError';
import {
  initialRequestStatus,
  ShiftRequestType,
  transitionRequestStatus,
} from '../../domain/requests/stateMachine';
import {
  Clock,
  Hasher,
  IdGenerator,
  PaginatedResult,
  PaginationParams,
  RequestContext,
  UnitOfWork,
} from '../../domain/ports';
import { RepositoryHub, ShiftRequestRecord } from '../../domain/ports/repositories';
import { LocalDate } from '../../domain/value-objects/types';
import { NotificationDispatcher, ShiftService } from '../shifts/ShiftService';

export class RequestService {
  constructor(
    private readonly repos: RepositoryHub,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly hasher: Hasher,
    private readonly shifts: ShiftService,
    private readonly notifier?: NotificationDispatcher,
  ) {}

  async listRequests(
    ctx: RequestContext,
    params: PaginationParams & { status?: string; type?: string },
  ): Promise<PaginatedResult<ShiftRequestRecord>> {
    return this.repos.listShiftRequests(ctx.tenantId, {
      ...params,
      userId: ctx.role === 'STAFF' ? ctx.userId : undefined,
    });
  }

  async createRequest(
    ctx: RequestContext,
    input: {
      type: ShiftRequestType;
      targetUserId?: string | null;
      shiftId?: string | null;
      counterShiftId?: string | null;
      dates?: LocalDate[];
      reason?: string;
    },
  ): Promise<ShiftRequestRecord> {
    if (input.shiftId) {
      const sh = await this.repos.findShiftById(ctx.tenantId, input.shiftId);
      if (!sh) throw new NotFoundError();
    }

    const nowIso = this.clock.nowIso();
    const status = initialRequestStatus(input.type);
    const req: ShiftRequestRecord = {
      id: this.ids.uuid(),
      tenantId: ctx.tenantId,
      type: input.type,
      status,
      requesterId: ctx.userId,
      targetUserId: input.targetUserId ?? null,
      shiftId: input.shiftId ?? null,
      counterShiftId: input.counterShiftId ?? null,
      dates: input.dates ?? [],
      reason: input.reason ?? '',
      managerId: null,
      managerComment: null,
      decidedAt: null,
      expiresAt: new Date(this.clock.now().getTime() + 7 * 86400000).toISOString(),
      version: 1,
      createdAt: nowIso,
    };

    return this.uow.withTransaction(async () => {
      const created = await this.repos.createShiftRequest(req);
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'REQUEST_CREATE',
          entityType: 'shift_request',
          entityId: created.id,
          before: null,
          after: created,
          reason: created.reason || null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: nowIso,
        },
        this.hasher.sha256,
      );

      if (created.targetUserId) {
        await this.notifier?.notify({
          tenantId: ctx.tenantId,
          userId: created.targetUserId,
          type: 'REQUEST_RECEIVED',
          params: { requestId: created.id, type: created.type },
          entityType: 'shift_request',
          entityId: created.id,
        });
      }
      return created;
    });
  }

  async peerAccept(ctx: RequestContext, requestId: string): Promise<ShiftRequestRecord> {
    const existing = await this.repos.findShiftRequestById(ctx.tenantId, requestId);
    if (!existing) throw new NotFoundError();
    if (existing.targetUserId && existing.targetUserId !== ctx.userId) {
      throw new ForbiddenError();
    }

    const nextStatus = transitionRequestStatus(existing.type, existing.status, 'PEER_ACCEPT');
    const nowIso = this.clock.nowIso();

    return this.uow.withTransaction(async () => {
      const updated = await this.repos.updateShiftRequest(ctx.tenantId, requestId, existing.version, {
        status: nextStatus,
        targetUserId: existing.targetUserId ?? ctx.userId,
      });
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'REQUEST_PEER_ACCEPT',
          entityType: 'shift_request',
          entityId: requestId,
          before: { status: existing.status },
          after: { status: updated.status },
          reason: null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: nowIso,
        },
        this.hasher.sha256,
      );
      return updated;
    });
  }

  async approve(
    ctx: RequestContext,
    requestId: string,
    comment?: string,
  ): Promise<ShiftRequestRecord> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    const existing = await this.repos.findShiftRequestById(ctx.tenantId, requestId);
    if (!existing) throw new NotFoundError();

    const nextStatus = transitionRequestStatus(existing.type, existing.status, 'APPROVE');
    const nowIso = this.clock.nowIso();

    return this.uow.withTransaction(async () => {
      // Reassign shift on SWAP / GIVE_AWAY and validate compliance before committing
      if ((existing.type === 'SWAP' || existing.type === 'GIVE_AWAY') && existing.shiftId && existing.targetUserId) {
        const sh = await this.repos.findShiftById(ctx.tenantId, existing.shiftId);
        if (!sh) throw new NotFoundError();

        const updatedShift = await this.repos.updateShift(ctx.tenantId, sh.id, sh.version, {
          userId: existing.targetUserId,
        });

        const validation = await this.shifts.validateRange(
          ctx,
          sh.storeId,
          sh.startAt,
          sh.endAt,
          [updatedShift],
        );
        if (!validation.canPublish) {
          throw new ValidationError(
            'errors.swapCreatesViolation',
            'Approving this swap violates labor-law rules',
            { errors: validation.errors },
          );
        }
      }

      const updated = await this.repos.updateShiftRequest(ctx.tenantId, requestId, existing.version, {
        status: nextStatus,
        managerId: ctx.userId,
        managerComment: comment ?? null,
        decidedAt: nowIso,
      });

      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'REQUEST_APPROVE',
          entityType: 'shift_request',
          entityId: requestId,
          before: { status: existing.status },
          after: { status: updated.status },
          reason: comment ?? null,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: nowIso,
        },
        this.hasher.sha256,
      );

      await this.notifier?.notify({
        tenantId: ctx.tenantId,
        userId: existing.requesterId,
        type: 'REQUEST_APPROVED',
        params: { requestId, type: existing.type },
        entityType: 'shift_request',
        entityId: requestId,
      });

      return updated;
    });
  }

  async reject(ctx: RequestContext, requestId: string, comment: string): Promise<ShiftRequestRecord> {
    if (ctx.role === 'STAFF') throw new ForbiddenError();
    if (!comment || !comment.trim()) {
      throw new ValidationError('errors.commentRequired', 'Rejection comment is required');
    }
    const existing = await this.repos.findShiftRequestById(ctx.tenantId, requestId);
    if (!existing) throw new NotFoundError();
    const nextStatus = transitionRequestStatus(existing.type, existing.status, 'REJECT');
    const nowIso = this.clock.nowIso();

    return this.uow.withTransaction(async () => {
      const updated = await this.repos.updateShiftRequest(ctx.tenantId, requestId, existing.version, {
        status: nextStatus,
        managerId: ctx.userId,
        managerComment: comment,
        decidedAt: nowIso,
      });
      await this.repos.appendAuditLog(
        {
          id: this.ids.uuid(),
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: 'REQUEST_REJECT',
          entityType: 'shift_request',
          entityId: requestId,
          before: { status: existing.status },
          after: { status: updated.status },
          reason: comment,
          ip: ctx.ip ?? null,
          userAgent: ctx.userAgent ?? null,
          requestId: ctx.requestId,
          createdAt: nowIso,
        },
        this.hasher.sha256,
      );
      await this.notifier?.notify({
        tenantId: ctx.tenantId,
        userId: existing.requesterId,
        type: 'REQUEST_REJECTED',
        params: { requestId, comment },
        entityType: 'shift_request',
        entityId: requestId,
      });
      return updated;
    });
  }

  async cancel(ctx: RequestContext, requestId: string): Promise<ShiftRequestRecord> {
    const existing = await this.repos.findShiftRequestById(ctx.tenantId, requestId);
    if (!existing) throw new NotFoundError();
    if (existing.requesterId !== ctx.userId) throw new ForbiddenError();

    const nextStatus = transitionRequestStatus(existing.type, existing.status, 'CANCEL');
    return this.repos.updateShiftRequest(ctx.tenantId, requestId, existing.version, {
      status: nextStatus,
    });
  }
}
