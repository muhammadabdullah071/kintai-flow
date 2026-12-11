import { ColumnDef } from '@tanstack/react-table';
import { ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setEraDisplay, setTheme, useAppDispatch, useAppSelector } from '../app/store';
import { DataTable } from '../components/ui/DataTable';
import { formatEraJa, formatJstDate, formatYen } from '../lib/date';
import { apiFetch, getApiBaseUrl, getAccessToken } from '../lib/http';

interface EmployeeRow {
  id: string;
  employeeNo: string;
  nameSei: string;
  nameMei: string;
  kanaSei: string;
  kanaMei: string;
  role: string;
  employmentType: string;
  status: string;
}

export function EmployeesPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<EmployeeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ data: EmployeeRow[]; meta: { total: number } }>(
      `/users?page=${page}&pageSize=15&q=${encodeURIComponent(q)}`,
    );
    setRows(res.data);
    setTotal(res.meta.total);
  }, [page, q]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const columns: ColumnDef<EmployeeRow, unknown>[] = [
    { accessorKey: 'employeeNo', header: 'No.' },
    {
      id: 'name',
      header: t('employeesForm.nameHeader'),
      cell: ({ row }) => (
        <div>
          <div className="font-semibold">
            {row.original.nameSei} {row.original.nameMei}
          </div>
          <div className="text-xs opacity-65">
            {row.original.kanaSei} {row.original.kanaMei}
          </div>
        </div>
      ),
    },
    { accessorKey: 'role', header: t('employeesForm.roleHeader') },
    { accessorKey: 'employmentType', header: t('employeesForm.typeHeader') },
    { accessorKey: 'status', header: t('common.status') },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('nav.employees')}</h1>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder={t('common.search')}
          className="px-3 py-2 rounded-xl border border-black/15 bg-[var(--surface)] text-xs w-60"
        />
      </div>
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

interface PayrollPeriod {
  id: string;
  startDate: string;
  endDate: string;
  payDate: string;
  status: string;
}

interface PayrollSummary {
  id: string;
  userId: string;
  grossYen: number;
  status: string;
  lines: { code: string; minutes: number; rate: number; amountYen: number }[];
}

export function PayrollPage() {
  const { t, i18n } = useTranslation();
  const user = useAppSelector((s) => s.auth.user);
  const era = useAppSelector((s) => s.ui.eraDisplay);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [summaries, setSummaries] = useState<PayrollSummary[]>([]);
  const [explainData, setExplainData] = useState<PayrollSummary | null>(null);

  const loadSummaries = useCallback(async (pid: string) => {
    if (!pid) return;
    const res = await apiFetch<{ data: PayrollSummary[] }>(`/payroll/periods/${pid}/summaries`);
    setSummaries(res.data);
  }, []);

  useEffect(() => {
    apiFetch<{ data: PayrollPeriod[] }>('/payroll/periods')
      .then((r) => {
        setPeriods(r.data);
        if (r.data[0]) {
          setSelectedPeriodId(r.data[0].id);
          loadSummaries(r.data[0].id);
        }
      })
      .catch(() => {});
  }, [loadSummaries]);

  const activePeriod = periods.find((p) => p.id === selectedPeriodId);

  const downloadFile = (urlPath: string, filename: string) => {
    const token = getAccessToken();
    fetch(`${getApiBaseUrl()}${urlPath}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.blob())
      .then((blob) => {
        const u = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = u;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(u);
      });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('nav.payroll')}</h1>
        {activePeriod && (
          <div className="flex flex-wrap gap-2">
            {user?.role !== 'STAFF' && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/payroll/periods/${activePeriod.id}/calculate`, { method: 'POST' });
                    await loadSummaries(activePeriod.id);
                  }}
                  className="px-3 py-2 rounded-xl bg-[var(--ai)] text-white text-xs font-semibold"
                >
                  {t('payroll.calculate')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      `/payroll/periods/${activePeriod.id}/export.csv?encoding=sjis&lang=${i18n.language.startsWith('ja') ? 'ja' : 'en'}`,
                      'payroll_sjis.csv',
                    )
                  }
                  className="px-3 py-2 rounded-xl border border-black/15 bg-[var(--surface)] text-xs font-semibold"
                >
                  {t('payroll.exportSjis')}
                </button>
                {activePeriod.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/payroll/periods/${activePeriod.id}/confirm`, { method: 'POST' });
                      const r = await apiFetch<{ data: PayrollPeriod[] }>('/payroll/periods');
                      setPeriods(r.data);
                    }}
                    className="px-3 py-2 rounded-xl bg-[var(--matcha)] text-white text-xs font-semibold"
                  >
                    {t('payroll.confirm')}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Period selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {periods.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setSelectedPeriodId(p.id);
              loadSummaries(p.id);
            }}
            className={`px-3 py-2 rounded-xl border text-xs font-mono whitespace-nowrap ${
              p.id === selectedPeriodId ? 'bg-[var(--ai)] text-white border-[var(--ai)]' : 'bg-[var(--surface)] border-black/10'
            }`}
          >
            {era ? formatEraJa(p.startDate) : p.startDate} ({p.status})
          </button>
        ))}
      </div>

      {/* Summaries Table */}
      <div className="rounded-xl bg-[var(--surface)] border border-black/10 overflow-hidden shadow-sm">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-black/10 text-xs uppercase opacity-70">
            <tr>
              <th className="px-4 py-3">User ID</th>
              <th className="px-4 py-3">Lines</th>
              <th className="px-4 py-3 text-right">Gross (JPY)</th>
              <th className="px-4 py-3 text-right">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/5">
            {summaries.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-mono text-xs">{s.userId.slice(0, 8)}…</td>
                <td className="px-4 py-3 text-xs">{s.lines.map((l) => `${l.code}:${formatYen(l.amountYen)}`).join(' · ')}</td>
                <td className="px-4 py-3 text-right font-mono font-bold">{formatYen(s.grossYen)}</td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    type="button"
                    onClick={() => setExplainData(s)}
                    className="text-xs text-[var(--ai)] underline"
                  >
                    {t('payroll.explain')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(`/documents/wage-statement/${s.id}.pdf?era=${era}`, `wage_${s.id.slice(0, 6)}.pdf`)
                    }
                    className="text-xs text-[var(--shu)] underline"
                  >
                    PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {explainData && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setExplainData(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-bold text-sm">{t('payroll.explain')}</h2>
            <div className="space-y-2 text-xs font-mono">
              {explainData.lines.map((l, i) => (
                <div key={i} className="flex justify-between border-b border-black/5 pb-1">
                  <span>
                    {l.code} ({l.minutes}m × {l.rate})
                  </span>
                  <span className="font-bold">{formatYen(l.amountYen)}</span>
                </div>
              ))}
              <div className="flex justify-between font-bold text-sm pt-2">
                <span>Total</span>
                <span>{formatYen(explainData.grossYen)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CompliancePage() {
  const { t } = useTranslation();
  const user = useAppSelector((s) => s.auth.user);
  const [summary, setSummary] = useState<{
    score: number;
    ot36: { userId: string; name: string; otMinutes: number; limitMinutes: number; percent: number }[];
    lawConfigEffectiveFrom: string;
    lawConfigVerifiedOn: string;
    lawConfigSourceUrl: string;
  } | null>(null);
  const [wall, setWall] = useState<{
    percentUsed: number;
    projectedAnnualYen: number;
    activeTargetYen: number;
    safeWeeklyHours: number;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    if (user.role !== 'STAFF') {
      apiFetch<{ data: typeof summary }>('/compliance/summary')
        .then((r) => setSummary(r.data))
        .catch(() => {});
    }
    apiFetch<{ data: typeof wall }>(`/income-wall/${user.id}`)
      .then((r) => setWall(r.data))
      .catch(() => {});
  }, [user]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('nav.compliance')}</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {summary && (
          <div className="rounded-2xl bg-[var(--surface)] border border-black/10 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">{t('compliance.score')}</h2>
              <span className="text-3xl font-extrabold font-mono text-[var(--matcha)]">
                {summary.score}/100
              </span>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-bold">{t('compliance.ot36')}</div>
              {summary.ot36.map((o) => (
                <div key={o.userId} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>{o.name}</span>
                    <span className="font-mono">
                      {Math.round(o.otMinutes / 60)}h / {Math.round(o.limitMinutes / 60)}h ({o.percent}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/10 overflow-hidden">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.min(100, o.percent)}%`,
                        backgroundColor:
                          o.percent >= 100
                            ? 'var(--kurenai)'
                            : o.percent >= 80
                              ? 'var(--shu)'
                              : o.percent >= 60
                                ? 'var(--yamabuki)'
                                : 'var(--matcha)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="text-xs opacity-70 pt-2 border-t border-black/10">
              law_config effective: {summary.lawConfigEffectiveFrom} (verified {summary.lawConfigVerifiedOn})
            </div>
          </div>
        )}

        {wall && (
          <div className="rounded-2xl bg-[var(--surface)] border border-black/10 p-5 space-y-3 shadow-sm text-center">
            <h2 className="font-bold text-sm">{t('compliance.incomeWall')}</h2>
            <svg viewBox="0 0 220 120" className="w-56 mx-auto">
              <path d="M 20 105 A 90 90 0 0 1 200 105" fill="none" stroke="rgba(128,128,128,0.2)" strokeWidth="16" strokeLinecap="round" />
              <path
                d="M 20 105 A 90 90 0 0 1 200 105"
                fill="none"
                stroke="#E0A100"
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray="283"
                strokeDashoffset={Math.max(0, 283 - (283 * Math.min(100, wall.percentUsed)) / 100)}
              />
              <text x="110" y="88" textAnchor="middle" fill="currentColor" fontSize="24" fontWeight="800">
                {wall.percentUsed}%
              </text>
            </svg>
            <div className="text-xs font-mono">
              Projected: {formatYen(wall.projectedAnnualYen)} / {formatYen(wall.activeTargetYen)}
            </div>
            <div className="text-xs opacity-75">Safe weekly hours: {wall.safeWeeklyHours}h/wk</div>
          </div>
        )}
      </div>
    </div>
  );
}

interface AuditRow {
  id: string;
  seq: number;
  action: string;
  entityType: string;
  actorRole: string;
  reason: string | null;
  hash: string;
  createdAt: string;
}

export function AuditPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [verifyRes, setVerifyRes] = useState<{ intact: boolean; checkedCount: number } | null>(null);

  useEffect(() => {
    apiFetch<{ data: AuditRow[]; meta: { total: number } }>(`/audit-logs?page=${page}&pageSize=15`)
      .then((r) => {
        setRows(r.data);
        setTotal(r.meta.total);
      })
      .catch(() => {});
  }, [page]);

  const columns: ColumnDef<AuditRow, unknown>[] = [
    { accessorKey: 'seq', header: '#' },
    { accessorKey: 'action', header: 'Action' },
    { accessorKey: 'entityType', header: 'Entity' },
    { accessorKey: 'actorRole', header: 'Role' },
    {
      accessorKey: 'hash',
      header: 'SHA-256',
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.hash.slice(0, 14)}…</span>,
    },
    {
      accessorKey: 'createdAt',
      header: 'Time',
      cell: ({ row }) => <span className="font-mono text-xs">{formatJstDate(row.original.createdAt)}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('nav.audit')}</h1>
        <div className="flex items-center gap-2">
          {verifyRes && (
            <span
              className={`px-3 py-1.5 rounded-full text-xs font-bold text-white inline-flex items-center gap-1 ${
                verifyRes.intact ? 'bg-[var(--matcha)]' : 'bg-[var(--kurenai)]'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              {verifyRes.intact
                ? `${t('audit.chainIntact')} (${verifyRes.checkedCount})`
                : t('audit.chainBroken')}
            </span>
          )}
          <button
            type="button"
            onClick={async () => {
              const res = await apiFetch<{ data: { intact: boolean; checkedCount: number } }>(
                '/audit-logs/verify',
              );
              setVerifyRes(res.data);
            }}
            className="px-4 py-2 rounded-xl bg-[var(--ai)] text-white text-xs font-semibold"
          >
            {t('audit.verifyChain')}
          </button>
        </div>
      </div>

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

export function MyShiftsPage() {
  const { t } = useTranslation();
  const [shifts, setShifts] = useState<{ id: string; startAt: string; endAt: string; plannedBreakMin: number }[]>([]);

  useEffect(() => {
    apiFetch<{ data: { shifts: typeof shifts } }>('/my-shifts')
      .then((r) => setShifts(r.data.shifts))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.myShifts')}</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {shifts.map((s) => (
          <div key={s.id} className="p-4 rounded-xl bg-[var(--surface)] border border-black/10 space-y-1">
            <div className="font-bold text-sm font-mono">{formatJstDate(s.startAt)}</div>
            <div className="text-xs font-mono">
              {s.startAt.slice(11, 16)} – {s.endAt.slice(11, 16)} ({s.plannedBreakMin}m break)
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState<{ id: string; type: string; readAt: string | null; createdAt: string }[]>([]);

  const load = useCallback(() => {
    apiFetch<{ data: typeof items }>('/notifications').then((r) => setItems(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('nav.notifications')}</h1>
        <button
          type="button"
          onClick={async () => {
            await apiFetch('/notifications/read', { method: 'POST', body: JSON.stringify({}) });
            load();
          }}
          className="px-3 py-1.5 rounded-lg bg-[var(--ai)] text-white text-xs font-semibold"
        >
          Mark all read
        </button>
      </div>
      <div className="space-y-2">
        {items.length === 0 ? (
          <div className="p-6 rounded-xl bg-[var(--surface)] text-xs opacity-70">{t('common.empty')}</div>
        ) : (
          items.map((n) => (
            <div key={n.id} className="p-4 rounded-xl bg-[var(--surface)] border border-black/10 flex justify-between text-xs">
              <span className="font-semibold">{n.type}</span>
              <span className="opacity-70">{n.readAt ? 'Read' : 'Unread'}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const dispatch = useAppDispatch();
  const { theme, eraDisplay } = useAppSelector((s) => s.ui);

  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">{t('nav.settings')}</h1>
      <div className="rounded-2xl bg-[var(--surface)] border border-black/10 p-5 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <span>{t('common.theme')}</span>
          <select
            value={theme}
            onChange={(e) => dispatch(setTheme(e.target.value as 'light' | 'dark' | 'system'))}
            className="px-3 py-1.5 rounded-lg border border-black/15 bg-transparent text-xs"
          >
            <option value="light">Washi Light</option>
            <option value="dark">Sumi Dark</option>
            <option value="system">System</option>
          </select>
        </div>

        <div className="flex items-center justify-between">
          <span>{t('common.language')}</span>
          <select
            value={i18n.language.startsWith('ja') ? 'ja' : 'en'}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-black/15 bg-transparent text-xs"
          >
            <option value="en">English</option>
            <option value="ja">日本語</option>
          </select>
        </div>

        <label className="flex items-center justify-between cursor-pointer">
          <span>Japanese Era Dates (令和8年)</span>
          <input
            type="checkbox"
            checked={eraDisplay}
            onChange={(e) => dispatch(setEraDisplay(e.target.checked))}
          />
        </label>
      </div>
    </div>
  );
}
