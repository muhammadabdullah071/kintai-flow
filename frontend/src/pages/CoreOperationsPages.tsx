import { ColumnDef } from '@tanstack/react-table';
import { Bell, CalendarClock, ScrollText, Settings, ShieldCheck, Users, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setEraDisplay, setTheme, useAppDispatch, useAppSelector } from '../app/store';
import { DataTable } from '../components/ui/DataTable';
import { PageHeader } from '../components/ui/PageHeader';
import { formatEraJa, formatJstDate, formatJstTime, formatYen } from '../lib/date';
import { apiFetch, getAccessToken, getApiBaseUrl, getApiError } from '../lib/http';

interface EmployeeRow {
  id: string;
  employeeNo: string;
  nameSei: string;
  nameMei: string;
  kanaSei: string;
  kanaMei: string;
  romaji: string;
  role: string;
  employmentType: string;
  status: string;
}

interface StoreOption {
  id: string;
  nameJa: string;
  nameEn: string;
}

export function EmployeesPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const user = useAppSelector((s) => s.auth.user);
  const [rows, setRows] = useState<EmployeeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [banner, setBanner] = useState<{ text: string; ok: boolean } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    nameSei: '',
    nameMei: '',
    kanaSei: '',
    kanaMei: '',
    romaji: '',
    email: '',
    password: '',
    employeeNo: '',
    hourlyYen: '1300',
    birthDate: '',
    phone: '',
    postalCode: '',
    address: '',
    employmentType: 'ARUBAITO' as 'ARUBAITO' | 'PART' | 'FULL_TIME',
    role: 'STAFF' as 'STAFF' | 'MANAGER',
    storeIds: [] as string[],
  });

  const describeError = useCallback(
    (err: unknown) => {
      const apiErr = getApiError(err);
      return apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network');
    },
    [t],
  );

  const load = useCallback(async () => {
    const res = await apiFetch<{ data: EmployeeRow[]; meta: { total: number } }>(
      `/users?page=${page}&pageSize=15&q=${encodeURIComponent(q)}`,
    );
    setRows(res.data);
    setTotal(res.meta.total);
  }, [page, q]);

  useEffect(() => {
    load().catch((err) => setBanner({ text: describeError(err), ok: false }));
  }, [load, describeError]);

  useEffect(() => {
    apiFetch<{ data: StoreOption[] }>('/stores')
      .then((res) => {
        const allowed =
          user?.role === 'MANAGER' ? res.data.filter((s) => user.storeIds.includes(s.id)) : res.data;
        setStores(allowed);
        setForm((f) => (f.storeIds.length === 0 && allowed[0] ? { ...f, storeIds: [allowed[0].id] } : f));
      })
      .catch(() => {});
  }, [user?.id]);

  const handleCreate = async () => {
    if (form.storeIds.length === 0) {
      setBanner({ text: t('errors.storeRequired'), ok: false });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          email: form.email,
          password: form.password,
          role: form.role,
          nameSei: form.nameSei,
          nameMei: form.nameMei,
          kanaSei: form.kanaSei,
          kanaMei: form.kanaMei,
          romaji: form.romaji,
          birthDate: form.birthDate,
          phone: form.phone,
          postalCode: form.postalCode,
          address: form.address,
          employeeNo: form.employeeNo,
          employmentType: form.employmentType,
          hireDate: new Date().toISOString().slice(0, 10),
          storeIds: form.storeIds,
          hourlyYen: Number(form.hourlyYen),
        }),
      });
      setAddOpen(false);
      setForm({
        nameSei: '',
        nameMei: '',
        kanaSei: '',
        kanaMei: '',
        romaji: '',
        email: '',
        password: '',
        employeeNo: '',
        hourlyYen: '1300',
        birthDate: '',
        phone: '',
        postalCode: '',
        address: '',
        employmentType: 'ARUBAITO',
        role: 'STAFF',
        storeIds: stores[0] ? [stores[0].id] : [],
      });
      setBanner({ text: t('employeesForm.addedMsg'), ok: true });
      await load();
    } catch (err) {
      setBanner({ text: describeError(err), ok: false });
      setAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (row: EmployeeRow) => {
    setBanner(null);
    try {
      await apiFetch(`/users/${row.id}/deactivate`, { method: 'POST' });
      const displayName = isJa ? `${row.nameSei} ${row.nameMei}` : row.romaji || `${row.nameSei} ${row.nameMei}`;
      setBanner({ text: t('employeesForm.retired', { name: displayName }), ok: true });
      await load();
    } catch (err) {
      setBanner({ text: describeError(err), ok: false });
    }
  };

  const columns: ColumnDef<EmployeeRow, unknown>[] = [
    { accessorKey: 'employeeNo', header: t('employeesForm.noHeader') },
    {
      id: 'name',
      header: t('employeesForm.nameHeader'),
      cell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white text-[11px] font-extrabold grid place-items-center shrink-0">
            {row.original.nameSei.slice(0, 1)}
            {row.original.nameMei.slice(0, 1)}
          </span>
          <div>
            <div className="font-semibold">
              {isJa
                ? `${row.original.nameSei} ${row.original.nameMei}`
                : row.original.romaji || `${row.original.nameSei} ${row.original.nameMei}`}
            </div>
            <div className="text-xs text-[var(--sumi-soft)]">
              {isJa
                ? `${row.original.kanaSei} ${row.original.kanaMei}`
                : `${row.original.nameSei} ${row.original.nameMei}`}
            </div>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'role',
      header: t('employeesForm.roleHeader'),
      cell: ({ row }) => t(`employeesForm.roles.${row.original.role}`, { defaultValue: row.original.role }),
    },
    {
      accessorKey: 'employmentType',
      header: t('employeesForm.typeHeader'),
      cell: ({ row }) =>
        t(`employeesForm.employmentTypes.${row.original.employmentType}`, {
          defaultValue: row.original.employmentType,
        }),
    },
    {
      accessorKey: 'status',
      header: t('common.status'),
      cell: ({ row }) => (
        <span
          className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
            row.original.status === 'ACTIVE'
              ? 'bg-[var(--matcha-tint)] text-[var(--success-text)] border-[var(--matcha)]/25'
              : 'bg-[var(--washi)] text-[var(--sumi-soft)] border-[var(--line)]'
          }`}
        >
          {t(`employeesForm.statuses.${row.original.status}`, { defaultValue: row.original.status })}
        </span>
      ),
    },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: ({ row }) => {
        // Managers can only manage STAFF in their own stores; OWNER can manage anyone except self
        const canDeactivate =
          row.original.status === 'ACTIVE' &&
          row.original.id !== user?.id &&
          (user?.role === 'OWNER' || (user?.role === 'MANAGER' && row.original.role === 'STAFF'));
        return canDeactivate ? (
          <button
            type="button"
            onClick={() => handleDeactivate(row.original)}
            className="text-xs text-[var(--kurenai)] font-semibold hover:underline cursor-pointer"
          >
            {t('employeesForm.deactivate')}
          </button>
        ) : null;
      },
    },
  ];

  const inputCls = 'kf-input px-3 py-2.5 text-xs';

  return (
    <div className="space-y-4">
      <PageHeader icon={Users} title={t('nav.employees')}>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder={t('common.search')}
          className="kf-input px-3 py-2 text-xs w-44 sm:w-60"
        />
        <button
          type="button"
          onClick={() => {
            setBanner(null);
            setAddOpen(true);
          }}
          className="kf-btn-primary px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
        >
          + {t('employeesForm.addTitle')}
        </button>
      </PageHeader>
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
        onPageChange={setPage}
      />

      {addOpen && (
        <div
          className="kf-fade-in fixed inset-0 bg-[#0F1B26]/45 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto kf-card p-5 space-y-3.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-extrabold text-sm">{t('employeesForm.addTitle')}</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <input placeholder={t('employeesForm.seiPlaceholder')} value={form.nameSei} onChange={(e) => setForm({ ...form, nameSei: e.target.value })} className={inputCls} />
              <input placeholder={t('employeesForm.meiPlaceholder')} value={form.nameMei} onChange={(e) => setForm({ ...form, nameMei: e.target.value })} className={inputCls} />
              <input placeholder={t('employeesForm.kanaSeiPlaceholder')} value={form.kanaSei} onChange={(e) => setForm({ ...form, kanaSei: e.target.value })} className={inputCls} />
              <input placeholder={t('employeesForm.kanaMeiPlaceholder')} value={form.kanaMei} onChange={(e) => setForm({ ...form, kanaMei: e.target.value })} className={inputCls} />
              <input placeholder={t('employeesForm.romajiPlaceholder')} value={form.romaji} onChange={(e) => setForm({ ...form, romaji: e.target.value })} className={`${inputCls} col-span-2`} />
              <input type="email" placeholder={t('employeesForm.emailPlaceholder')} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={`${inputCls} col-span-2`} />
              <input type="password" placeholder={t('employeesForm.passwordPlaceholder')} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} />
              <input placeholder={t('employeesForm.employeeNoPlaceholder')} value={form.employeeNo} onChange={(e) => setForm({ ...form, employeeNo: e.target.value })} className={inputCls} />
              <input type="number" placeholder={t('employeesForm.hourlyPlaceholder')} value={form.hourlyYen} onChange={(e) => setForm({ ...form, hourlyYen: e.target.value })} className={inputCls} />
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as 'STAFF' | 'MANAGER' })}
                className={`${inputCls} cursor-pointer`}
              >
                <option value="STAFF">{t('employeesForm.roles.STAFF')}</option>
                {user?.role === 'OWNER' && <option value="MANAGER">{t('employeesForm.roles.MANAGER')}</option>}
              </select>
              <select
                value={form.employmentType}
                onChange={(e) =>
                  setForm({ ...form, employmentType: e.target.value as 'ARUBAITO' | 'PART' | 'FULL_TIME' })
                }
                className={`${inputCls} col-span-2 cursor-pointer`}
              >
                <option value="ARUBAITO">{t('employeesForm.employmentTypes.ARUBAITO')}</option>
                <option value="PART">{t('employeesForm.employmentTypes.PART')}</option>
                <option value="FULL_TIME">{t('employeesForm.employmentTypes.FULL_TIME')}</option>
              </select>
              <input type="date" aria-label={t('employeesForm.birthPlaceholder')} value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} className={inputCls} />
              <input placeholder={t('employeesForm.phonePlaceholder')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
              <input placeholder={t('employeesForm.postalPlaceholder')} value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} className={inputCls} />
              <input placeholder={t('employeesForm.addressPlaceholder')} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputCls} />
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[var(--sumi-soft)]">{t('employeesForm.storesLabel')}</div>
              <div className="flex flex-wrap gap-3 text-xs">
                {stores.map((s) => (
                  <label key={s.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[var(--ai)] cursor-pointer"
                      checked={form.storeIds.includes(s.id)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          storeIds: e.target.checked
                            ? [...form.storeIds, s.id]
                            : form.storeIds.filter((id) => id !== s.id),
                        })
                      }
                    />
                    {i18n.language.startsWith('ja') ? s.nameJa : s.nameEn}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAddOpen(false)} className="kf-btn-soft px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer">
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={
                  saving ||
                  !form.nameSei ||
                  !form.nameMei ||
                  !form.kanaSei ||
                  !form.kanaMei ||
                  !form.romaji ||
                  !form.email ||
                  form.password.length < 8 ||
                  !form.employeeNo ||
                  !Number(form.hourlyYen) ||
                  !/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate) ||
                  form.phone.trim().length < 8 ||
                  form.postalCode.trim().length < 7 ||
                  !form.address.trim()
                }
                onClick={handleCreate}
                className="kf-btn-primary px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                {saving ? '...' : t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}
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
  const [banner, setBanner] = useState<{ text: string; ok: boolean } | null>(null);
  const [showReopen, setShowReopen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const describeError = useCallback(
    (err: unknown) => {
      const apiErr = getApiError(err);
      return apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network');
    },
    [t],
  );

  const loadSummaries = useCallback(async (pid: string) => {
    if (!pid) return;
    const res = await apiFetch<{ data: PayrollSummary[] }>(`/payroll/periods/${pid}/summaries`);
    setSummaries(res.data);
  }, []);

  const loadPeriods = useCallback(async () => {
    const r = await apiFetch<{ data: PayrollPeriod[] }>('/payroll/periods');
    setPeriods(r.data);
    const next = r.data.find((p) => p.id === selectedPeriodId) ?? r.data[0];
    if (next) {
      setSelectedPeriodId(next.id);
      await loadSummaries(next.id);
    } else {
      setSelectedPeriodId('');
      setSummaries([]);
    }
  }, [loadSummaries, selectedPeriodId]);

  useEffect(() => {
    apiFetch<{ data: PayrollPeriod[] }>('/payroll/periods')
      .then((r) => {
        setPeriods(r.data);
        if (r.data[0]) {
          setSelectedPeriodId(r.data[0].id);
          loadSummaries(r.data[0].id).catch(() => {});
        }
      })
      .catch((err) => setBanner({ text: describeError(err), ok: false }));
  }, [loadSummaries]);

  const activePeriod = periods.find((p) => p.id === selectedPeriodId);

  const runAction = async (fn: () => Promise<void>, successText?: string) => {
    setBanner(null);
    try {
      await fn();
      if (successText) setBanner({ text: successText, ok: true });
    } catch (err) {
      setBanner({ text: describeError(err), ok: false });
    }
  };

  const downloadFile = async (urlPath: string, filename: string) => {
    setBanner(null);
    try {
      const token = getAccessToken();
      const res = await fetch(`${getApiBaseUrl()}${urlPath}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const text = await res.text();
        let key = 'errors.internal';
        let msg = `HTTP ${res.status}`;
        try {
          const parsed = JSON.parse(text) as { error?: { messageKey?: string; message?: string } };
          if (parsed.error?.messageKey) key = parsed.error.messageKey;
          if (parsed.error?.message) msg = parsed.error.message;
        } catch {
          // non-JSON error body
        }
        setBanner({ text: t(key, { defaultValue: msg }), ok: false });
        return;
      }
      const blob = await res.blob();
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(u);
    } catch {
      setBanner({ text: t('errors.network'), ok: false });
    }
  };

  const lang = i18n.language.startsWith('ja') ? 'ja' : 'en';

  return (
    <div className="space-y-4">
      <PageHeader icon={Wallet} title={t('nav.payroll')} tone="yamabuki">
        {activePeriod && user?.role !== 'STAFF' && (
          <>
            <button
              type="button"
              onClick={() =>
                runAction(async () => {
                  await apiFetch(`/payroll/periods/${activePeriod.id}/calculate`, { method: 'POST' });
                  await loadSummaries(activePeriod.id);
                }, t('payroll.recalculated'))
              }
              className="kf-btn-primary px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              {t('payroll.calculate')}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  `/payroll/periods/${activePeriod.id}/export.csv?encoding=sjis&lang=${lang}`,
                  'payroll_sjis.csv',
                )
              }
              className="kf-btn-soft px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              {t('payroll.exportSjis')}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  `/payroll/periods/${activePeriod.id}/export.csv?encoding=utf8&lang=${lang}`,
                  'payroll_utf8.csv',
                )
              }
              className="kf-btn-soft px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              {t('payroll.exportUtf8')}
            </button>
            {activePeriod.status === 'OPEN' && (
              <button
                type="button"
                onClick={() =>
                  runAction(async () => {
                    await apiFetch(`/payroll/periods/${activePeriod.id}/confirm`, { method: 'POST' });
                    await loadPeriods();
                  }, t('payroll.confirmed'))
                }
                className="px-3.5 py-2 rounded-xl bg-[var(--matcha)] hover:brightness-105 text-white text-xs font-bold shadow-[0_10px_20px_-10px_rgba(94,139,58,0.75)] transition cursor-pointer"
              >
                {t('payroll.confirm')}
              </button>
            )}
            {user?.role === 'OWNER' && activePeriod.status === 'CONFIRMED' && !showReopen && (
              <button
                type="button"
                onClick={() => {
                  setShowReopen(true);
                  setReopenReason('');
                }}
                className="px-3.5 py-2 rounded-xl border border-[var(--kurenai)]/40 text-[var(--kurenai)] bg-[var(--kurenai-tint)]/60 hover:bg-[var(--kurenai-tint)] text-xs font-bold transition-colors cursor-pointer"
              >
                {t('payroll.reopen')}
              </button>
            )}
          </>
        )}
      </PageHeader>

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

      {showReopen && activePeriod && user?.role === 'OWNER' && (
        <div className="kf-card p-3.5 flex flex-wrap gap-2 items-center">
          <input
            placeholder={t('payroll.reopenReasonPlaceholder')}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            className="kf-input flex-1 min-w-[200px] px-3 py-2.5 text-xs"
          />
          <button
            type="button"
            disabled={!reopenReason.trim()}
            onClick={() =>
              runAction(async () => {
                await apiFetch(`/payroll/periods/${activePeriod.id}/reopen`, {
                  method: 'POST',
                  body: JSON.stringify({ reason: reopenReason.trim() }),
                });
                setShowReopen(false);
                setReopenReason('');
                await loadPeriods();
              }, t('payroll.reopened'))
            }
            className="px-3.5 py-2 rounded-xl bg-[var(--kurenai)] text-white text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            {t('payroll.reopen')}
          </button>
          <button
            type="button"
            onClick={() => setShowReopen(false)}
            className="kf-btn-soft px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            {t('common.cancel')}
          </button>
        </div>
      )}

      {/* Period selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {periods.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setSelectedPeriodId(p.id);
              setShowReopen(false);
              loadSummaries(p.id).catch((err) => setBanner({ text: describeError(err), ok: false }));
            }}
            className={`px-3.5 py-2 rounded-xl border text-xs font-mono whitespace-nowrap transition-colors cursor-pointer ${
              p.id === selectedPeriodId
                ? 'bg-gradient-to-r from-[#165E83] to-[#2A86AE] text-white border-transparent shadow-[0_10px_20px_-12px_rgba(22,94,131,0.8)]'
                : 'bg-[var(--surface)] border-[var(--line)] text-[var(--sumi-soft)] hover:text-[var(--ai)] hover:border-[var(--ai)]/30'
            }`}
          >
            {era ? formatEraJa(p.startDate) : p.startDate} ({p.status})
          </button>
        ))}
      </div>

      {/* Summaries Table */}
      <div className="rounded-2xl bg-[var(--surface)] border border-[var(--line)] overflow-hidden shadow-[var(--shadow-sm)]">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-[var(--line)] bg-[var(--washi)]/70 text-[11px] uppercase tracking-wider text-[var(--sumi-soft)] font-bold">
            <tr>
              <th className="px-4 py-3.5">{t('payroll.userId')}</th>
              <th className="px-4 py-3.5">{t('payroll.lines')}</th>
              <th className="px-4 py-3.5 text-right">{t('payroll.grossJpy')}</th>
              <th className="px-4 py-3.5 text-right">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {summaries.map((s) => (
              <tr key={s.id} className="hover:bg-[var(--surface-soft)] transition-colors">
                <td className="px-4 py-3.5 font-mono text-xs">{s.userId.slice(0, 8)}…</td>
                <td className="px-4 py-3.5 text-xs">{s.lines.map((l) => `${l.code}:${formatYen(l.amountYen)}`).join(' · ')}</td>
                <td className="px-4 py-3.5 text-right font-mono font-bold">{formatYen(s.grossYen)}</td>
                <td className="px-4 py-3.5 text-right space-x-3">
                  <button
                    type="button"
                    onClick={() => setExplainData(s)}
                    className="text-xs font-semibold text-[var(--ai)] hover:underline cursor-pointer"
                  >
                    {t('payroll.explain')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(`/documents/wage-statement/${s.id}.pdf?era=${era}`, `wage_${s.id.slice(0, 6)}.pdf`)
                    }
                    className="text-xs font-semibold text-[var(--shu)] hover:underline cursor-pointer"
                  >
                    PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {summaries.length === 0 && (
          <div className="p-8 text-xs text-[var(--sumi-soft)] text-center">{t('common.empty')}</div>
        )}
      </div>

      {explainData && (
        <div
          className="kf-fade-in fixed inset-0 bg-[#0F1B26]/45 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setExplainData(null)}
        >
          <div
            className="w-full max-w-md kf-card p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-extrabold text-sm">{t('payroll.explain')}</h2>
            <div className="space-y-2 text-xs font-mono">
              {explainData.lines.map((l, i) => (
                <div key={i} className="flex justify-between border-b border-[var(--line)] pb-1.5">
                  <span>
                    {l.code} ({l.minutes}m × {l.rate})
                  </span>
                  <span className="font-bold">{formatYen(l.amountYen)}</span>
                </div>
              ))}
              <div className="flex justify-between font-bold text-sm pt-2">
                <span>{t('payroll.total')}</span>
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
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const user = useAppSelector((s) => s.auth.user);
  const [summary, setSummary] = useState<{
    score: number;
    ot36: {
      userId: string;
      employeeNo?: string;
      name: string;
      nameSei?: string;
      nameMei?: string;
      romaji?: string;
      otMinutes: number;
      limitMinutes: number;
      percent: number;
    }[];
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
    <div className="space-y-5">
      <PageHeader icon={ShieldCheck} title={t('nav.compliance')} tone="matcha" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {summary && (
          <div className="kf-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-sm">{t('compliance.score')}</h2>
              <span className="text-3xl font-extrabold font-mono text-[var(--matcha)]">
                {summary.score}/100
              </span>
            </div>
            <div className="space-y-2.5">
              <div className="text-xs font-bold">{t('compliance.ot36')}</div>
              {summary.ot36.map((o) => (
                <div key={o.userId} className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="truncate">
                        {isJa
                          ? `${o.nameSei ?? ''} ${o.nameMei ?? ''}`.trim() || o.name
                          : o.romaji || `${o.nameSei ?? ''} ${o.nameMei ?? ''}`.trim() || o.name}
                      </span>
                      {o.employeeNo && (
                        <span className="font-mono text-[10px] font-bold text-[var(--sumi-soft)] shrink-0">{o.employeeNo}</span>
                      )}
                    </span>
                    <span className="font-mono shrink-0">
                      {Math.round(o.otMinutes / 60)}h / {Math.round(o.limitMinutes / 60)}h ({o.percent}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--washi-deep)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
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
            <div className="text-[11px] text-[var(--sumi-soft)] pt-2.5 border-t border-[var(--line)] font-medium">
              {t('compliance.lawConfigEffective', {
                from: summary.lawConfigEffectiveFrom,
                verified: summary.lawConfigVerifiedOn,
              })}
            </div>
          </div>
        )}

        {wall && (
          <div className="kf-card p-5 space-y-3 text-center relative overflow-hidden">
            <div aria-hidden className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-[var(--yamabuki)]/15 blur-3xl" />
            <div aria-hidden className="pointer-events-none absolute -left-10 -bottom-12 h-36 w-36 rounded-full bg-[var(--ai)]/10 blur-3xl" />
            <h2 className="relative font-extrabold text-sm">{t('compliance.incomeWall')}</h2>
            <svg viewBox="0 0 220 120" className="relative w-56 mx-auto">
              <path d="M 20 105 A 90 90 0 0 1 200 105" fill="none" stroke="var(--washi-deep)" strokeWidth="16" strokeLinecap="round" />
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
            <div className="relative text-xs font-mono font-semibold">
              {t('compliance.projected', {
                projected: formatYen(wall.projectedAnnualYen),
                target: formatYen(wall.activeTargetYen),
              })}
            </div>
            <div className="relative text-xs text-[var(--sumi-soft)] font-medium">
              {t('compliance.safeWeeklyHours', { hours: wall.safeWeeklyHours })}
            </div>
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
  const user = useAppSelector((s) => s.auth.user);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [verifyRes, setVerifyRes] = useState<{ intact: boolean; checkedCount: number } | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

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
    { accessorKey: 'action', header: t('audit.action') },
    { accessorKey: 'entityType', header: t('audit.entity') },
    { accessorKey: 'actorRole', header: t('audit.role') },
    {
      accessorKey: 'hash',
      header: 'SHA-256',
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.hash.slice(0, 14)}…</span>,
    },
    {
      accessorKey: 'createdAt',
      header: t('audit.time'),
      cell: ({ row }) => <span className="font-mono text-xs">{formatJstDate(row.original.createdAt)}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader icon={ScrollText} title={t('nav.audit')}>
        {verifyError && (
          <span className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--kurenai-tint)] border border-[var(--kurenai)]/20 text-[var(--kurenai)]">
            {verifyError}
          </span>
        )}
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
        {user?.role === 'OWNER' && (
          <button
            type="button"
            onClick={async () => {
              setVerifyError(null);
              try {
                const res = await apiFetch<{ data: { intact: boolean; checkedCount: number } }>(
                  '/audit-logs/verify',
                );
                setVerifyRes(res.data);
              } catch (err) {
                const apiErr = getApiError(err);
                setVerifyError(
                  apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'),
                );
              }
            }}
            className="kf-btn-primary px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            {t('audit.verifyChain')}
          </button>
        )}
      </PageHeader>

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
      <PageHeader icon={CalendarClock} title={t('nav.myShifts')} tone="shu" />
      {shifts.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[var(--surface)] border border-dashed border-[var(--line-strong)] text-xs text-[var(--sumi-soft)] text-center">
          {t('common.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shifts.map((s) => (
            <div key={s.id} className="kf-card kf-card-lift p-4 space-y-1.5 relative overflow-hidden">
              <div aria-hidden className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-[#2A86AE] to-[#D9482B]" />
              <div className="font-bold text-sm font-mono flex items-center gap-2 pl-1">
                <span className="w-2 h-2 rounded-full bg-[var(--ai)]" />
                {formatJstDate(s.startAt)}
              </div>
              <div className="text-xs font-mono text-[var(--sumi-soft)] pl-1">
                {formatJstTime(s.startAt)} – {formatJstTime(s.endAt)} ({t('myShifts.breakMinutes', { min: s.plannedBreakMin })})
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function NotificationsPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState<
    { id: string; type: string; params?: Record<string, unknown> | null; readAt: string | null; createdAt: string }[]
  >([]);

  const load = useCallback(() => {
    apiFetch<{ data: typeof items }>('/notifications')
      .then((r) => {
        setItems(r.data);
        window.dispatchEvent(new Event('kf:notifications-changed'));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <PageHeader icon={Bell} title={t('nav.notifications')} tone="shu">
        <button
          type="button"
          onClick={async () => {
            await apiFetch('/notifications/read', { method: 'POST', body: JSON.stringify({}) });
            load();
          }}
          className="kf-btn-primary px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
        >
          {t('notifications.markAllRead')}
        </button>
      </PageHeader>
      <div className="space-y-2">
        {items.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[var(--surface)] border border-dashed border-[var(--line-strong)] text-xs text-[var(--sumi-soft)]">
            {t('common.empty')}
          </div>
        ) : (
          items.map((n) => {
            const requestType = typeof n.params?.type === 'string' ? n.params.type : null;
            return (
              <div
                key={n.id}
                className={`p-4 rounded-xl bg-[var(--surface)] border flex items-start justify-between gap-3 text-xs shadow-[var(--shadow-sm)] ${
                  n.readAt ? 'border-[var(--line)]' : 'border-[var(--ai)]/30 bg-[var(--ai-tint)]/35'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className={`w-8 h-8 rounded-xl grid place-items-center shrink-0 ${n.readAt ? 'bg-[var(--washi)] text-[var(--sumi-soft)]' : 'bg-[var(--ai-tint)] text-[var(--ai)]'}`}>
                    <Bell className="w-3.5 h-3.5" />
                  </span>
                  <div className="space-y-0.5">
                    <div className="font-semibold">
                      {t(`notifications.types.${n.type}`, { defaultValue: n.type })}
                    </div>
                    <div className="text-[var(--sumi-soft)] text-[11px]">
                      {requestType ? `${t(`requests.types.${requestType}`, { defaultValue: requestType })} · ` : ''}
                      {formatJstDate(n.createdAt)} {formatJstTime(n.createdAt)}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${
                    n.readAt
                      ? 'bg-[var(--washi)] border-[var(--line)] text-[var(--sumi-soft)]'
                      : 'bg-[var(--surface)] border-[var(--ai)]/25 text-[var(--ai)]'
                  }`}
                >
                  {n.readAt ? t('notifications.read') : t('notifications.unread')}
                </span>
              </div>
            );
          })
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
    <div className="max-w-2xl space-y-5">
      <PageHeader icon={Settings} title={t('nav.settings')} />
      <div className="kf-card p-5 space-y-1 text-sm">
        <div className="flex items-center justify-between gap-4 py-3.5 border-b border-[var(--line)]">
          <span className="font-semibold">{t('common.theme')}</span>
          <select
            value={theme}
            onChange={(e) => dispatch(setTheme(e.target.value as 'light' | 'dark' | 'system'))}
            className="kf-input w-auto px-3 py-2 text-xs cursor-pointer"
          >
            <option value="light">{t('settings.themeLight')}</option>
            <option value="dark">{t('settings.themeDark')}</option>
            <option value="system">{t('settings.themeSystem')}</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 py-3.5 border-b border-[var(--line)]">
          <span className="font-semibold">{t('common.language')}</span>
          <select
            value={i18n.language.startsWith('ja') ? 'ja' : 'en'}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            className="kf-input w-auto px-3 py-2 text-xs cursor-pointer"
          >
            <option value="en">English</option>
            <option value="ja">日本語</option>
          </select>
        </div>

        <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
          <span className="font-semibold">{t('common.eraDates')}</span>
          <input
            type="checkbox"
            checked={eraDisplay}
            onChange={(e) => dispatch(setEraDisplay(e.target.checked))}
            className="w-4 h-4 accent-[var(--ai)] cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
}
