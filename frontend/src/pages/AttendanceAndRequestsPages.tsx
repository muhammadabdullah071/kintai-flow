import { ColumnDef } from '@tanstack/react-table';
import { ClipboardCheck, FileText } from 'lucide-react';
import { DateTime } from 'luxon';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../app/store';
import { DataTable } from '../components/ui/DataTable';
import { PageHeader } from '../components/ui/PageHeader';
import {
  formatJstDate,
  formatJstDateTimeLocal,
  formatJstTime,
  jstDateTimeLocalToIso,
} from '../lib/date';
import { apiFetch, getApiError } from '../lib/http';

interface AttendanceRow {
  id: string;
  businessDate: string;
  clockInAt: string;
  clockOutAt: string | null;
  netMinutes: number;
  nightMinutes: number;
  otMinutes: number;
  flags: string[];
  status: string;
}

export function AttendancePage() {
  const { t } = useTranslation();
  const user = useAppSelector((s) => s.auth.user);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<AttendanceRow | null>(null);
  const [reasonCode, setReasonCode] = useState('FORGOT_CLOCK');
  const [reasonText, setReasonText] = useState('');
  const [clockInLocal, setClockInLocal] = useState('');
  const [clockOutLocal, setClockOutLocal] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; ok: boolean } | null>(null);

  const describeError = useCallback(
    (err: unknown) => {
      const apiErr = getApiError(err);
      return apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network');
    },
    [t],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ data: AttendanceRow[]; meta: { total: number } }>(
        `/attendance?page=${page}&pageSize=15`,
      );
      setRows(res.data);
      setTotal(res.meta.total);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load().catch((err) => setBanner({ text: describeError(err), ok: false }));
  }, [load, describeError]);

  const openEdit = (row: AttendanceRow) => {
    setEditing(row);
    setReasonCode('FORGOT_CLOCK');
    setReasonText('');
    setClockInLocal(formatJstDateTimeLocal(row.clockInAt));
    setClockOutLocal(row.clockOutAt ? formatJstDateTimeLocal(row.clockOutAt) : '');
    setEditError(null);
    setBanner(null);
  };

  const saveEdit = async () => {
    if (!editing) return;
    const clockInIso = jstDateTimeLocalToIso(clockInLocal);
    const clockOutIso = clockOutLocal ? jstDateTimeLocalToIso(clockOutLocal) : null;
    if (!clockInIso || (clockOutLocal && !clockOutIso)) {
      setEditError(t('errors.invalidRange'));
      return;
    }
    setEditError(null);
    try {
      await apiFetch(`/attendance/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          clockInAt: clockInIso,
          ...(clockOutIso ? { clockOutAt: clockOutIso } : {}),
          reasonCode,
          reasonText,
        }),
      });
      setEditing(null);
      setBanner({ text: t('attendance.updated'), ok: true });
      await load();
    } catch (err) {
      setEditError(describeError(err));
    }
  };

  const approve = async (row: AttendanceRow) => {
    setBanner(null);
    try {
      await apiFetch(`/attendance/${row.id}/approve`, { method: 'POST' });
      setBanner({ text: t('attendance.approved'), ok: true });
      await load();
    } catch (err) {
      setBanner({ text: describeError(err), ok: false });
    }
  };

  const columns: ColumnDef<AttendanceRow, unknown>[] = [
    { accessorKey: 'businessDate', header: t('attendance.date') },
    {
      id: 'inOut',
      header: t('attendance.inOut'),
      cell: ({ row }) => (
        <span className="font-mono">
          {formatJstTime(row.original.clockInAt)} –{' '}
          {row.original.clockOutAt ? formatJstTime(row.original.clockOutAt) : t('attendance.open')}
        </span>
      ),
    },
    {
      accessorKey: 'netMinutes',
      header: t('attendance.netMin'),
      cell: ({ row }) => <span className="font-mono">{row.original.netMinutes}m</span>,
    },
    {
      accessorKey: 'otMinutes',
      header: t('attendance.otMin'),
      cell: ({ row }) => <span className="font-mono">{row.original.otMinutes}m</span>,
    },
    {
      accessorKey: 'flags',
      header: t('attendance.flags'),
      cell: ({ row }) =>
        row.original.flags.length > 0 ? (
          <span className="px-2 py-0.5 rounded-full text-xs bg-[var(--yamabuki-tint)] text-[var(--warn-text)] border border-[var(--yamabuki)]/25 font-semibold">
            {row.original.flags.join(', ')}
          </span>
        ) : (
          '—'
        ),
    },
    { accessorKey: 'status', header: t('common.status') },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: ({ row }) =>
        user?.role !== 'STAFF' ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openEdit(row.original);
              }}
              className="text-xs font-semibold text-[var(--ai)] hover:underline cursor-pointer"
            >
              {t('attendance.edit')}
            </button>
            {row.original.status !== 'APPROVED' && row.original.status !== 'LOCKED' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  approve(row.original);
                }}
                className="text-xs text-[var(--matcha)] font-bold hover:underline cursor-pointer"
              >
                {t('common.approve')}
              </button>
            )}
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader icon={ClipboardCheck} title={t('nav.attendance')} />
      {banner && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold border ${
            banner.ok
              ? 'bg-[var(--ai-tint)] border-[var(--ai)]/15 text-[var(--ai)]'
              : 'bg-[var(--kurenai-tint)] border-[var(--kurenai)]/20 text-[var(--kurenai)]'
          }`}
        >
          {banner.text}
        </div>
      )}
      <DataTable
        data={rows}
        columns={columns}
        total={total}
        page={page}
        pageSize={15}
        loading={loading}
        onPageChange={setPage}
      />

      {editing && (
        <div
          className="kf-fade-in fixed inset-0 bg-[#0F1B26]/45 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-md kf-card p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-extrabold text-sm">{t('attendance.editTitle')}</h2>
            <label className="block text-xs space-y-1.5">
              <span className="text-[var(--sumi-soft)] font-semibold">{t('attendance.clockInJst')}</span>
              <input
                type="datetime-local"
                value={clockInLocal}
                onChange={(e) => setClockInLocal(e.target.value)}
                className="kf-input px-3 py-2.5 text-xs"
              />
            </label>
            <label className="block text-xs space-y-1.5">
              <span className="text-[var(--sumi-soft)] font-semibold">{t('attendance.clockOutJst')}</span>
              <input
                type="datetime-local"
                value={clockOutLocal}
                onChange={(e) => setClockOutLocal(e.target.value)}
                className="kf-input px-3 py-2.5 text-xs"
              />
            </label>
            <select
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value)}
              className="kf-input px-3 py-2.5 text-xs cursor-pointer"
            >
              <option value="FORGOT_CLOCK">{t('attendance.reasons.FORGOT_CLOCK')}</option>
              <option value="DEVICE_PROBLEM">{t('attendance.reasons.DEVICE_PROBLEM')}</option>
              <option value="BREAK_ADJUSTMENT">{t('attendance.reasons.BREAK_ADJUSTMENT')}</option>
              <option value="OTHER">{t('attendance.reasons.OTHER')}</option>
            </select>
            <input
              placeholder={t('attendance.explanationPlaceholder')}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              className="kf-input px-3 py-2.5 text-xs"
            />
            {editError && (
              <div role="alert" className="p-2.5 rounded-xl bg-[var(--kurenai-tint)] border border-[var(--kurenai)]/20 text-[var(--kurenai)] text-xs font-semibold">
                {editError}
              </div>
            )}
            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="kf-btn-soft px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={!reasonText.trim() || !clockInLocal}
                onClick={saveEdit}
                className="kf-btn-primary px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface RequestRow {
  id: string;
  type: string;
  status: string;
  requesterId: string;
  targetUserId: string | null;
  shiftId: string | null;
  reason: string;
  dates: string[];
  managerComment: string | null;
  createdAt: string;
}

interface MyShiftItem {
  id: string;
  storeId: string;
  startAt: string;
  endAt: string;
  status: string;
}

interface DirectoryUser {
  id: string;
  employeeNo: string;
  nameSei: string;
  nameMei: string;
  romaji?: string;
  storeIds: string[];
}

function statusTone(status: string) {
  if (status.includes('APPROVED') || status === 'ACCEPTED') {
    return 'bg-[var(--matcha-tint)] text-[var(--success-text)] border-[var(--matcha)]/25';
  }
  if (status.includes('REJECTED') || status.includes('CANCEL')) {
    return 'bg-[var(--kurenai-tint)] text-[var(--kurenai)] border-[var(--kurenai)]/20';
  }
  return 'bg-[var(--yamabuki-tint)] text-[var(--warn-text)] border-[var(--yamabuki)]/25';
}

export function RequestsPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const user = useAppSelector((s) => s.auth.user);
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [reason, setReason] = useState('');
  const [reqType, setReqType] = useState<'TIME_OFF' | 'PAID_LEAVE' | 'SWAP' | 'GIVE_AWAY'>('TIME_OFF');
  const [reqDate, setReqDate] = useState(() =>
    DateTime.now().setZone('Asia/Tokyo').plus({ days: 3 }).toFormat('yyyy-MM-dd'),
  );
  const [myShifts, setMyShifts] = useState<MyShiftItem[]>([]);
  const [shiftId, setShiftId] = useState('');
  const [directory, setDirectory] = useState<DirectoryUser[]>([]);
  const [targetUserId, setTargetUserId] = useState('');
  const [banner, setBanner] = useState<{ text: string; ok: boolean } | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const describeError = useCallback(
    (err: unknown) => {
      const apiErr = getApiError(err);
      return apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network');
    },
    [t],
  );

  const load = useCallback(async () => {
    const res = await apiFetch<{ data: RequestRow[]; meta: { total: number } }>(
      `/requests?page=${page}&pageSize=15`,
    );
    setRows(res.data);
    setTotal(res.meta.total);
  }, [page]);

  useEffect(() => {
    load().catch((err) => setBanner({ text: describeError(err), ok: false }));
  }, [load, describeError]);

  useEffect(() => {
    if (user?.role !== 'STAFF') return;
    apiFetch<{ data: { shifts: MyShiftItem[] } }>('/my-shifts')
      .then((r) => setMyShifts(r.data.shifts.filter((s) => s.status !== 'CANCELLED')))
      .catch(() => {});
    apiFetch<{ data: DirectoryUser[] }>('/directory/users')
      .then((r) => setDirectory(r.data))
      .catch(() => {});
  }, [user?.role]);

  const selectedShift = myShifts.find((s) => s.id === shiftId);
  const swapTargets = selectedShift
    ? directory.filter((u) => u.storeIds.includes(selectedShift.storeId))
    : directory;

  const submitRequest = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const body: Record<string, unknown> = { type: reqType, reason: reason.trim() };
      if (reqType === 'TIME_OFF' || reqType === 'PAID_LEAVE') body.dates = [reqDate];
      if (reqType === 'SWAP' || reqType === 'GIVE_AWAY') body.shiftId = shiftId;
      if (reqType === 'SWAP') body.targetUserId = targetUserId;
      await apiFetch('/requests', { method: 'POST', body: JSON.stringify(body) });
      setReason('');
      setShiftId('');
      setTargetUserId('');
      setBanner({ text: t('requests.submitted'), ok: true });
      await load();
    } catch (err) {
      setBanner({ text: describeError(err), ok: false });
    }
  };

  const decide = async (id: string, action: 'approve' | 'reject', comment?: string) => {
    setBanner(null);
    setBusyId(id);
    try {
      await apiFetch(`/requests/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ ...(comment ? { comment } : {}) }),
      });
      setRejectingId(null);
      setRejectComment('');
      await load();
    } catch (err) {
      setBanner({ text: describeError(err), ok: false });
    } finally {
      setBusyId(null);
    }
  };

  const peerAccept = async (id: string) => {
    setBanner(null);
    setBusyId(id);
    try {
      await apiFetch(`/requests/${id}/accept`, { method: 'POST' });
      setBanner({ text: t('requests.accepted'), ok: true });
      await load();
    } catch (err) {
      setBanner({ text: describeError(err), ok: false });
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (id: string) => {
    setBanner(null);
    setBusyId(id);
    try {
      await apiFetch(`/requests/${id}/cancel`, { method: 'POST' });
      await load();
    } catch (err) {
      setBanner({ text: describeError(err), ok: false });
    } finally {
      setBusyId(null);
    }
  };

  const isManager = user?.role === 'OWNER' || user?.role === 'MANAGER';

  const columns: ColumnDef<RequestRow, unknown>[] = [
    {
      accessorKey: 'type',
      header: t('requests.columns.type'),
      cell: ({ row }) => (
        <span className="text-xs font-semibold">
          {t(`requests.types.${row.original.type}`, { defaultValue: row.original.type })}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: t('common.status'),
      cell: ({ row }) => (
        <div>
          <span className={`inline-block px-2.5 py-0.5 rounded-full border font-bold text-[11px] ${statusTone(row.original.status)}`}>
            {t(`requests.statuses.${row.original.status}`, { defaultValue: row.original.status })}
          </span>
          {row.original.managerComment && (
            <div className="text-[11px] text-[var(--sumi-soft)] mt-1">{row.original.managerComment}</div>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'dates',
      header: t('requests.columns.dates'),
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.dates.join(', ') || '—'}</span>,
    },
    { accessorKey: 'reason', header: t('requests.columns.reason') },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: ({ row }) => {
        const req = row.original;
        const busy = busyId === req.id;
        const pending = req.status === 'PENDING_MANAGER' || req.status === 'PENDING_PEER';

        if (isManager && req.status === 'PENDING_MANAGER') {
          return (
            <div className="space-y-1">
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide(req.id, 'approve')}
                  className="px-2.5 py-1 rounded-lg bg-[var(--matcha)] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  {t('common.approve')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setRejectingId(rejectingId === req.id ? null : req.id);
                    setRejectComment('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--kurenai)] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  {t('common.reject')}
                </button>
              </div>
              {rejectingId === req.id && (
                <div className="flex gap-1">
                  <input
                    placeholder={t('requests.rejectCommentPlaceholder')}
                    value={rejectComment}
                    onChange={(e) => setRejectComment(e.target.value)}
                    className="kf-input px-2 py-1 text-xs w-40"
                  />
                  <button
                    type="button"
                    disabled={busy || !rejectComment.trim()}
                    onClick={() => decide(req.id, 'reject', rejectComment.trim())}
                    className="px-2 py-1 rounded-lg bg-[var(--kurenai)] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {t('requests.ok')}
                  </button>
                </div>
              )}
            </div>
          );
        }

        if (!isManager && req.requesterId === user?.id && pending) {
          return (
            <button
              type="button"
              disabled={busy}
              onClick={() => cancel(req.id)}
              className="kf-btn-soft px-2.5 py-1 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              {t('requests.cancel')}
            </button>
          );
        }

        if (
          !isManager &&
          req.requesterId !== user?.id &&
          req.status === 'PENDING_PEER' &&
          (req.targetUserId === user?.id || req.targetUserId === null)
        ) {
          return (
            <button
              type="button"
              disabled={busy}
              onClick={() => peerAccept(req.id)}
              className="kf-btn-primary px-2.5 py-1 rounded-lg text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              {t('requests.accept')}
            </button>
          );
        }

        return null;
      },
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader icon={FileText} title={t('nav.requests')} tone="shu" />

      {banner && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold border ${
            banner.ok
              ? 'bg-[var(--ai-tint)] border-[var(--ai)]/15 text-[var(--ai)]'
              : 'bg-[var(--kurenai-tint)] border-[var(--kurenai)]/20 text-[var(--kurenai)]'
          }`}
        >
          {banner.text}
        </div>
      )}

      {user?.role === 'STAFF' && (
        <form
          onSubmit={submitRequest}
          className="kf-card p-4 sm:p-5 flex flex-wrap gap-2.5 items-center"
        >
          <select
            value={reqType}
            onChange={(e) => {
              setReqType(e.target.value as typeof reqType);
              setShiftId('');
              setTargetUserId('');
            }}
            className="kf-input px-3 py-2.5 text-xs w-auto cursor-pointer"
          >
            <option value="TIME_OFF">{t('requestsForm.timeOff')}</option>
            <option value="PAID_LEAVE">{t('requestsForm.paidLeave')}</option>
            <option value="SWAP">{t('requestsForm.swap')}</option>
            <option value="GIVE_AWAY">{t('requests.types.GIVE_AWAY')}</option>
          </select>
          {(reqType === 'TIME_OFF' || reqType === 'PAID_LEAVE') && (
            <input
              type="date"
              required
              value={reqDate}
              onChange={(e) => setReqDate(e.target.value)}
              className="kf-input px-3 py-2.5 text-xs w-auto"
            />
          )}
          {(reqType === 'SWAP' || reqType === 'GIVE_AWAY') && (
            <select
              required
              value={shiftId}
              onChange={(e) => {
                setShiftId(e.target.value);
                setTargetUserId('');
              }}
              className="kf-input px-3 py-2.5 text-xs w-auto cursor-pointer"
            >
              <option value="">{t('requests.selectShift')}</option>
              {myShifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatJstDate(s.startAt)} {formatJstTime(s.startAt)}–{formatJstTime(s.endAt)}
                </option>
              ))}
            </select>
          )}
          {reqType === 'SWAP' && (
            <select
              required
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              disabled={!selectedShift}
              className="kf-input px-3 py-2.5 text-xs w-auto cursor-pointer disabled:opacity-50"
            >
              <option value="">{t('requests.swapWith')}</option>
              {swapTargets.map((u) => (
                <option key={u.id} value={u.id}>
                  {isJa ? `${u.nameSei} ${u.nameMei}` : u.romaji || `${u.nameSei} ${u.nameMei}`} ({u.employeeNo})
                </option>
              ))}
            </select>
          )}
          <input
            required
            placeholder={t('requestsForm.reasonPlaceholder')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="kf-input flex-1 min-w-[200px] px-3 py-2.5 text-xs"
          />
          <button
            type="submit"
            className="kf-btn-primary px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            {t('requests.submit')}
          </button>
        </form>
      )}

      <DataTable
        data={rows}
        columns={columns}
        total={total}
        page={page}
        pageSize={15}
        onPageChange={setPage}
      />
    </div>
  );
}
