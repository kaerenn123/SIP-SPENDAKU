import { AttendanceStatus, SchoolHoliday, WorkSettings } from '../types';

export const DEFAULT_ACTIVE_WORK_DAYS: number[] = [1, 2, 3, 4, 5]; // Senin - Jumat

export const DEFAULT_CHECKOUT_SCHEDULE: Record<string, string> = {
  '1': '12:20', // Senin
  '2': '14:20', // Selasa
  '3': '14:20', // Rabu
  '4': '14:20', // Kamis
  '5': '11:00', // Jumat
  '6': '12:00', // Sabtu
  '0': '12:00'  // Minggu
};

export const DAY_OPTIONS: Array<{ day: number; label: string; shortLabel: string }> = [
  { day: 1, label: 'Senin', shortLabel: 'Sen' },
  { day: 2, label: 'Selasa', shortLabel: 'Sel' },
  { day: 3, label: 'Rabu', shortLabel: 'Rab' },
  { day: 4, label: 'Kamis', shortLabel: 'Kam' },
  { day: 5, label: 'Jumat', shortLabel: 'Jum' },
  { day: 6, label: 'Sabtu', shortLabel: 'Sab' },
  { day: 0, label: 'Minggu', shortLabel: 'Min' }
];

export interface SchoolDayStatus {
  isWorkDay: boolean;
  isHoliday: boolean;
  isWeekend: boolean;
  reason?: string;
}

export function isAttendedStatus(status?: AttendanceStatus | string | null): boolean {
  return status === 'Hadir' || status === 'Terlambat' || status === 'Pulang Cepat';
}

function isValidTimeHHmm(val?: string | null): boolean {
  return Boolean(val && /^\d{1,2}:\d{2}/.test(val.trim()));
}

function formatTimeHHmm(val: string): string {
  const [hStr, mStr] = val.trim().split(':');
  const h = Math.min(23, Math.max(0, parseInt(hStr || '0', 10) || 0));
  const m = Math.min(59, Math.max(0, parseInt(mStr || '0', 10) || 0));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function normalizeCheckoutSchedule(workSettings?: WorkSettings): Record<string, string> {
  const raw = workSettings?.jam_pulang_per_hari;
  const fallbackScalar =
    workSettings?.jam_pulang && isValidTimeHHmm(workSettings.jam_pulang) && workSettings.jam_pulang !== '15:00'
      ? formatTimeHHmm(workSettings.jam_pulang)
      : null;

  const result: Record<string, string> = {};
  for (const opt of DAY_OPTIONS) {
    const key = String(opt.day);
    const customVal = raw && typeof raw === 'object' ? raw[key] : undefined;
    if (isValidTimeHHmm(customVal)) {
      result[key] = formatTimeHHmm(customVal!);
    } else if (DEFAULT_CHECKOUT_SCHEDULE[key]) {
      result[key] = DEFAULT_CHECKOUT_SCHEDULE[key];
    } else {
      result[key] = fallbackScalar || '14:20';
    }
  }
  return result;
}

export function getCheckoutTimeForDate(
  dateStr: string,
  workSettings?: WorkSettings
): { time: string; dayOfWeek: number; dayLabel: string } {
  const parsed = new Date(`${dateStr}T00:00:00`);
  const dayOfWeek = Number.isNaN(parsed.getTime()) ? new Date().getDay() : parsed.getDay();
  const dayInfo = DAY_OPTIONS.find(d => d.day === dayOfWeek);
  const schedule = normalizeCheckoutSchedule(workSettings);
  const key = String(dayOfWeek);
  const time = schedule[key] || DEFAULT_CHECKOUT_SCHEDULE[key] || workSettings?.jam_pulang || '14:20';
  return {
    time: formatTimeHHmm(time),
    dayOfWeek,
    dayLabel: dayInfo?.label || 'Hari Kerja'
  };
}

export function isBeforeScheduledCheckout(
  checkoutTimeStr: string,
  dateStr: string,
  workSettings?: WorkSettings
): { isEarly: boolean; scheduledTime: string; dayLabel: string; diffMinutes: number } {
  const { time: scheduledTime, dayLabel } = getCheckoutTimeForDate(dateStr, workSettings);
  const [curH, curM] = checkoutTimeStr.split(':').map(Number);
  const [schedH, schedM] = scheduledTime.split(':').map(Number);
  if (!Number.isFinite(curH) || !Number.isFinite(curM) || !Number.isFinite(schedH) || !Number.isFinite(schedM)) {
    return { isEarly: false, scheduledTime, dayLabel, diffMinutes: 0 };
  }
  const curTotal = curH * 60 + curM;
  const schedTotal = schedH * 60 + schedM;
  const diffMinutes = schedTotal - curTotal;
  return {
    isEarly: diffMinutes > 0,
    scheduledTime,
    dayLabel,
    diffMinutes: Math.max(0, diffMinutes)
  };
}

export function getActiveWorkDays(workSettings?: WorkSettings): number[] {
  if (
    workSettings?.hari_kerja_aktif &&
    Array.isArray(workSettings.hari_kerja_aktif) &&
    workSettings.hari_kerja_aktif.length > 0
  ) {
    return workSettings.hari_kerja_aktif;
  }
  return DEFAULT_ACTIVE_WORK_DAYS;
}

export function getSchoolHolidays(workSettings?: WorkSettings): SchoolHoliday[] {
  if (workSettings?.hari_libur && Array.isArray(workSettings.hari_libur)) {
    return workSettings.hari_libur;
  }
  return [];
}

export function isSchoolWorkDay(dateStr: string, workSettings?: WorkSettings): SchoolDayStatus {
  const holidays = getSchoolHolidays(workSettings);
  const matchedHoliday = holidays.find((h) => h.tanggal === dateStr);
  if (matchedHoliday) {
    return {
      isWorkDay: false,
      isHoliday: true,
      isWeekend: false,
      reason: matchedHoliday.keterangan || 'Hari Libur Sekolah / Tanggal Merah'
    };
  }

  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return { isWorkDay: true, isHoliday: false, isWeekend: false };
  }

  const dayOfWeek = d.getDay();
  const activeDays = getActiveWorkDays(workSettings);
  if (!activeDays.includes(dayOfWeek)) {
    const dayInfo = DAY_OPTIONS.find((item) => item.day === dayOfWeek);
    return {
      isWorkDay: false,
      isHoliday: false,
      isWeekend: true,
      reason: `Hari Non-Aktif (${dayInfo?.label || 'Akhir Pekan'})`
    };
  }

  return {
    isWorkDay: true,
    isHoliday: false,
    isWeekend: false
  };
}

export function countEffectiveWorkDays(
  startDateStr: string,
  endDateStr: string,
  workSettings?: WorkSettings,
  capAtToday: boolean = true
): number {
  const startObj = new Date(`${startDateStr}T00:00:00`);
  const endObj = new Date(`${endDateStr}T00:00:00`);
  if (Number.isNaN(startObj.getTime()) || Number.isNaN(endObj.getTime())) return 0;

  const now = new Date();
  const nowEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const effectiveEnd = capAtToday && endObj > nowEnd ? nowEnd : endObj;

  let count = 0;
  const cur = new Date(startObj);
  let guard = 0;
  while (cur <= effectiveEnd && guard < 367) {
    guard += 1;
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const day = String(cur.getDate()).padStart(2, '0');
    const ds = `${y}-${m}-${day}`;
    if (isSchoolWorkDay(ds, workSettings).isWorkDay) {
      count += 1;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

export function listEffectiveWorkDates(
  startDateStr: string,
  endDateStr: string,
  workSettings?: WorkSettings,
  capAtToday: boolean = true
): string[] {
  const startObj = new Date(`${startDateStr}T00:00:00`);
  const endObj = new Date(`${endDateStr}T00:00:00`);
  if (Number.isNaN(startObj.getTime()) || Number.isNaN(endObj.getTime())) return [];

  const now = new Date();
  const nowEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const effectiveEnd = capAtToday && endObj > nowEnd ? nowEnd : endObj;

  const dates: string[] = [];
  const cur = new Date(startObj);
  let guard = 0;
  while (cur <= effectiveEnd && guard < 367) {
    guard += 1;
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const day = String(cur.getDate()).padStart(2, '0');
    const ds = `${y}-${m}-${day}`;
    if (isSchoolWorkDay(ds, workSettings).isWorkDay) {
      dates.push(ds);
    }
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}
