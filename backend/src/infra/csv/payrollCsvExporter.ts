import { stringify } from 'csv-stringify/sync';
import iconv from 'iconv-lite';

export type CsvEncoding = 'utf8' | 'sjis';
export type CsvLayout = 'standard' | 'a' | 'b';

export interface PayrollCsvRow {
  employeeNo: string;
  nameJa: string;
  nameEn: string;
  storeName: string;
  workDays: number;
  netMinutes: number;
  otMinutes: number;
  nightMinutes: number;
  holidayMinutes: number;
  over60Minutes: number;
  baseYen: number;
  otYen: number;
  nightYen: number;
  holidayYen: number;
  over60Yen: number;
  transportYen: number;
  leaveYen: number;
  adjustmentYen: number;
  grossYen: number;
}

export interface CsvExportResult {
  buffer: Buffer;
  contentType: string;
  filename: string;
  warnings: string[];
}

function toHoursStr(min: number): string {
  return (min / 60).toFixed(2);
}

export function exportPayrollCsv(params: {
  rows: PayrollCsvRow[];
  periodYm: string;
  storeCode: string;
  encoding: CsvEncoding;
  layout: CsvLayout;
  lang: 'en' | 'ja';
}): CsvExportResult {
  const { rows, periodYm, storeCode, encoding, layout, lang } = params;
  const warnings: string[] = [];

  let headers: string[];
  let dataRows: (string | number)[][];

  if (layout === 'a') {
    // Accounting-import style A (sample layout)
    headers =
      lang === 'ja'
        ? ['社員番号', '氏名', '出勤日数', '総労働時間', '時間外時間', '深夜時間', '基本給', '割増手当', '交通費', '総支給額']
        : ['EmpNo', 'Name', 'Days', 'WorkHours', 'OTHours', 'NightHours', 'BasePay', 'PremiumPay', 'Transport', 'GrossPay'];
    dataRows = rows.map((r) => [
      r.employeeNo,
      lang === 'ja' ? r.nameJa : r.nameEn,
      r.workDays,
      toHoursStr(r.netMinutes),
      toHoursStr(r.otMinutes + r.over60Minutes),
      toHoursStr(r.nightMinutes),
      r.baseYen,
      r.otYen + r.nightYen + r.holidayYen + r.over60Yen,
      r.transportYen,
      r.grossYen,
    ]);
  } else if (layout === 'b') {
    // Accounting-import style B (sample compact journal layout)
    headers =
      lang === 'ja'
        ? ['従業員コード', '店舗', '支給合計', '課税対象額', '非課税交通費']
        : ['Code', 'Store', 'TotalGross', 'TaxableBase', 'NonTaxableTransport'];
    dataRows = rows.map((r) => [
      r.employeeNo,
      r.storeName,
      r.grossYen,
      r.grossYen - r.transportYen,
      r.transportYen,
    ]);
  } else {
    headers =
      lang === 'ja'
        ? [
            '社員番号',
            '氏名',
            '店舗',
            '出勤日数',
            '実働時間(分)',
            '時間外(分)',
            '深夜(分)',
            '法定休日(分)',
            '60h超(分)',
            '基本給',
            '時間外手当',
            '深夜手当',
            '休日手当',
            '60h超手当',
            '交通費',
            '有給手当',
            '調整額',
            '総支給額',
          ]
        : [
            'EmployeeNo',
            'Name',
            'Store',
            'WorkDays',
            'NetMinutes',
            'OvertimeMinutes',
            'NightMinutes',
            'HolidayMinutes',
            'Over60Minutes',
            'BaseYen',
            'OvertimeYen',
            'NightYen',
            'HolidayYen',
            'Over60Yen',
            'TransportYen',
            'LeaveYen',
            'AdjustmentYen',
            'GrossYen',
          ];
    dataRows = rows.map((r) => [
      r.employeeNo,
      lang === 'ja' ? r.nameJa : r.nameEn,
      r.storeName,
      r.workDays,
      r.netMinutes,
      r.otMinutes,
      r.nightMinutes,
      r.holidayMinutes,
      r.over60Minutes,
      r.baseYen,
      r.otYen,
      r.nightYen,
      r.holidayYen,
      r.over60Yen,
      r.transportYen,
      r.leaveYen,
      r.adjustmentYen,
      r.grossYen,
    ]);
  }

  const csvText = stringify([headers, ...dataRows]);
  const safeStore = storeCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `payroll_${periodYm}_${safeStore}_${encoding}.csv`;

  if (encoding === 'sjis') {
    // Check for characters unrepresentable in CP932
    const encoded = iconv.encode(csvText, 'cp932');
    const decoded = iconv.decode(encoded, 'cp932');
    if (decoded !== csvText) {
      warnings.push('payroll.export.cp932CharacterReplaced');
    }
    return {
      buffer: encoded,
      contentType: 'text/csv; charset=Shift_JIS',
      filename,
      warnings,
    };
  }

  // UTF-8 with BOM for Excel compatibility
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  return {
    buffer: Buffer.concat([bom, Buffer.from(csvText, 'utf8')]),
    contentType: 'text/csv; charset=utf-8',
    filename,
    warnings,
  };
}
