export function pinForEmployeeNo(employeeNo: string): string {
  const normalized = employeeNo.trim().toUpperCase();
  const emp = /^EMP-(\d+)$/.exec(normalized);
  if (emp) {
    const n = Number(emp[1]);
    if (n >= 1 && n <= 8999) return String(1000 + n);
  }
  const prefixed = /^([A-Z]+)-(\d+)$/.exec(normalized);
  if (prefixed) {
    const base = prefixed[1] === 'KH' ? 2000 : prefixed[1] === 'IZ' ? 3000 : 4000;
    const n = Number(prefixed[2]);
    if (n >= 1 && n <= 999) return String(base + n);
  }
  let hash = 0;
  for (const ch of normalized) hash = (hash * 31 + ch.charCodeAt(0)) % 9000;
  return String(5000 + hash);
}

export function nextEmployeeNo(existing: Iterable<string>): string {
  const used = new Set<string>();
  for (const no of existing) used.add(no.trim().toUpperCase());
  for (let n = 1; n <= 999; n++) {
    const candidate = `EMP-${String(n).padStart(3, '0')}`;
    if (!used.has(candidate)) return candidate;
  }
  for (let n = 1000; n <= 8999; n++) {
    const candidate = `EMP-${n}`;
    if (!used.has(candidate)) return candidate;
  }
  throw new Error('Exhausted employee numbers');
}
