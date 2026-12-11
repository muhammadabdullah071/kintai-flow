import { ColumnDef } from '@tanstack/react-table';
import { useCallback, useEffect, useOptimistic, useState, useTransition } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../app/store';
import { DataTable } from '../components/ui/DataTable';
import { formatJstTime } from '../lib/date';
import { apiFetch } from '../lib/http';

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
    load().catch(() => {});
  }, [load]);

  const columns: ColumnDef<AttendanceRow, unknown>[] = [
    { accessorKey: 'businessDate', header: 'Date' },
    {
      id: 'inOut',
      header: 'In / Out',
      cell: ({ row }) => (
        <span className="font-mono">
          {formatJstTime(row.original.clockInAt)} –{' '}
          {row.original.clockOutAt ? formatJstTime(row.original.clockOutAt) : 'OPEN'}
        </span>
      ),
    },
    {
      accessorKey: 'netMinutes',
      header: 'Net (min)',
      cell: ({ row }) => <span className="font-mono">{row.original.netMinutes}m</span>,
    },
    {
      accessorKey: 'otMinutes',
      header: 'OT (min)',
      cell: ({ row }) => <span className="font-mono">{row.original.otMinutes}m</span>,
    },
    {
      accessorKey: 'flags',
      header: 'Flags',
      cell: ({ row }) =>
        row.original.flags.length > 0 ? (
          <span className="px-2 py-0.5 rounded-full text-xs bg-[var(--yamabuki)]/20 font-semibold">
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
          <div className="flex gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditing(row.original);
              }}
              className="text-xs text-[var(--ai)] underline"
            >
              Edit
            </button>
            {row.original.status !== 'APPROVED' && row.original.status !== 'LOCKED' && (
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  await apiFetch(`/attendance/${row.original.id}/approve`, { method: 'POST' });
                  await load();
                }}
                className="text-xs text-[var(--matcha)] font-semibold"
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
      <h1 className="text-2xl font-bold">{t('nav.attendance')}</h1>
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
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-bold text-sm">Edit Attendance Timestamp (Audited)</h2>
            <select
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/15 text-xs bg-transparent"
            >
              <option value="FORGOT_CLOCK">Forgot to clock</option>
              <option value="DEVICE_PROBLEM">Device problem</option>
              <option value="BREAK_ADJUSTMENT">Break adjustment</option>
              <option value="OTHER">Other</option>
            </select>
            <input
              placeholder="Explanation required..."
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/15 text-xs bg-transparent"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3 py-1.5 rounded-lg border border-black/15 text-xs"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={!reasonText.trim()}
                onClick={async () => {
                  await apiFetch(`/attendance/${editing.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ reasonCode, reasonText }),
                  });
                  setEditing(null);
                  setReasonText('');
                  await load();
                }}
                className="px-4 py-1.5 rounded-lg bg-[var(--ai)] text-white text-xs font-semibold disabled:opacity-40"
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
  reason: string;
  dates: string[];
  createdAt: string;
}

export function RequestsPage() {
  const { t } = useTranslation();
  const user = useAppSelector((s) => s.auth.user);
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [reason, setReason] = useState('');
  const [reqType, setReqType] = useState<'TIME_OFF' | 'PAID_LEAVE' | 'SWAP'>('TIME_OFF');
  const [, startTransition] = useTransition();

  const [optimisticRows, applyOptimistic] = useOptimistic(
    rows,
    (state, update: { id: string; status: string }) =>
      state.map((r) => (r.id === update.id ? { ...r, status: update.status } : r)),
  );

  const load = useCallback(async () => {
    const res = await apiFetch<{ data: RequestRow[]; meta: { total: number } }>(
      `/requests?page=${page}&pageSize=15`,
    );
    setRows(res.data);
    setTotal(res.meta.total);
  }, [page]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const decide = (id: string, action: 'approve' | 'reject') => {
    startTransition(async () => {
      applyOptimistic({ id, status: action === 'approve' ? 'APPROVED' : 'REJECTED' });
      await apiFetch(`/requests/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify(action === 'reject' ? { comment: 'Schedule constraint' } : {}),
      });
      await load();
    });
  };

  const columns: ColumnDef<RequestRow, unknown>[] = [
    { accessorKey: 'type', header: 'Type' },
    { accessorKey: 'status', header: t('common.status') },
    {
      accessorKey: 'dates',
      header: 'Dates',
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.dates.join(', ') || '—'}</span>,
    },
    { accessorKey: 'reason', header: 'Reason' },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: ({ row }) =>
        user?.role !== 'STAFF' && row.original.status === 'PENDING_MANAGER' ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => decide(row.original.id, 'approve')}
              className="px-2.5 py-1 rounded-lg bg-[var(--matcha)] text-white text-xs font-semibold"
            >
              {t('common.approve')}
            </button>
            <button
              type="button"
              onClick={() => decide(row.original.id, 'reject')}
              className="px-2.5 py-1 rounded-lg bg-[var(--kurenai)] text-white text-xs font-semibold"
            >
              {t('common.reject')}
            </button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.requests')}</h1>

      {user?.role === 'STAFF' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/requests', {
              method: 'POST',
              body: JSON.stringify({
                type: reqType,
                dates: [new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)],
                reason,
              }),
            });
            setReason('');
            await load();
          }}
          className="rounded-xl bg-[var(--surface)] border border-black/10 p-4 flex flex-wrap gap-2 items-center"
        >
          <select
            value={reqType}
            onChange={(e) => setReqType(e.target.value as typeof reqType)}
            className="px-3 py-2 rounded-lg border border-black/15 text-xs bg-transparent"
          >
            <option value="TIME_OFF">{t('requestsForm.timeOff')}</option>
            <option value="PAID_LEAVE">{t('requestsForm.paidLeave')}</option>
            <option value="SWAP">{t('requestsForm.swap')}</option>
          </select>
          <input
            required
            placeholder={t('requestsForm.reasonPlaceholder')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-black/15 text-xs bg-transparent"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[var(--ai)] text-white text-xs font-semibold"
          >
            Submit Request
          </button>
        </form>
      )}

      <DataTable
        data={optimisticRows}
        columns={columns}
        total={total}
        page={page}
        pageSize={15}
        onPageChange={setPage}
      />
    </div>
  );
}
