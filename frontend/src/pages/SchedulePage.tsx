import { DndContext, DragEndEvent, useDraggable, useDroppable } from '@dnd-kit/core';
import { AlertTriangle, CalendarDays, CheckCircle2, Copy, ShieldCheck, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../app/store';
import { PageHeader } from '../components/ui/PageHeader';
import { formatJstDate, formatJstTime } from '../lib/date';
import { apiFetch, getApiError } from '../lib/http';

interface ShiftItem {
  id: string;
  storeId: string;
  userId: string | null;
  startAt: string;
  endAt: string;
  plannedBreakMin: number;
  status: string;
  version: number;
}

interface EmpItem {
  id: string;
  nameSei: string;
  nameMei: string;
  romaji?: string;
}

interface ViolationItem {
  code: string;
  severity: 'ERROR' | 'WARN' | 'INFO';
  employeeId: string;
  shiftIds: string[];
  date: string;
  params: Record<string, unknown>;
  suggestion?: { action: string; payload: Record<string, unknown> };
}

function DraggableShiftPill({
  shift,
  hasError,
  onSelect,
}: {
  shift: ShiftItem;
  hasError: boolean;
  onSelect: (s: ShiftItem) => void;
}) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: shift.id,
    data: { shift },
  });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => onSelect(shift)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(shift);
        }
      }}
      className={`p-2.5 rounded-xl text-xs font-mono text-white cursor-grab active:cursor-grabbing shadow-[var(--shadow-sm)] transition-shadow hover:shadow-[var(--shadow-md)] ${
        hasError
          ? 'bg-[var(--kurenai)] ring-2 ring-[var(--kurenai)]/25'
          : shift.status === 'PUBLISHED'
            ? 'bg-gradient-to-br from-[#2A86AE] to-[#165E83]'
            : 'bg-gradient-to-br from-[#7EAC57] to-[#5E8B3A]'
      }`}
    >
      <div className="font-bold">
        {formatJstTime(shift.startAt)}–{formatJstTime(shift.endAt)}
      </div>
      <div className="text-[11px] opacity-90">
        {t('schedule.shiftMeta', {
          min: shift.plannedBreakMin,
          status: t(`schedule.statuses.${shift.status}`, { defaultValue: shift.status }),
        })}
      </div>
    </div>
  );
}

function DroppableRow({
  employeeId,
  children,
}: {
  employeeId: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `emp:${employeeId}` });
  return (
    <div
      ref={setNodeRef}
      className={`p-2.5 rounded-2xl border transition-colors ${
        isOver
          ? 'border-[var(--ai)] bg-[var(--ai-tint)]/70'
          : 'border-[var(--line)] bg-[var(--surface-soft)]/70 hover:border-[var(--line-strong)]'
      }`}
    >
      {children}
    </div>
  );
}

export function SchedulePage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const activeStoreId = useAppSelector((s) => s.ui.activeStoreId);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [employees, setEmployees] = useState<EmpItem[]>([]);
  const [errors, setErrors] = useState<ViolationItem[]>([]);
  const [warnings, setWarnings] = useState<ViolationItem[]>([]);
  const [selectedShift, setSelectedShift] = useState<ShiftItem | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [rangeAnchor] = useState(() => Date.now());

  const { fromIso, toIso } = useMemo(
    () => ({
      fromIso: new Date(rangeAnchor - 2 * 86400000).toISOString(),
      toIso: new Date(rangeAnchor + 14 * 86400000).toISOString(),
    }),
    [rangeAnchor],
  );

  const describeError = useCallback(
    (err: unknown, fallbackKey: string) => {
      const apiErr = getApiError(err);
      return apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t(fallbackKey);
    },
    [t],
  );

  const loadData = useCallback(async () => {
    if (!activeStoreId) return;
    const [shRes, empRes, valRes] = await Promise.all([
      apiFetch<{ data: ShiftItem[] }>(`/shifts?storeId=${activeStoreId}&from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`),
      apiFetch<{ data: EmpItem[] }>(`/users?storeId=${activeStoreId}&pageSize=50`),
      apiFetch<{ data: { errors: ViolationItem[]; warnings: ViolationItem[] } }>('/shifts/validate', {
        method: 'POST',
        body: JSON.stringify({ storeId: activeStoreId, from: fromIso, to: toIso }),
      }),
    ]);
    setShifts(shRes.data);
    setEmployees(empRes.data);
    setErrors(valRes.data.errors);
    setWarnings(valRes.data.warnings);
  }, [activeStoreId, fromIso, toIso]);

  useEffect(() => {
    loadData().catch((err) => setBanner(describeError(err, 'errors.forbidden')));
  }, [loadData, describeError]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const shift = active.data.current?.shift as ShiftItem | undefined;
    const targetId = String(over.id);
    if (!shift || !targetId.startsWith('emp:')) return;
    const nextUserId = targetId.replace('emp:', '');
    if (nextUserId === shift.userId) return;

    try {
      await apiFetch(`/shifts/${shift.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: shift.version, userId: nextUserId }),
      });
      setBanner(t('schedule.reassigned'));
      await loadData();
    } catch (err) {
      setBanner(describeError(err, 'errors.doubleBooking'));
    }
  };

  const handleReassign = async (shift: ShiftItem, nextUserId: string | null) => {
    try {
      await apiFetch(`/shifts/${shift.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: shift.version, userId: nextUserId }),
      });
      setSelectedShift(null);
      setBanner(t('schedule.reassigned'));
      await loadData();
    } catch (err) {
      setBanner(describeError(err, 'errors.doubleBooking'));
    }
  };

  const fixBreak = async (shiftId: string, requiredMin: number) => {
    const sh = shifts.find((s) => s.id === shiftId);
    if (!sh) return;
    try {
      await apiFetch(`/shifts/${shiftId}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: sh.version, plannedBreakMin: requiredMin }),
      });
      setBanner(t('schedule.breakUpdated'));
      await loadData();
    } catch (err) {
      setBanner(describeError(err, 'errors.scheduleHasViolations'));
    }
  };

  const handleCopy = async () => {
    if (!activeStoreId) return;
    try {
      const res = await apiFetch<{ data: { createdCount: number; conflicts: string[] } }>('/schedules/copy', {
        method: 'POST',
        body: JSON.stringify({ storeId: activeStoreId, from: fromIso, to: toIso }),
      });
      setBanner(
        res.data.conflicts.length > 0
          ? t('schedule.copiedConflicts', { count: res.data.createdCount, conflicts: res.data.conflicts.length })
          : t('schedule.copied', { count: res.data.createdCount }),
      );
      await loadData();
    } catch (err) {
      setBanner(describeError(err, 'errors.scheduleHasViolations'));
    }
  };

  const handlePublish = async () => {
    if (!activeStoreId) return;
    try {
      const res = await apiFetch<{ data: { publishedCount: number } }>('/schedules/publish', {
        method: 'POST',
        body: JSON.stringify({ storeId: activeStoreId, from: fromIso, to: toIso }),
      });
      setBanner(t('schedule.published', { count: res.data.publishedCount }));
      await loadData();
    } catch (err) {
      setBanner(describeError(err, 'errors.scheduleHasViolations'));
    }
  };

  const handleSmartFill = async () => {
    if (!activeStoreId) return;
    try {
      const res = await apiFetch<{ data: { suggestions: { userName: string; reason: string }[] } }>(
        '/schedules/smart-fill',
        {
          method: 'POST',
          body: JSON.stringify({ storeId: activeStoreId, from: fromIso, to: toIso }),
        },
      );
      setBanner(t('schedule.smartFillReady', { count: res.data.suggestions.length }));
    } catch (err) {
      setBanner(describeError(err, 'errors.scheduleHasViolations'));
    }
  };

  const errorShiftIds = new Set(errors.flatMap((e) => e.shiftIds));

  return (
    <div className="space-y-4">
      <PageHeader icon={CalendarDays} title={t('nav.schedule')}>
        <button
          type="button"
          onClick={handleSmartFill}
          className="kf-btn-soft px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[var(--ai)]" />
          {t('schedule.smartFill')}
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="kf-btn-soft px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-[var(--ai)]" />
          {t('schedule.copyLastWeek')}
        </button>
        <button
          type="button"
          disabled={errors.length > 0}
          onClick={handlePublish}
          className="kf-btn-primary px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          {t('schedule.publish')}
        </button>
      </PageHeader>

      {banner && (
        <div className="p-3.5 rounded-2xl bg-[var(--ai-tint)] border border-[var(--ai)]/15 text-[var(--ai)] text-xs font-semibold">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Shift Board */}
        <div className="lg:col-span-8 kf-card p-4 space-y-2.5">
          <DndContext onDragEnd={handleDragEnd}>
            {employees.map((emp) => {
              const empShifts = shifts.filter((s) => s.userId === emp.id);
              const initials = `${emp.nameSei.slice(0, 1)}${emp.nameMei.slice(0, 1)}`;
              return (
                <DroppableRow key={emp.id} employeeId={emp.id}>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="w-44 shrink-0 flex items-center gap-2.5 text-xs font-bold">
                      <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white text-[10px] font-extrabold grid place-items-center shrink-0">
                        {initials}
                      </span>
                      <span className="truncate">
                        {isJa ? `${emp.nameSei} ${emp.nameMei}` : emp.romaji || `${emp.nameSei} ${emp.nameMei}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 flex-1">
                      {empShifts.map((sh) => (
                        <div key={sh.id} className="space-y-1">
                          <div className="text-[10px] text-[var(--sumi-soft)] font-mono font-semibold">{formatJstDate(sh.startAt)}</div>
                          <DraggableShiftPill
                            shift={sh}
                            hasError={errorShiftIds.has(sh.id)}
                            onSelect={setSelectedShift}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </DroppableRow>
              );
            })}
          </DndContext>
        </div>

        {/* Live Validation Panel */}
        <div className="lg:col-span-4 kf-card p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="kf-icon-tile w-8 h-8 bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <h2 className="text-sm font-extrabold">{t('schedule.complianceGuard')}</h2>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold text-white ${
                errors.length > 0 ? 'bg-[var(--kurenai)]' : 'bg-[var(--matcha)]'
              }`}
            >
              {t('schedule.summaryBadge', { errors: errors.length, warnings: warnings.length })}
            </span>
          </div>

          {errors.length === 0 && warnings.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[var(--matcha)] font-semibold p-3 rounded-xl bg-[var(--matcha-tint)] border border-[var(--matcha)]/20">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t('schedule.noErrors')}</span>
            </div>
          ) : (
            <div className="space-y-2">
              {[...errors, ...warnings].map((v, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs space-y-2 ${
                    v.severity === 'ERROR'
                      ? 'border-[var(--kurenai)]/35 bg-[var(--kurenai-tint)]/70'
                      : 'border-[var(--yamabuki)]/40 bg-[var(--yamabuki-tint)]/70'
                  }`}
                >
                  <div className={`font-bold flex items-center gap-1.5 ${v.severity === 'ERROR' ? 'text-[var(--kurenai)]' : 'text-[var(--warn-text)]'}`}>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{v.code}</span>
                  </div>
                  <p className="text-[var(--sumi)]/80 leading-relaxed">{t(`violations.${v.code}`, v.params)}</p>
                  {v.suggestion?.action === 'ADD_BREAK' && (
                    <button
                      type="button"
                      onClick={() =>
                        fixBreak(
                          String(v.suggestion!.payload.shiftId),
                          Number(v.suggestion!.payload.plannedBreakMinutes),
                        )
                      }
                      className="kf-btn-primary px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      {t('schedule.fixBreak')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Keyboard Accessible Shift Reassign Modal (WCAG 2.2 AA alternative to Drag-and-Drop) */}
      {selectedShift && (
        <div
          className="kf-fade-in fixed inset-0 bg-[#0F1B26]/45 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedShift(null)}
        >
          <div
            className="w-full max-w-sm kf-card p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-extrabold text-sm">{t('schedule.moveEditShift')}</h3>
            <div className="text-xs font-mono text-[var(--ai)] bg-[var(--ai-tint)] px-3 py-2 rounded-xl">
              {formatJstDate(selectedShift.startAt)} {formatJstTime(selectedShift.startAt)}–
              {formatJstTime(selectedShift.endAt)}
            </div>
            <label className="block text-xs space-y-1.5">
              <span className="font-bold text-[var(--sumi-soft)]">{t('schedule.assignEmployee')}</span>
              <select
                value={selectedShift.userId || ''}
                onChange={(e) => handleReassign(selectedShift, e.target.value || null)}
                className="kf-input px-3 py-2.5 text-sm cursor-pointer"
              >
                <option value="">{t('schedule.unassigned')}</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {isJa ? `${emp.nameSei} ${emp.nameMei}` : emp.romaji || `${emp.nameSei} ${emp.nameMei}`}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setSelectedShift(null)}
              className="kf-btn-soft w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
