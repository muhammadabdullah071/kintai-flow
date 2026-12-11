import { DndContext, DragEndEvent, useDraggable, useDroppable } from '@dnd-kit/core';
import { AlertTriangle, CheckCircle2, Copy, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../app/store';
import { formatJstDate, formatJstTime } from '../lib/date';
import { apiFetch } from '../lib/http';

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
      className={`p-2 rounded-lg text-xs font-mono text-white cursor-grab active:cursor-grabbing shadow-sm ${
        hasError ? 'bg-[var(--kurenai)] ring-2 ring-red-300' : shift.status === 'PUBLISHED' ? 'bg-[var(--ai)]' : 'bg-[var(--matcha)]'
      }`}
    >
      <div className="font-bold">
        {formatJstTime(shift.startAt)}–{formatJstTime(shift.endAt)}
      </div>
      <div className="text-[11px] opacity-90">
        {shift.plannedBreakMin}m brk · {shift.status}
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
      className={`p-2 rounded-xl border transition-colors ${
        isOver ? 'border-[var(--ai)] bg-[var(--ai)]/5' : 'border-black/10 dark:border-white/10'
      }`}
    >
      {children}
    </div>
  );
}

export function SchedulePage() {
  const { t } = useTranslation();
  const activeStoreId = useAppSelector((s) => s.ui.activeStoreId);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [employees, setEmployees] = useState<EmpItem[]>([]);
  const [errors, setErrors] = useState<ViolationItem[]>([]);
  const [warnings, setWarnings] = useState<ViolationItem[]>([]);
  const [selectedShift, setSelectedShift] = useState<ShiftItem | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const now = new Date();
  const fromIso = new Date(now.getTime() - 2 * 86400000).toISOString();
  const toIso = new Date(now.getTime() + 14 * 86400000).toISOString();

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
    loadData().catch(() => {});
  }, [loadData]);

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
      setBanner('Shift reassigned');
      await loadData();
    } catch {
      setBanner('Cannot reassign: double-booking or conflict');
    }
  };

  const fixBreak = async (shiftId: string, requiredMin: number) => {
    const sh = shifts.find((s) => s.id === shiftId);
    if (!sh) return;
    await apiFetch(`/shifts/${shiftId}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: sh.version, plannedBreakMin: requiredMin }),
    });
    setBanner('Break updated');
    await loadData();
  };

  const handlePublish = async () => {
    if (!activeStoreId) return;
    try {
      const res = await apiFetch<{ data: { publishedCount: number } }>('/schedules/publish', {
        method: 'POST',
        body: JSON.stringify({ storeId: activeStoreId, from: fromIso, to: toIso }),
      });
      setBanner(`Published ${res.data.publishedCount} shifts`);
      await loadData();
    } catch {
      setBanner(t('errors.scheduleHasViolations'));
    }
  };

  const handleSmartFill = async () => {
    if (!activeStoreId) return;
    const res = await apiFetch<{ data: { suggestions: { userName: string; reason: string }[] } }>(
      '/schedules/smart-fill',
      {
        method: 'POST',
        body: JSON.stringify({ storeId: activeStoreId, from: fromIso, to: toIso }),
      },
    );
    setBanner(`Smart-fill ready: ${res.data.suggestions.length} open shift suggestion(s)`);
  };

  const errorShiftIds = new Set(errors.flatMap((e) => e.shiftIds));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('nav.schedule')}</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSmartFill}
            className="px-3 py-2 rounded-xl border border-black/15 bg-[var(--surface)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {t('schedule.smartFill')}
          </button>
          <button
            type="button"
            onClick={() => activeStoreId && apiFetch('/schedules/copy', { method: 'POST', body: JSON.stringify({ storeId: activeStoreId, from: fromIso, to: toIso }) }).then(loadData)}
            className="px-3 py-2 rounded-xl border border-black/15 bg-[var(--surface)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            {t('schedule.copyLastWeek')}
          </button>
          <button
            type="button"
            disabled={errors.length > 0}
            onClick={handlePublish}
            className="px-4 py-2 rounded-xl bg-[var(--ai)] text-white text-xs font-semibold disabled:opacity-40"
          >
            {t('schedule.publish')}
          </button>
        </div>
      </div>

      {banner && (
        <div className="p-3 rounded-xl bg-[var(--ai)]/10 text-[var(--ai)] text-xs font-semibold">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Shift Board */}
        <div className="lg:col-span-8 space-y-3">
          <DndContext onDragEnd={handleDragEnd}>
            {employees.map((emp) => {
              const empShifts = shifts.filter((s) => s.userId === emp.id);
              return (
                <DroppableRow key={emp.id} employeeId={emp.id}>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="w-40 shrink-0 text-xs font-bold">
                      {emp.nameSei} {emp.nameMei}
                    </div>
                    <div className="flex flex-wrap gap-2 flex-1">
                      {empShifts.slice(0, 6).map((sh) => (
                        <div key={sh.id} className="space-y-1">
                          <div className="text-[10px] opacity-60 font-mono">{formatJstDate(sh.startAt)}</div>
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
        <div className="lg:col-span-4 rounded-2xl bg-[var(--surface)] border border-black/10 p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Compliance Guard</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold text-white ${
                errors.length > 0 ? 'bg-[var(--kurenai)]' : 'bg-[var(--matcha)]'
              }`}
            >
              {errors.length} ERR / {warnings.length} WARN
            </span>
          </div>

          {errors.length === 0 && warnings.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[var(--matcha)] font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('schedule.noErrors')}</span>
            </div>
          ) : (
            <div className="space-y-2">
              {[...errors, ...warnings].map((v, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs space-y-2 ${
                    v.severity === 'ERROR'
                      ? 'border-[var(--kurenai)] bg-[var(--kurenai)]/5'
                      : 'border-[var(--yamabuki)] bg-[var(--yamabuki)]/5'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{v.code}</span>
                  </div>
                  <p className="opacity-80">{t(`violations.${v.code}`, v.params)}</p>
                  {v.suggestion?.action === 'ADD_BREAK' && (
                    <button
                      type="button"
                      onClick={() =>
                        fixBreak(
                          String(v.suggestion!.payload.shiftId),
                          Number(v.suggestion!.payload.plannedBreakMinutes),
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-[var(--ai)] text-white font-semibold"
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
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedShift(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[var(--surface)] p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm">Move / Edit Shift</h3>
            <div className="text-xs font-mono opacity-80">
              {formatJstDate(selectedShift.startAt)} {formatJstTime(selectedShift.startAt)}–
              {formatJstTime(selectedShift.endAt)}
            </div>
            <label className="block text-xs space-y-1">
              <span>Assign Employee</span>
              <select
                value={selectedShift.userId || ''}
                onChange={async (e) => {
                  await apiFetch(`/shifts/${selectedShift.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      version: selectedShift.version,
                      userId: e.target.value || null,
                    }),
                  });
                  setSelectedShift(null);
                  await loadData();
                }}
                className="w-full px-3 py-2 rounded-lg border border-black/15 bg-transparent"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.nameSei} {emp.nameMei}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setSelectedShift(null)}
              className="w-full py-2 rounded-lg border border-black/15 text-xs font-semibold"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
