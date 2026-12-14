export interface OfflineClockItem {
  idempotencyKey: string;
  action: 'CLOCK_IN' | 'BREAK_START' | 'BREAK_END' | 'CLOCK_OUT';
  clientReportedAt: string;
  storeId?: string;
  shiftId?: string;
}

const QUEUE_KEY = 'kf_offline_clock_queue';

export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function getOfflineClockQueue(): OfflineClockItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineClockItem[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineClock(item: OfflineClockItem): OfflineClockItem[] {
  const q = getOfflineClockQueue();
  q.push(item);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  return q;
}

export function clearOfflineClockQueue(): void {
  localStorage.removeItem(QUEUE_KEY);
}

export function saveOfflineClockQueue(items: OfflineClockItem[]): void {
  if (items.length === 0) {
    clearOfflineClockQueue();
    return;
  }
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}
