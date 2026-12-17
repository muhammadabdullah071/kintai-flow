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

  private async listUsersInScope(tenantId: string, storeIds: string[]) {
    const all: Awaited<ReturnType<RepositoryHub['listUsers']>>['data'] = [];
    for (let page = 1; ; page++) {
      const res = await this.repos.listUsers(tenantId, { page, pageSize: 100, storeIds });
      all.push(...res.data);
      if (res.data.length < 100 || all.length >= res.meta.total) break;
    }
    return all;
  }

  private async notifyPendingApproval(
    ctx: RequestContext,
    request: ShiftRequestRecord,
    requesterId: string,
  ): Promise<void> {
    if (!this.notifier) return;
    const requester = await this.repos.findUserById(ctx.tenantId, requesterId);
    if (!requester) return;
    const recipients = new Map<string, string>();
    const scoped = await this.listUsersInScope(ctx.tenantId, requester.storeIds);
    for (const u of scoped) {
      if (u.status !== 'ACTIVE' || u.id === ctx.userId) continue;
      if (u.role === 'MANAGER' || u.role === 'OWNER') recipients.set(u.id, u.role);
    }
    const owners = await this.repos.listUsers(ctx.tenantId, {
      page: 1,
      pageSize: 100,
      role: 'OWNER',
      status: 'ACTIVE',
    });
    for (const u of owners.data) {
      if (u.id !== ctx.userId) recipients.set(u.id, u.role);
    }
    for (const userId of recipients.keys()) {
      await this.notifier.notify({
        tenantId: ctx.tenantId,
        userId,
        type: 'REQUEST_PENDING_APPROVAL',
        params: { requestId: request.id, type: request.type, requesterName: `${requester.nameSei} ${requester.nameMei}` },
        entityType: 'shift_request',
        entityId: request.id,
      });
    }
  }

  async listRequests(
    ctx: RequestContext,
    params: PaginationParams & { status?: string; type?: string },
  ): Promise<PaginatedResult<ShiftRequestRecord>> {
    if (ctx.role === 'STAFF') {
      return this.repos.listShiftRequests(ctx.tenantId, { ...params, userId: ctx.userId });
    }
    if (ctx.role === 'MANAGER') {
      const users = await this.listUsersInScope(ctx.tenantId, ctx.storeIds);
      return this.repos.listShiftRequests(ctx.tenantId, {
        ...params,
        userIds: users.map((u) => u.id),
      });
    }
    return this.repos.listShiftRequests(ctx.tenantId, { ...params, userId: undefined });
  }

  private async assertManagerCanDecide(ctx: RequestContext, req: ShiftRequestRecord): Promise<void> {
    if (ctx.role !== 'MANAGER') return;
    if (req.shiftId) {
      const sh = await this.repos.findShiftById(ctx.tenantId, req.shiftId);
      if (sh) {
        if (!ctx.storeIds.includes(sh.storeId)) {
          throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
        }
        return;
      }
    }
    const requester = await this.repos.findUserById(ctx.tenantId, req.requesterId);
    if (!requester || !requester.storeIds.some((id) => ctx.storeIds.includes(id))) {
      throw new ForbiddenError('errors.storeNotAssigned', 'You are not assigned to this store');
    }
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
    const reason = (input.reason ?? '').trim();
    const dates = Array.from(new Set(input.dates ?? []));
    if (!reason) {
      throw new ValidationError('errors.reasonRequired', 'Reason is required');
    }
    for (const d of dates) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`))) {
        throw new ValidationError('errors.invalidDate', 'Invalid date format (expected YYYY-MM-DD)', { date: d });
      }
    }

    if (input.type === 'TIME_OFF' || input.type === 'PAID_LEAVE' || input.type === 'CORRECTION') {
      if (dates.length === 0) {
        throw new ValidationError('errors.datesRequired', 'At least one date is required for this request');
      }
    }

    let shift: Awaited<ReturnType<RepositoryHub['findShiftById']>> | null = null;
    if (input.shiftId) {
      shift = await this.repos.findShiftById(ctx.tenantId, input.shiftId);
      if (!shift) throw new NotFoundError('errors.shiftNotFound', 'Shift not found');
    }

    if (input.type === 'SWAP' || input.type === 'GIVE_AWAY') {
      if (!input.shiftId || !shift) {
        throw new ValidationError('errors.shiftRequired', 'shiftId is required for swap or give-away requests');
      }
      if (shift.userId !== ctx.userId) {
        throw new ForbiddenError('errors.notYourShift', 'You can only request changes to your own shifts');
      }
      if (shift.status === 'CANCELLED' || shift.status === 'LOCKED') {
        throw new ValidationError('errors.shiftNotRequestable', 'This shift cannot be swapped or given away');
      }
    }

    let targetUser: Awaited<ReturnType<RepositoryHub['findUserById']>> | null = null;
    if (input.targetUserId) {
      targetUser = await this.repos.findUserById(ctx.tenantId, input.targetUserId);
      if (!targetUser) throw new NotFoundError('errors.employeeNotFound', 'Target employee not found');
    }
    if (input.type === 'SWAP') {
      if (!input.targetUserId || !targetUser) {
        throw new ValidationError('errors.targetRequired', 'targetUserId is required for swap requests');
      }
      if (targetUser.id === ctx.userId) {
        throw new ValidationError('errors.cannotSwapWithSelf', 'You cannot swap a shift with yourself');
      }
      if (targetUser.status !== 'ACTIVE') {
        throw new ValidationError('errors.targetInactive', 'Target employee is not active');
      }
      if (shift && !targetUser.storeIds.includes(shift.storeId)) {
        throw new ValidationError('errors.targetNotInStore', 'Target employee is not assigned to this shift store');
      }
    } else if (targetUser && targetUser.id === ctx.userId) {
      throw new ValidationError('errors.cannotTargetSelf', 'You cannot target yourself');
    }
    if (input.counterShiftId) {
      const counter = await this.repos.findShiftById(ctx.tenantId, input.counterShiftId);
      if (!counter) throw new NotFoundError('errors.shiftNotFound', 'Counter shift not found');
      if (input.targetUserId && counter.userId !== input.targetUserId) {
        throw new ValidationError('errors.invalidCounterShift', 'Counter shift must belong to the target employee');
      }
    }

    if (input.shiftId) {
      const existingRequests = await this.repos.listShiftRequests(ctx.tenantId, {
        page: 1,
        pageSize: 100,
        userId: ctx.userId,
      });
      const dup = existingRequests.data.find(
        (r) =>
          r.shiftId === input.shiftId &&
          r.type === input.type &&
          (r.status === 'PENDING_MANAGER' || r.status === 'PENDING_PEER'),
      );
      if (dup) {
        throw new ValidationError('errors.duplicateRequest', 'A pending request already exists for this shift');
      }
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
      dates,
      reason,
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
      if (created.status === 'PENDING_MANAGER') {
        await this.notifyPendingApproval(ctx, created, created.requesterId);
      }
      return created;
    });
  }

  async peerAccept(ctx: RequestContext, requestId: string): Promise<ShiftRequestRecord> {
    const existing = await this.repos.findShiftRequestById(ctx.tenantId, requestId);
    if (!existing) throw new NotFoundError();
    if (existing.requesterId === ctx.userId) {
      throw new ForbiddenError('errors.cannotAcceptOwn', 'You cannot accept your own request');
    }
    if (existing.targetUserId && existing.targetUserId !== ctx.userId) {
      throw new ForbiddenError();
    }
    if ((existing.type === 'SWAP' || existing.type === 'GIVE_AWAY') && existing.shiftId) {
      const shift = await this.repos.findShiftById(ctx.tenantId, existing.shiftId);
      if (!shift) throw new NotFoundError('errors.shiftNotFound', 'Shift not found');
      if (shift.status === 'CANCELLED' || shift.status === 'LOCKED') {
        throw new ValidationError('errors.shiftNotRequestable', 'This shift cannot be swapped or given away');
      }
      if (shift.userId !== existing.requesterId) {
        throw new ValidationError('errors.shiftChanged', 'The shift has changed since this request was created');
      }
      const acceptor = await this.repos.findUserById(ctx.tenantId, ctx.userId);
      if (!acceptor || acceptor.status !== 'ACTIVE' || !acceptor.storeIds.includes(shift.storeId)) {
        throw new ForbiddenError('errors.targetNotInStore', 'You are not assigned to this shift store');
      }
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
      if (updated.status === 'PENDING_MANAGER') {
        await this.notifyPendingApproval(ctx, updated, updated.requesterId);
      }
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
    await this.assertManagerCanDecide(ctx, existing);

    const nextStatus = transitionRequestStatus(existing.type, existing.status, 'APPROVE');
    const nowIso = this.clock.nowIso();

    return this.uow.withTransaction(async () => {
      // Reassign shift on SWAP / GIVE_AWAY and validate compliance before committing
      if ((existing.type === 'SWAP' || existing.type === 'GIVE_AWAY') && existing.shiftId && existing.targetUserId) {
        const sh = await this.repos.findShiftById(ctx.tenantId, existing.shiftId);
        if (!sh) throw new NotFoundError();
        if (sh.status === 'CANCELLED' || sh.status === 'LOCKED') {
          throw new ValidationError('errors.shiftNotRequestable', 'This shift cannot be swapped or given away');
        }
        if (sh.userId !== existing.requesterId) {
          throw new ValidationError('errors.shiftChanged', 'The shift has changed since this request was created');
        }
        const targetUser = await this.repos.findUserById(ctx.tenantId, existing.targetUserId);
        if (!targetUser || targetUser.status !== 'ACTIVE' || !targetUser.storeIds.includes(sh.storeId)) {
          throw new ValidationError('errors.targetNotInStore', 'Target employee is not assigned to this shift store');
        }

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
    await this.assertManagerCanDecide(ctx, existing);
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
