import crypto from 'crypto';
import { calculateEmployeePeriodPayroll } from '../../../domain/labor/calculator';
import { DEFAULT_LAW_CONFIG } from '../../../domain/labor/defaultConfig';
import { Hasher } from '../../../domain/ports';
import { InMemoryRepositories } from '../in-memory/InMemoryRepositories';
import { hashPasswordBcrypt, sha256Hex } from '../../security/jwt';

function deterministicUuid(seed: string): string {
  const hex = crypto.createHash('md5').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export async function seedDemoData(
  repos: InMemoryRepositories,
  hasher: Hasher = {
    hashPassword: hashPasswordBcrypt,
    verifyPassword: async () => true,
    sha256: sha256Hex,
  },
): Promise<{ demoTenantId: string; tenant2Id: string; tenant3Id: string }> {
  repos.clearAll();
  const demoPassHash = await hasher.hashPassword('DemoPass2026!');
  const pinHash = await hasher.hashPassword('1234');

  const now = new Date();
  const isoDay = (offsetDays: number, hourUtc = 0, min = 0) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays, hourUtc, min, 0));
    return d.toISOString();
  };
  const localDay = (offsetDays: number) => isoDay(offsetDays).slice(0, 10);

  // TENANT 1: Cafe Sakura Co., Ltd. (Demo Tenant)
  const t1 = deterministicUuid('tenant-sakura');
  await repos.createTenant({
    id: t1,
    nameJa: '株式会社カフェさくら',
    nameKana: 'カブシキガイシャカフェサクラ',
    nameEn: 'Cafe Sakura Co., Ltd.',
    plan: 'PRO',
    timezone: 'Asia/Tokyo',
    closingDay: 0,
    payDayRule: 'NEXT_MONTH_25',
    roundingMode: 'HALF_UP',
    weekStart: 0,
    legalHolidayWeekday: 0,
    isDemo: true,
    settings: { specialClause36Enabled: false },
  });

  const s1Shibuya = deterministicUuid('store-sakura-shibuya');
  const s1Shinjuku = deterministicUuid('store-sakura-shinjuku');
  await repos.createStore({
    id: s1Shibuya,
    tenantId: t1,
    nameJa: 'カフェさくら 渋谷店',
    nameEn: 'Cafe Sakura Shibuya',
    code: 'sakura-shibuya',
    postalCode: '150-0002',
    prefecture: 'Tokyo',
    address: '東京都渋谷区渋谷2-21-1',
    lat: 35.658034,
    lng: 139.701636,
    geofenceMode: 'WARN',
    geofenceRadiusM: 200,
    businessHours: { open: '07:00', close: '23:30' },
    monthlyLaborBudgetYen: 1700000,
  });
  await repos.createStore({
    id: s1Shinjuku,
    tenantId: t1,
    nameJa: 'カフェさくら 新宿店',
    nameEn: 'Cafe Sakura Shinjuku',
    code: 'sakura-shinjuku',
    postalCode: '160-0022',
    prefecture: 'Tokyo',
    address: '東京都新宿区新宿3-38-1',
    lat: 35.689592,
    lng: 139.700413,
    geofenceMode: 'OFF',
    geofenceRadiusM: 200,
    businessHours: { open: '07:00', close: '23:00' },
    monthlyLaborBudgetYen: 1400000,
  });

  const posBarista = deterministicUuid('pos-barista');
  const posCashier = deterministicUuid('pos-cashier');
  const posKitchen = deterministicUuid('pos-kitchen');
  const posHall = deterministicUuid('pos-hall');
  await repos.createPosition({ id: posBarista, tenantId: t1, nameJa: 'バリスタ', nameEn: 'Barista', color: '#165E83' });
  await repos.createPosition({ id: posCashier, tenantId: t1, nameJa: 'レジ', nameEn: 'Cashier', color: '#5E8B3A' });
  await repos.createPosition({ id: posKitchen, tenantId: t1, nameJa: 'キッチン', nameEn: 'Kitchen', color: '#D9482B' });
  await repos.createPosition({ id: posHall, tenantId: t1, nameJa: 'ホール', nameEn: 'Hall', color: '#E0A100' });

  // Staff for Tenant 1
  const ownerId = deterministicUuid('user-sakura-owner');
  const managerId = deterministicUuid('user-sakura-manager');
  const kenjiId = deterministicUuid('user-sakura-staff-kenji');
  const meiId = deterministicUuid('user-sakura-staff-mei');
  const harukiId = deterministicUuid('user-sakura-staff-haruki');
  const aoiId = deterministicUuid('user-sakura-staff-aoi');
  const yunaId = deterministicUuid('user-sakura-staff-yuna');

  const minorBirthYear = now.getUTCFullYear() - 17;
  const t1Users = [
    {
      id: ownerId,
      email: 'owner@demo.kintai.example',
      role: 'OWNER' as const,
      sei: '田中', mei: '一郎', kSei: 'たなか', kMei: 'いちろう', romaji: 'Tanaka Ichiro',
      birth: '1980-05-12', no: 'EMP-001', type: 'FULL_TIME' as const, wage: 2200,
      stores: [s1Shibuya, s1Shinjuku], student: false, wall: null, days: 5,
    },
    {
      id: managerId,
      email: 'manager@demo.kintai.example',
      role: 'MANAGER' as const,
      sei: '佐藤', mei: '健太郎', kSei: 'さとう', kMei: 'けんたろう', romaji: 'Sato Kentaro',
      birth: '1993-08-21', no: 'EMP-002', type: 'FULL_TIME' as const, wage: 1850,
      stores: [s1Shibuya, s1Shinjuku], student: false, wall: null, days: 5,
    },
    {
      id: kenjiId,
      email: 'staff@demo.kintai.example',
      role: 'STAFF' as const,
      sei: '佐藤', mei: '健', kSei: 'さとう', kMei: 'けん', romaji: 'Sato Kenji',
      birth: '2004-04-15', no: 'EMP-003', type: 'ARUBAITO' as const, wage: 1350,
      stores: [s1Shibuya], student: false, wall: 1230000, days: 4,
    },
    {
      id: meiId,
      email: 'mei@demo.kintai.example',
      role: 'STAFF' as const,
      sei: '高橋', mei: 'メイ', kSei: 'たかはし', kMei: 'めい', romaji: 'Takahashi Mei',
      birth: '1991-11-03', no: 'EMP-004', type: 'PART' as const, wage: 1300,
      stores: [s1Shibuya], student: false, wall: 1030000, days: 3,
    },
    {
      id: harukiId,
      email: 'haruki@demo.kintai.example',
      role: 'STAFF' as const,
      sei: '鈴木', mei: 'ハルキ', kSei: 'すずき', kMei: 'はるき', romaji: 'Suzuki Haruki',
      birth: `${minorBirthYear}-09-10`, no: 'EMP-005', type: 'ARUBAITO' as const, wage: 1280,
      stores: [s1Shibuya], student: false, wall: null, days: 2,
    },
    {
      id: aoiId,
      email: 'aoi@demo.kintai.example',
      role: 'STAFF' as const,
      sei: '林', mei: 'アオイ', kSei: 'はやし', kMei: 'あおい', romaji: 'Hayashi Aoi',
      birth: '2003-02-18', no: 'EMP-006', type: 'ARUBAITO' as const, wage: 1320,
      stores: [s1Shibuya, s1Shinjuku], student: true, wall: 1030000, days: 4,
    },
    {
      id: yunaId,
      email: 'yuna@demo.kintai.example',
      role: 'STAFF' as const,
      sei: '渡辺', mei: 'ユナ', kSei: 'わたなべ', kMei: 'ゆな', romaji: 'Watanabe Yuna',
      birth: '2001-07-29', no: 'EMP-007', type: 'ARUBAITO' as const, wage: 1400,
      stores: [s1Shinjuku], student: false, wall: 1300000, days: 4,
    },
  ];

  for (const u of t1Users) {
    await repos.createUser({
      id: u.id,
      tenantId: t1,
      email: u.email,
      passwordHash: demoPassHash,
      role: u.role,
      locale: 'ja',
      nameSei: u.sei,
      nameMei: u.mei,
      kanaSei: u.kSei,
      kanaMei: u.kMei,
      romaji: u.romaji,
      birthDate: u.birth,
      phone: '090-1234-5678',
      postalCode: '150-0002',
      address: '東京都渋谷区',
      employeeNo: u.no,
      employmentType: u.type,
      hireDate: '2025-04-01',
      status: 'ACTIVE',
      pinHash,
      isStudentVisa: u.student,
      studentWeeklyLimitMin: u.student ? 1680 : null,
      contractedDaysPerWeek: u.days,
      incomeWallTargetYen: u.wall,
      failedLogins: 0,
      lockedUntil: null,
      storeIds: u.stores,
    });
    await repos.addWage({
      id: deterministicUuid(`wage-${u.id}`),
      tenantId: t1,
      userId: u.id,
      hourlyYen: u.wage,
      effectiveFrom: '2026-10-01',
      effectiveTo: null,
      kind: 'REGULAR',
      reason: 'FY2026 Tokyo minimum wage revision',
    });
    await repos.addAllowance({
      id: deterministicUuid(`allow-${u.id}`),
      tenantId: t1,
      userId: u.id,
      type: 'TRANSPORT',
      amountYen: 600,
      unit: 'PER_DAY',
      capYen: 15000,
      effectiveFrom: '2026-01-01',
    });
  }

  // Leave grants (5-day obligation warning for Mei: 10d granted 10.5 months ago, only 2d taken)
  const tenMonthsAgo = localDay(-315);
  const twoYearsLater = `${Number(tenMonthsAgo.slice(0, 4)) + 2}${tenMonthsAgo.slice(4)}`;
  const gMeiId = deterministicUuid('grant-mei-1');
  await repos.createLeaveGrant({
    id: gMeiId,
    tenantId: t1,
    userId: meiId,
    grantedOn: tenMonthsAgo,
    days: 10,
    expiresOn: twoYearsLater,
    source: 'AUTO',
  });
  await repos.createLeaveUsage({
    id: deterministicUuid('usage-mei-1'),
    tenantId: t1,
    grantId: gMeiId,
    requestId: null,
    usedOn: localDay(-120),
    days: 2,
  });

  // 2 months of historical attendance & shifts + upcoming 2 weeks
  for (let d = -55; d <= 14; d++) {
    const dayStr = localDay(d);
    const isPast = d < 0;

    // Kenji shifts (with overtime & late night)
    if (d % 7 !== 0 && d % 7 !== 3) {
      const shId = deterministicUuid(`shift-kenji-${d}`);
      const startAt = isoDay(d, 8, 0); // 17:00 JST
      const endAt = isoDay(d, 14, 30); // 23:30 JST
      await repos.createShift({
        id: shId,
        tenantId: t1,
        storeId: s1Shibuya,
        userId: kenjiId,
        positionId: posBarista,
        startAt,
        endAt,
        plannedBreakMin: 45,
        note: '',
        status: d <= 7 ? 'PUBLISHED' : 'DRAFT',
        version: 1,
        publishedAt: d <= 7 ? isoDay(-10, 0, 0) : null,
        publishedVersion: d <= 7 ? 1 : null,
      });

      if (isPast) {
        const attId = deterministicUuid(`att-kenji-${d}`);
        const calc = calculateEmployeePeriodPayroll(
          [
            {
              id: attId,
              employeeId: kenjiId,
              start: startAt,
              end: endAt,
              breaks: [{ start: isoDay(d, 10, 0), end: isoDay(d, 10, 45) }],
              isLegalHoliday: false,
              hourlyYen: 1350,
            },
          ],
          DEFAULT_LAW_CONFIG,
          { timeZone: 'Asia/Tokyo', weekStart: 0, roundingMode: 'HALF_UP' },
        );
        const dayRes = calc.dayResults[0];
        await repos.createAttendance({
          id: attId,
          tenantId: t1,
          storeId: s1Shibuya,
          userId: kenjiId,
          shiftId: shId,
          businessDate: dayStr,
          clockInAt: startAt,
          clockOutAt: endAt,
          status: d < -30 ? 'LOCKED' : 'APPROVED',
          source: d % 4 === 0 ? 'KIOSK' : 'WEB',
          clientReportedAt: startAt,
          geoDistanceM: 25,
          flags: d === -5 ? ['LATE'] : [],
          netMinutes: dayRes.netMinutes,
          nightMinutes: dayRes.nightMinutes,
          otMinutes: d >= -25 ? 95 : 0, // Kenji near 45h 36-agreement cap
          version: 1,
        });
      }
    }

    // Mei daytime shifts (near 103万 income wall)
    if (d % 7 === 1 || d % 7 === 3 || d % 7 === 5) {
      const shId = deterministicUuid(`shift-mei-${d}`);
      const startAt = isoDay(d, 0, 0); // 09:00 JST
      const endAt = isoDay(d, 5, 30); // 14:30 JST
      await repos.createShift({
        id: shId,
        tenantId: t1,
        storeId: s1Shibuya,
        userId: meiId,
        positionId: posCashier,
        startAt,
        endAt,
        plannedBreakMin: 0,
        note: '',
        status: d <= 7 ? 'PUBLISHED' : 'DRAFT',
        version: 1,
        publishedAt: d <= 7 ? isoDay(-10, 0, 0) : null,
        publishedVersion: d <= 7 ? 1 : null,
      });
      if (isPast) {
        await repos.createAttendance({
          id: deterministicUuid(`att-mei-${d}`),
          tenantId: t1,
          storeId: s1Shibuya,
          userId: meiId,
          shiftId: shId,
          businessDate: dayStr,
          clockInAt: startAt,
          clockOutAt: endAt,
          status: d < -30 ? 'LOCKED' : 'APPROVED',
          source: 'WEB',
          clientReportedAt: startAt,
          geoDistanceM: 18,
          flags: [],
          netMinutes: 330,
          nightMinutes: 0,
          otMinutes: 0,
          version: 1,
        });
      }
    }
  }

  // Planted learning moments in Draft upcoming week:
  // 1) Break violation on Kenji (6h30 shift with only 30m break)
  await repos.createShift({
    id: deterministicUuid('shift-planted-break-err'),
    tenantId: t1,
    storeId: s1Shibuya,
    userId: kenjiId,
    positionId: posBarista,
    startAt: isoDay(10, 0, 0),
    endAt: isoDay(10, 6, 30),
    plannedBreakMin: 30,
    note: 'Planted break violation',
    status: 'DRAFT',
    version: 1,
    publishedAt: null,
    publishedVersion: null,
  });

  // 2) Minor (Haruki) scheduled into night window 20:00-23:00 JST
  await repos.createShift({
    id: deterministicUuid('shift-planted-minor-night'),
    tenantId: t1,
    storeId: s1Shibuya,
    userId: harukiId,
    positionId: posHall,
    startAt: isoDay(11, 11, 0), // 20:00 JST
    endAt: isoDay(11, 14, 0), // 23:00 JST
    plannedBreakMin: 0,
    note: 'Planted minor night violation',
    status: 'DRAFT',
    version: 1,
    publishedAt: null,
    publishedVersion: null,
  });

  // Pending requests
  await repos.createShiftRequest({
    id: deterministicUuid('req-paid-leave-mei'),
    tenantId: t1,
    type: 'PAID_LEAVE',
    status: 'PENDING_MANAGER',
    requesterId: meiId,
    targetUserId: null,
    shiftId: null,
    counterShiftId: null,
    dates: [localDay(6)],
    reason: 'School parent conference (学校行事)',
    managerId: null,
    managerComment: null,
    decidedAt: null,
    expiresAt: isoDay(5, 0, 0),
    version: 1,
    createdAt: isoDay(-1, 2, 0),
  });

  await repos.createShiftRequest({
    id: deterministicUuid('req-swap-kenji'),
    tenantId: t1,
    type: 'SWAP',
    status: 'PENDING_MANAGER',
    requesterId: kenjiId,
    targetUserId: aoiId,
    shiftId: deterministicUuid('shift-kenji-2'),
    counterShiftId: null,
    dates: [localDay(2)],
    reason: 'University seminar',
    managerId: null,
    managerComment: null,
    decidedAt: null,
    expiresAt: isoDay(1, 0, 0),
    version: 1,
    createdAt: isoDay(-1, 4, 0),
  });

  // Payroll periods: 1 CONFIRMED (closed) + 1 OPEN (current)
  const lastMonthStart = localDay(-60);
  const lastMonthEnd = localDay(-31);
  const curMonthStart = localDay(-30);
  const curMonthEnd = localDay(0);

  await repos.createPayrollPeriod({
    id: deterministicUuid('period-closed'),
    tenantId: t1,
    storeId: s1Shibuya,
    startDate: lastMonthStart,
    endDate: lastMonthEnd,
    payDate: localDay(-10),
    status: 'CONFIRMED',
    confirmedBy: ownerId,
    confirmedAt: isoDay(-28, 3, 0),
  });
  await repos.createPayrollPeriod({
    id: deterministicUuid('period-open'),
    tenantId: t1,
    storeId: s1Shibuya,
    startDate: curMonthStart,
    endDate: curMonthEnd,
    payDate: localDay(25),
    status: 'OPEN',
    confirmedBy: null,
    confirmedAt: null,
  });

  // Audit entries for Tenant 1
  await repos.appendAuditLog(
    {
      id: deterministicUuid('audit-1'),
      tenantId: t1,
      actorId: ownerId,
      actorRole: 'OWNER',
      action: 'TENANT_SEED',
      entityType: 'tenant',
      entityId: t1,
      before: null,
      after: { nameEn: 'Cafe Sakura Co., Ltd.' },
      reason: 'Initial demo tenant bootstrap',
      ip: '127.0.0.1',
      userAgent: 'SeedScript/1.0',
      requestId: 'seed_01',
      createdAt: isoDay(-60, 0, 0),
    },
    hasher.sha256,
  );
  await repos.appendAuditLog(
    {
      id: deterministicUuid('audit-2'),
      tenantId: t1,
      actorId: managerId,
      actorRole: 'MANAGER',
      action: 'ATTENDANCE_EDIT',
      entityType: 'attendance',
      entityId: deterministicUuid('att-kenji--5'),
      before: { clockOutAt: isoDay(-5, 13, 30) },
      after: { clockOutAt: isoDay(-5, 14, 30) },
      reason: 'FORGOT_CLOCK: Staff forgot to clock out after closing',
      ip: '127.0.0.1',
      userAgent: 'SeedScript/1.0',
      requestId: 'seed_02',
      createdAt: isoDay(-4, 1, 0),
    },
    hasher.sha256,
  );

  // TENANT 2: Konbini Hikari (Osaka)
  const t2 = deterministicUuid('tenant-konbini');
  await repos.createTenant({
    id: t2,
    nameJa: 'コンビニひかり',
    nameKana: 'コンビニヒカリ',
    nameEn: 'Konbini Hikari',
    plan: 'STANDARD',
    timezone: 'Asia/Tokyo',
    closingDay: 0,
    payDayRule: 'NEXT_MONTH_25',
    roundingMode: 'HALF_UP',
    weekStart: 0,
    legalHolidayWeekday: 0,
    isDemo: false,
    settings: {},
  });
  const s2 = deterministicUuid('store-konbini-namba');
  await repos.createStore({
    id: s2,
    tenantId: t2,
    nameJa: 'コンビニひかり 大阪難波店',
    nameEn: 'Konbini Hikari Osaka Namba',
    code: 'hikari-namba',
    postalCode: '542-0076',
    prefecture: 'Osaka',
    address: '大阪府大阪市中央区難波5-1-60',
    lat: 34.6627,
    lng: 135.5013,
    geofenceMode: 'OFF',
    geofenceRadiusM: 150,
    businessHours: { open: '00:00', close: '24:00' },
    monthlyLaborBudgetYen: 2100000,
  });
  await repos.createUser({
    id: deterministicUuid('user-konbini-mgr'),
    tenantId: t2,
    email: 'manager@konbini.example',
    passwordHash: demoPassHash,
    role: 'OWNER',
    locale: 'ja',
    nameSei: '山本',
    nameMei: '大輔',
    kanaSei: 'やまもと',
    kanaMei: 'だいすけ',
    romaji: 'Yamamoto Daisuke',
    birthDate: '1988-03-14',
    phone: '06-6000-1111',
    postalCode: '542-0076',
    address: '大阪市中央区',
    employeeNo: 'KH-001',
    employmentType: 'FULL_TIME',
    hireDate: '2024-04-01',
    status: 'ACTIVE',
    pinHash,
    isStudentVisa: false,
    studentWeeklyLimitMin: null,
    contractedDaysPerWeek: 5,
    incomeWallTargetYen: null,
    failedLogins: 0,
    lockedUntil: null,
    storeIds: [s2],
  });

  // TENANT 3: Izakaya Tsukimi (Fukuoka)
  const t3 = deterministicUuid('tenant-izakaya');
  await repos.createTenant({
    id: t3,
    nameJa: '居酒屋つきみ',
    nameKana: 'イザカヤツキミ',
    nameEn: 'Izakaya Tsukimi',
    plan: 'STANDARD',
    timezone: 'Asia/Tokyo',
    closingDay: 0,
    payDayRule: 'NEXT_MONTH_25',
    roundingMode: 'HALF_UP',
    weekStart: 0,
    legalHolidayWeekday: 0,
    isDemo: false,
    settings: {},
  });
  const s3 = deterministicUuid('store-izakaya-tenjin');
  await repos.createStore({
    id: s3,
    tenantId: t3,
    nameJa: '居酒屋つきみ 福岡天神店',
    nameEn: 'Izakaya Tsukimi Fukuoka Tenjin',
    code: 'tsukimi-tenjin',
    postalCode: '810-0001',
    prefecture: 'Fukuoka',
    address: '福岡県福岡市中央区天神2-1-1',
    lat: 33.5902,
    lng: 130.4017,
    geofenceMode: 'OFF',
    geofenceRadiusM: 150,
    businessHours: { open: '17:00', close: '03:00' },
    monthlyLaborBudgetYen: 1350000,
  });
  await repos.createUser({
    id: deterministicUuid('user-izakaya-mgr'),
    tenantId: t3,
    email: 'manager@izakaya.example',
    passwordHash: demoPassHash,
    role: 'OWNER',
    locale: 'ja',
    nameSei: '中村',
    nameMei: '蓮',
    kanaSei: 'なかむら',
    kanaMei: 'れん',
    romaji: 'Nakamura Ren',
    birthDate: '1990-09-22',
    phone: '092-700-2222',
    postalCode: '810-0001',
    address: '福岡市中央区',
    employeeNo: 'IZ-001',
    employmentType: 'FULL_TIME',
    hireDate: '2024-06-01',
    status: 'ACTIVE',
    pinHash,
    isStudentVisa: false,
    studentWeeklyLimitMin: null,
    contractedDaysPerWeek: 5,
    incomeWallTargetYen: null,
    failedLogins: 0,
    lockedUntil: null,
    storeIds: [s3],
  });

  return { demoTenantId: t1, tenant2Id: t2, tenant3Id: t3 };
}

if (require.main === module) {
  const repos = new InMemoryRepositories();
  seedDemoData(repos)
    .then((ids) => {
      process.stdout.write(`Seeded 3 tenants: ${JSON.stringify(ids)}\n`);
    })
    .catch((err) => {
      process.stderr.write(`Seed failed: ${String(err)}\n`);
      process.exit(1);
    });
}
