import crypto from 'crypto';
import { calculateEmployeePeriodPayroll } from '../../../domain/labor/calculator';
import { DEFAULT_LAW_CONFIG } from '../../../domain/labor/defaultConfig';
import { pinForEmployeeNo } from '../../../domain/security/pin';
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
  const seedHash = (plain: string) => hashPasswordBcrypt(plain, 8);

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
  const s1Daikanyama = deterministicUuid('store-sakura-daikanyama');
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
  await repos.createStore({
    id: s1Daikanyama,
    tenantId: t1,
    nameJa: 'カフェさくら 代官山店',
    nameEn: 'Cafe Sakura Daikanyama',
    code: 'sakura-daikanyama',
    postalCode: '150-0034',
    prefecture: 'Tokyo',
    address: '東京都渋谷区代官山町17-6',
    lat: 35.648921,
    lng: 139.702985,
    geofenceMode: 'WARN',
    geofenceRadiusM: 150,
    businessHours: { open: '08:00', close: '22:00' },
    monthlyLaborBudgetYen: 1250000,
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
  const shinjukuManagerId = deterministicUuid('user-sakura-manager-shinjuku');
  const daikanyamaManagerId = deterministicUuid('user-sakura-manager-daikanyama');
  const kenjiId = deterministicUuid('user-sakura-staff-kenji');
  const meiId = deterministicUuid('user-sakura-staff-mei');
  const harukiId = deterministicUuid('user-sakura-staff-haruki');
  const aoiId = deterministicUuid('user-sakura-staff-aoi');
  const yunaId = deterministicUuid('user-sakura-staff-yuna');
  const soraId = deterministicUuid('user-sakura-staff-sora');
  const mioId = deterministicUuid('user-sakura-staff-mio');
  const renId = deterministicUuid('user-sakura-staff-ren');
  const yuiId = deterministicUuid('user-sakura-staff-yui');
  const haruId = deterministicUuid('user-sakura-staff-haru');
  const nanaId = deterministicUuid('user-sakura-staff-nana');
  const rikuId = deterministicUuid('user-sakura-staff-riku');

  const minorBirthYear = now.getUTCFullYear() - 17;
  const t1Users = [
    {
      id: ownerId,
      email: 'owner@demo.kintai.example',
      password: 'Owner@Sakura2026',
      role: 'OWNER' as const,
      sei: '田中', mei: '一郎', kSei: 'たなか', kMei: 'いちろう', romaji: 'Tanaka Ichiro',
      birth: '1980-05-12', no: 'EMP-001', type: 'FULL_TIME' as const, wage: 2200,
      stores: [s1Shibuya, s1Shinjuku, s1Daikanyama], student: false, wall: null, days: 5,
      phone: '03-6455-1001', postal: '150-0002', address: '東京都渋谷区渋谷2-21-1', hire: '2024-04-01',
    },
    {
      id: managerId,
      email: 'manager@demo.kintai.example',
      password: 'Shibuya@Sakura2026',
      role: 'MANAGER' as const,
      sei: '佐藤', mei: '健太郎', kSei: 'さとう', kMei: 'けんたろう', romaji: 'Sato Kentaro',
      birth: '1993-08-21', no: 'EMP-002', type: 'FULL_TIME' as const, wage: 1850,
      stores: [s1Shibuya], student: false, wall: null, days: 5,
      phone: '090-1234-0002', postal: '150-0002', address: '東京都渋谷区渋谷2-21-1', hire: '2025-01-10',
    },
    {
      id: shinjukuManagerId,
      email: 'shinjuku.manager@demo.kintai.example',
      password: 'Shinjuku@Sakura2026',
      role: 'MANAGER' as const,
      sei: '井上', mei: '健太', kSei: 'いのうえ', kMei: 'けんた', romaji: 'Inoue Kenta',
      birth: '1990-03-08', no: 'EMP-011', type: 'FULL_TIME' as const, wage: 1800,
      stores: [s1Shinjuku], student: false, wall: null, days: 5,
      phone: '090-1234-0011', postal: '160-0022', address: '東京都新宿区新宿3-38-1', hire: '2025-02-01',
    },
    {
      id: daikanyamaManagerId,
      email: 'daikanyama.manager@demo.kintai.example',
      password: 'Daikanyama@Sakura2026',
      role: 'MANAGER' as const,
      sei: '木村', mei: '翔太', kSei: 'きむら', kMei: 'しょうた', romaji: 'Kimura Shota',
      birth: '1992-10-19', no: 'EMP-012', type: 'FULL_TIME' as const, wage: 1820,
      stores: [s1Daikanyama], student: false, wall: null, days: 5,
      phone: '090-1234-0012', postal: '150-0034', address: '東京都渋谷区代官山町17-6', hire: '2025-02-15',
    },
    {
      id: kenjiId,
      email: 'staff@demo.kintai.example',
      password: 'Kenji@Sakura2026',
      role: 'STAFF' as const,
      sei: '佐藤', mei: '健', kSei: 'さとう', kMei: 'けん', romaji: 'Sato Kenji',
      birth: '2004-04-15', no: 'EMP-003', type: 'ARUBAITO' as const, wage: 1350,
      stores: [s1Shibuya], student: false, wall: 1230000, days: 4,
      phone: '090-1111-2222', postal: '150-0002', address: '東京都渋谷区宇田川町12-3', hire: '2025-04-01',
    },
    {
      id: meiId,
      email: 'mei@demo.kintai.example',
      password: 'Mei@Sakura2026',
      role: 'STAFF' as const,
      sei: '高橋', mei: 'メイ', kSei: 'たかはし', kMei: 'めい', romaji: 'Takahashi Mei',
      birth: '1991-11-03', no: 'EMP-004', type: 'PART' as const, wage: 1300,
      stores: [s1Shibuya], student: false, wall: 1030000, days: 3,
      phone: '090-2222-3333', postal: '150-0002', address: '東京都渋谷区神南1-8-4', hire: '2025-04-01',
    },
    {
      id: harukiId,
      email: 'haruki@demo.kintai.example',
      password: 'Haruki@Sakura2026',
      role: 'STAFF' as const,
      sei: '鈴木', mei: 'ハルキ', kSei: 'すずき', kMei: 'はるき', romaji: 'Suzuki Haruki',
      birth: `${minorBirthYear}-09-10`, no: 'EMP-005', type: 'ARUBAITO' as const, wage: 1280,
      stores: [s1Shibuya], student: false, wall: null, days: 2,
      phone: '090-3333-4444', postal: '150-0002', address: '東京都渋谷区道玄坂2-11-7', hire: '2025-07-01',
    },
    {
      id: aoiId,
      email: 'aoi@demo.kintai.example',
      password: 'Aoi@Sakura2026',
      role: 'STAFF' as const,
      sei: '林', mei: 'アオイ', kSei: 'はやし', kMei: 'あおい', romaji: 'Hayashi Aoi',
      birth: '2003-02-18', no: 'EMP-006', type: 'ARUBAITO' as const, wage: 1320,
      stores: [s1Shinjuku], student: true, wall: 1030000, days: 4,
      phone: '090-4444-5555', postal: '160-0022', address: '東京都新宿区歌舞伎町1-15-2', hire: '2025-08-20',
    },
    {
      id: yunaId,
      email: 'yuna@demo.kintai.example',
      password: 'Yuna@Sakura2026',
      role: 'STAFF' as const,
      sei: '渡辺', mei: 'ユナ', kSei: 'わたなべ', kMei: 'ゆな', romaji: 'Watanabe Yuna',
      birth: '2001-07-29', no: 'EMP-007', type: 'ARUBAITO' as const, wage: 1400,
      stores: [s1Shinjuku], student: false, wall: 1300000, days: 4,
      phone: '090-5555-6666', postal: '160-0022', address: '東京都新宿区新宿3-38-1', hire: '2025-09-01',
    },
    {
      id: soraId,
      email: 'sora@demo.kintai.example',
      password: 'Sora@Sakura2026',
      role: 'STAFF' as const,
      sei: '中村', mei: 'ソラ', kSei: 'なかむら', kMei: 'そら', romaji: 'Nakamura Sora',
      birth: '2002-06-11', no: 'EMP-008', type: 'ARUBAITO' as const, wage: 1380,
      stores: [s1Daikanyama], student: false, wall: 1300000, days: 4,
      phone: '090-6666-7777', postal: '150-0034', address: '東京都渋谷区代官山町17-6', hire: '2025-06-15',
    },
    {
      id: mioId,
      email: 'mio@demo.kintai.example',
      password: 'Mio@Sakura2026',
      role: 'STAFF' as const,
      sei: '小林', mei: 'ミオ', kSei: 'こばやし', kMei: 'みお', romaji: 'Kobayashi Mio',
      birth: '1996-02-25', no: 'EMP-009', type: 'PART' as const, wage: 1320,
      stores: [s1Daikanyama], student: false, wall: 1060000, days: 3,
      phone: '090-7777-8888', postal: '150-0034', address: '東京都渋谷区猿楽町9-4', hire: '2025-10-01',
    },
    {
      id: renId,
      email: 'ren@demo.kintai.example',
      password: 'Ren@Sakura2026',
      role: 'STAFF' as const,
      sei: '伊藤', mei: 'レン', kSei: 'いとう', kMei: 'れん', romaji: 'Ito Ren',
      birth: '2003-12-05', no: 'EMP-010', type: 'ARUBAITO' as const, wage: 1420,
      stores: [s1Daikanyama], student: true, wall: 1030000, days: 4,
      phone: '090-8888-9999', postal: '150-0034', address: '東京都渋谷区代官山町8-10', hire: '2025-11-10',
    },
    {
      id: yuiId,
      email: 'yui@demo.kintai.example',
      password: 'Yui@Sakura2026',
      role: 'STAFF' as const,
      sei: '田中', mei: 'ユイ', kSei: 'たなか', kMei: 'ゆい', romaji: 'Tanaka Yui',
      birth: '2002-08-14', no: 'EMP-013', type: 'ARUBAITO' as const, wage: 1340,
      stores: [s1Shibuya], student: false, wall: 1060000, days: 3,
      phone: '090-9999-1013', postal: '150-0002', address: '東京都渋谷区桜丘町14-2', hire: '2026-01-15',
    },
    {
      id: haruId,
      email: 'haru@demo.kintai.example',
      password: 'Haru@Sakura2026',
      role: 'STAFF' as const,
      sei: '中島', mei: 'ハル', kSei: 'なかじま', kMei: 'はる', romaji: 'Nakajima Haru',
      birth: '1999-05-22', no: 'EMP-014', type: 'PART' as const, wage: 1360,
      stores: [s1Shinjuku], student: false, wall: null, days: 3,
      phone: '090-9999-1014', postal: '160-0022', address: '東京都新宿区西新宿1-5-1', hire: '2026-02-01',
    },
    {
      id: nanaId,
      email: 'nana@demo.kintai.example',
      password: 'Nana@Sakura2026',
      role: 'STAFF' as const,
      sei: '藤田', mei: 'ナナ', kSei: 'ふじた', kMei: 'なな', romaji: 'Fujita Nana',
      birth: '2000-12-03', no: 'EMP-015', type: 'PART' as const, wage: 1300,
      stores: [s1Daikanyama], student: false, wall: 1300000, days: 4,
      phone: '090-9999-1015', postal: '150-0034', address: '東京都渋谷区代官山町12-5', hire: '2026-03-01',
    },
    {
      id: rikuId,
      email: 'riku@demo.kintai.example',
      password: 'Riku@Sakura2026',
      role: 'STAFF' as const,
      sei: '松田', mei: 'リク', kSei: 'まつだ', kMei: 'りく', romaji: 'Matsuda Riku',
      birth: '2001-04-12', no: 'EMP-016', type: 'PART' as const, wage: 1350,
      stores: [s1Shinjuku], student: false, wall: 1300000, days: 3,
      phone: '090-9999-1016', postal: '160-0022', address: '東京都新宿区四谷1-2-3', hire: '2026-03-10',
    },
  ];

  for (const u of t1Users) {
    await repos.createUser({
      id: u.id,
      tenantId: t1,
      email: u.email,
      passwordHash: await seedHash(u.password),
      role: u.role,
      locale: 'ja',
      nameSei: u.sei,
      nameMei: u.mei,
      kanaSei: u.kSei,
      kanaMei: u.kMei,
      romaji: u.romaji,
      birthDate: u.birth,
      phone: u.phone,
      postalCode: u.postal,
      address: u.address,
      employeeNo: u.no,
      employmentType: u.type,
      hireDate: u.hire,
      status: 'ACTIVE',
      pinHash: await seedHash(pinForEmployeeNo(u.no)),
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
  const liveShiftStartMs = now.getTime() - 75 * 60000;
  const liveShiftEndMs = now.getTime() + 5 * 3600000;
  const liveOnDutyIds = new Set([meiId, yunaId, soraId]);
  const overlapsLiveShift = (userId: string, startAt: string, endAt: string) =>
    liveOnDutyIds.has(userId) && new Date(startAt).getTime() < liveShiftEndMs && new Date(endAt).getTime() > liveShiftStartMs;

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
      if (overlapsLiveShift(meiId, startAt, endAt)) continue;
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

  const shinjukuStaff = [
    { id: aoiId, wage: 1320, pos: posCashier, startHour: 8, endHour: 12, breakMin: 0, netMinutes: 240 },
    { id: yunaId, wage: 1400, pos: posBarista, startHour: 1, endHour: 8, breakMin: 45, netMinutes: 375 },
  ];
  for (const [idx, member] of shinjukuStaff.entries()) {
    for (let d = -55; d <= 7; d++) {
      if ((d + idx) % 2 !== 0) continue;
      const dayStr = localDay(d);
      const startAt = isoDay(d, member.startHour, 0);
      const endAt = isoDay(d, member.endHour, 0);
      if (overlapsLiveShift(member.id, startAt, endAt)) continue;
      const shId = deterministicUuid(`shift-sk-${member.id}-${d}`);
      await repos.createShift({
        id: shId,
        tenantId: t1,
        storeId: s1Shinjuku,
        userId: member.id,
        positionId: member.pos,
        startAt,
        endAt,
        plannedBreakMin: member.breakMin,
        note: '',
        status: d <= 7 ? 'PUBLISHED' : 'DRAFT',
        version: 1,
        publishedAt: d <= 7 ? isoDay(-10, 0, 0) : null,
        publishedVersion: d <= 7 ? 1 : null,
      });
      if (d < 0) {
        await repos.createAttendance({
          id: deterministicUuid(`att-sk-${member.id}-${d}`),
          tenantId: t1,
          storeId: s1Shinjuku,
          userId: member.id,
          shiftId: shId,
          businessDate: dayStr,
          clockInAt: startAt,
          clockOutAt: endAt,
          status: d < -30 ? 'LOCKED' : 'APPROVED',
          source: d % 3 === 0 ? 'KIOSK' : 'WEB',
          clientReportedAt: startAt,
          geoDistanceM: 20,
          flags: [],
          netMinutes: member.netMinutes,
          nightMinutes: 0,
          otMinutes: 0,
          version: 1,
        });
      }
    }
  }

  const daikanyamaStaff = [
    { id: soraId, wage: 1380, pos: posBarista },
    { id: mioId, wage: 1320, pos: posCashier },
    { id: renId, wage: 1420, pos: posHall },
  ];
  for (const [idx, member] of daikanyamaStaff.entries()) {
    for (let d = -55; d <= 7; d++) {
      if ((d + idx) % 2 !== 0) continue;
      const dayStr = localDay(d);
      const startAt = isoDay(d, 1, 0); // 10:00 JST
      const endAt = isoDay(d, 8, 0); // 17:00 JST
      if (overlapsLiveShift(member.id, startAt, endAt)) continue;
      const shId = deterministicUuid(`shift-dk-${member.id}-${d}`);
      await repos.createShift({
        id: shId,
        tenantId: t1,
        storeId: s1Daikanyama,
        userId: member.id,
        positionId: member.pos,
        startAt,
        endAt,
        plannedBreakMin: 45,
        note: '',
        status: d <= 7 ? 'PUBLISHED' : 'DRAFT',
        version: 1,
        publishedAt: d <= 7 ? isoDay(-10, 0, 0) : null,
        publishedVersion: d <= 7 ? 1 : null,
      });
      if (d < 0) {
        await repos.createAttendance({
          id: deterministicUuid(`att-dk-${member.id}-${d}`),
          tenantId: t1,
          storeId: s1Daikanyama,
          userId: member.id,
          shiftId: shId,
          businessDate: dayStr,
          clockInAt: startAt,
          clockOutAt: endAt,
          status: d < -30 ? 'LOCKED' : 'APPROVED',
          source: d % 3 === 0 ? 'KIOSK' : 'WEB',
          clientReportedAt: startAt,
          geoDistanceM: 22,
          flags: [],
          netMinutes: 375,
          nightMinutes: 0,
          otMinutes: 0,
          version: 1,
        });
      }
    }
  }

  // Live on-duty staff (open attendance records for today in Asia/Tokyo)
  const tokyoToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const onDutyStarts = [
    { key: 'mei', userId: meiId, storeId: s1Shibuya, positionId: posCashier },
    { key: 'yuna', userId: yunaId, storeId: s1Shinjuku, positionId: posBarista },
    { key: 'sora', userId: soraId, storeId: s1Daikanyama, positionId: posBarista },
  ];
  for (const live of onDutyStarts) {
    const shiftStart = new Date(now.getTime() - 75 * 60000);
    const shiftEnd = new Date(now.getTime() + 5 * 3600000);
    const shiftId = deterministicUuid(`shift-live-${live.key}`);
    await repos.createShift({
      id: shiftId,
      tenantId: t1,
      storeId: live.storeId,
      userId: live.userId,
      positionId: live.positionId,
      startAt: shiftStart.toISOString(),
      endAt: shiftEnd.toISOString(),
      plannedBreakMin: 45,
      note: '',
      status: 'PUBLISHED',
      version: 1,
      publishedAt: isoDay(-2, 0, 0),
      publishedVersion: 1,
    });
    await repos.createAttendance({
      id: deterministicUuid(`att-live-${live.key}`),
      tenantId: t1,
      storeId: live.storeId,
      userId: live.userId,
      shiftId,
      businessDate: tokyoToday,
      clockInAt: shiftStart.toISOString(),
      clockOutAt: null,
      status: 'APPROVED',
      source: 'KIOSK',
      clientReportedAt: shiftStart.toISOString(),
      geoDistanceM: 20,
      flags: [],
      netMinutes: 0,
      nightMinutes: 0,
      otMinutes: 0,
      version: 1,
    });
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
    targetUserId: harukiId,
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
  for (const [key, storeId] of [
    ['shinjuku', s1Shinjuku],
    ['daikanyama', s1Daikanyama],
  ] as const) {
    await repos.createPayrollPeriod({
      id: deterministicUuid(`period-closed-${key}`),
      tenantId: t1,
      storeId,
      startDate: lastMonthStart,
      endDate: lastMonthEnd,
      payDate: localDay(-10),
      status: 'CONFIRMED',
      confirmedBy: ownerId,
      confirmedAt: isoDay(-28, 3, 0),
    });
    await repos.createPayrollPeriod({
      id: deterministicUuid(`period-open-${key}`),
      tenantId: t1,
      storeId,
      startDate: curMonthStart,
      endDate: curMonthEnd,
      payDate: localDay(25),
      status: 'OPEN',
      confirmedBy: null,
      confirmedAt: null,
    });
  }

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
    passwordHash: await seedHash('Konbini@Sakura2026'),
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
    pinHash: await seedHash(pinForEmployeeNo('KH-001')),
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
    passwordHash: await seedHash('Izakaya@Sakura2026'),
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
    pinHash: await seedHash(pinForEmployeeNo('IZ-001')),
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
