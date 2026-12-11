import { LawConfig } from '../labor/types';
import { Instant, LocalDate, Role, RoundingMode, Yen } from '../value-objects/types';

export interface RequestContext {
  tenantId: string;
  userId: string;
  role: Role;
  storeIds: string[];
  requestId: string;
  ip?: string;
  userAgent?: string;
}

export interface Clock {
  now(): Date;
  nowIso(): Instant;
}

export interface IdGenerator {
  uuid(): string;
}

export interface Hasher {
  hashPassword(plain: string): Promise<string>;
  verifyPassword(plain: string, hash: string): Promise<boolean>;
  sha256(input: string): string;
}

export interface LawConfigProvider {
  getConfigForDate(tenantId: string, date: LocalDate): Promise<LawConfig>;
}

export interface HolidayCalendar {
  isNationalHoliday(date: LocalDate): boolean;
  isLegalHoliday(tenantId: string, date: LocalDate): Promise<boolean>;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export interface PaginationParams {
  page: number;
  pageSize: number;
  sort?: string;
  q?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
  };
}

export interface TenantEntity {
  id: string;
  nameJa: string;
  nameKana: string;
  nameEn: string;
  plan?: string;
  timezone: string;
  closingDay: number;
  payDayRule: string;
  roundingMode: RoundingMode;
  weekStart: number;
  legalHolidayWeekday: number;
  isDemo: boolean;
  settings: Record<string, unknown>;
}

export interface StoreEntity {
  id: string;
  tenantId: string;
  nameJa: string;
  nameEn: string;
  code: string;
  postalCode: string;
  prefecture: string;
  address: string;
  lat: number | null;
  lng: number | null;
  geofenceMode: 'OFF' | 'WARN' | 'BLOCK';
  geofenceRadiusM: number;
  businessHours: Record<string, unknown>;
  monthlyLaborBudgetYen: Yen;
}

export interface UserEntity {
  id: string;
  tenantId: string;
  email: string;
  passwordHash: string;
  role: Role;
  locale: 'en' | 'ja';
  nameSei: string;
  nameMei: string;
  kanaSei: string;
  kanaMei: string;
  romaji: string;
  birthDate: LocalDate;
  phone: string;
  postalCode: string;
  address: string;
  employeeNo: string;
  employmentType: 'ARUBAITO' | 'PART' | 'FULL_TIME';
  hireDate: LocalDate;
  status: 'ACTIVE' | 'ON_LEAVE' | 'RETIRED';
  pinHash: string | null;
  isStudentVisa: boolean;
  studentWeeklyLimitMin: number | null;
  contractedDaysPerWeek: number;
  incomeWallTargetYen: Yen | null;
  failedLogins: number;
  lockedUntil: Instant | null;
  storeIds: string[];
}

export interface UnitOfWork {
  withTransaction<T>(fn: () => Promise<T>): Promise<T>;
}
