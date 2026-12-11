import {
  ActivityReport,
  AttendanceRecord,
  AuditLog,
  LeaveRequest,
  NotificationItem,
  PerformanceReport,
  Profile,
  WorkSettings
} from '../types';
import { exportToCSV } from './exportUtils';
import { getTodayDateString } from './mockData';

export type BackupTargetYear = string; // 'ALL_PAST' | 'ALL' | '2025' | '2026' | ...

export interface HistoricalDatasetBundle {
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  activityReports: ActivityReport[];
  performanceReports: PerformanceReport[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
}

export interface YearBreakdownCounts {
  year: string;
  attendance: number;
  attendancePhotos: number;
  leaveRequests: number;
  activityReports: number;
  activityPhotos: number;
  performanceReports: number;
  notifications: number;
  auditLogs: number;
  totalRecords: number;
  totalStoragePaths: number;
}

export interface BackupHistoryEntry {
  id: string;
  targetYear: string;
  targetLabel: string;
  downloadedAt: string;
  cleanedAt?: string;
  totalRecords: number;
  totalStorageDeleted?: number;
  supabaseCleaned?: boolean;
  operatorName: string;
}

export interface BackupHistoryState {
  lastBackupAt: string | null;
  lastCleanupAt: string | null;
  lastTargetYear: string | null;
  entries: BackupHistoryEntry[];
}

export interface AnnualBackupPayload {
  schemaVersion: '1.0';
  app: string;
  exportedAt: string;
  exportedBy: string;
  targetYear: string;
  targetLabel: string;
  sekolah: {
    nama_sekolah: string;
    alamat_sekolah: string;
    nama_kepala_sekolah: string;
    nip_kepala_sekolah: string;
  };
  summary: {
    attendance: number;
    leaveRequests: number;
    activityReports: number;
    performanceReports: number;
    notifications: number;
    auditLogs: number;
    totalRecords: number;
    storagePathsCount: number;
  };
  data: HistoricalDatasetBundle;
  masterSnapshot: {
    profilesCount: number;
    profiles: Array<Pick<Profile, 'id' | 'user_id' | 'nip' | 'nama' | 'jabatan' | 'role' | 'status_aktif'>>;
  };
}

const BACKUP_HISTORY_KEY = 'sipabsen_backup_history_v1';

function extractYearFromDateString(value?: string | null): string | null {
  if (!value || typeof value !== 'string') return null;
  const isoMatch = value.match(/^(\d{4})-/);
  if (isoMatch) return isoMatch[1];
  const anyYearMatch = value.match(/\b(20\d{2}|19\d{2})\b/);
  return anyYearMatch ? anyYearMatch[1] : null;
}

export function getRecordYear(
  kind: keyof HistoricalDatasetBundle,
  record: any
): string | null {
  if (!record) return null;
  if (kind === 'attendance') {
    return extractYearFromDateString(record.tanggal) || extractYearFromDateString(record.created_at);
  }
  if (kind === 'leaveRequests') {
    return extractYearFromDateString(record.tanggal_mulai) || extractYearFromDateString(record.created_at);
  }
  if (kind === 'activityReports') {
    return extractYearFromDateString(record.tanggal) || extractYearFromDateString(record.created_at);
  }
  if (kind === 'performanceReports') {
    return extractYearFromDateString(record.periode) || extractYearFromDateString(record.created_at);
  }
  return extractYearFromDateString(record.created_at);
}

export function matchesTargetYear(
  recordYear: string | null,
  targetYear: BackupTargetYear,
  currentYear: number = new Date().getFullYear()
): boolean {
  if (targetYear === 'ALL') return true;
  if (!recordYear) return false;
  const parsed = parseInt(recordYear, 10);
  if (Number.isNaN(parsed)) return false;

  if (targetYear === 'ALL_PAST') {
    return parsed < currentYear;
  }
  return recordYear === targetYear;
}

export function getTargetYearLabel(
  targetYear: BackupTargetYear,
  currentYear: number = new Date().getFullYear()
): string {
  if (targetYear === 'ALL_PAST') {
    return `Semua Tahun Sebelum ${currentYear} (Arsip Lama)`;
  }
  if (targetYear === 'ALL') {
    return 'Seluruh Data Historis (Semua Tahun)';
  }
  return `Tahun ${targetYear}`;
}

export function collectAvailableYears(datasets: HistoricalDatasetBundle): string[] {
  const years = new Set<string>();
  (Object.keys(datasets) as Array<keyof HistoricalDatasetBundle>).forEach((kind) => {
    (datasets[kind] || []).forEach((rec) => {
      const yr = getRecordYear(kind, rec);
      if (yr) years.add(yr);
    });
  });

  const currentYearStr = String(new Date().getFullYear());
  years.add(currentYearStr);

  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

export function filterDatasetByTargetYear(
  datasets: HistoricalDatasetBundle,
  targetYear: BackupTargetYear,
  currentYear: number = new Date().getFullYear()
): {
  matched: HistoricalDatasetBundle;
  remaining: HistoricalDatasetBundle;
  counts: YearBreakdownCounts;
  storagePaths: {
    attendancePaths: string[];
    activityPaths: string[];
  };
} {
  const matched: HistoricalDatasetBundle = {
    attendance: [],
    leaveRequests: [],
    activityReports: [],
    performanceReports: [],
    notifications: [],
    auditLogs: []
  };

  const remaining: HistoricalDatasetBundle = {
    attendance: [],
    leaveRequests: [],
    activityReports: [],
    performanceReports: [],
    notifications: [],
    auditLogs: []
  };

  const attendancePaths: string[] = [];
  const activityPaths: string[] = [];
  let attendancePhotos = 0;
  let activityPhotos = 0;

  datasets.attendance.forEach((rec) => {
    const yr = getRecordYear('attendance', rec);
    if (matchesTargetYear(yr, targetYear, currentYear)) {
      matched.attendance.push(rec);
      if (rec.foto_masuk || rec.foto_masuk_storage_path) attendancePhotos++;
      if (rec.foto_pulang || rec.foto_pulang_storage_path) attendancePhotos++;
      if (rec.foto_masuk_storage_path) attendancePaths.push(rec.foto_masuk_storage_path);
      if (rec.foto_pulang_storage_path) attendancePaths.push(rec.foto_pulang_storage_path);
    } else {
      remaining.attendance.push(rec);
    }
  });

  datasets.leaveRequests.forEach((rec) => {
    const yr = getRecordYear('leaveRequests', rec);
    if (matchesTargetYear(yr, targetYear, currentYear)) {
      matched.leaveRequests.push(rec);
    } else {
      remaining.leaveRequests.push(rec);
    }
  });

  datasets.activityReports.forEach((rec) => {
    const yr = getRecordYear('activityReports', rec);
    if (matchesTargetYear(yr, targetYear, currentYear)) {
      matched.activityReports.push(rec);
      if (rec.attachment || rec.attachment_storage_path) activityPhotos++;
      if (rec.attachment_storage_path) activityPaths.push(rec.attachment_storage_path);
    } else {
      remaining.activityReports.push(rec);
    }
  });

  datasets.performanceReports.forEach((rec) => {
    const yr = getRecordYear('performanceReports', rec);
    if (matchesTargetYear(yr, targetYear, currentYear)) {
      matched.performanceReports.push(rec);
    } else {
      remaining.performanceReports.push(rec);
    }
  });

  datasets.notifications.forEach((rec) => {
    const yr = getRecordYear('notifications', rec);
    if (matchesTargetYear(yr, targetYear, currentYear)) {
      matched.notifications.push(rec);
    } else {
      remaining.notifications.push(rec);
    }
  });

  datasets.auditLogs.forEach((rec) => {
    const yr = getRecordYear('auditLogs', rec);
    if (matchesTargetYear(yr, targetYear, currentYear)) {
      matched.auditLogs.push(rec);
    } else {
      remaining.auditLogs.push(rec);
    }
  });

  const totalRecords =
    matched.attendance.length +
    matched.leaveRequests.length +
    matched.activityReports.length +
    matched.performanceReports.length +
    matched.notifications.length +
    matched.auditLogs.length;

  const uniqueAttPaths = Array.from(new Set(attendancePaths));
  const uniqueActPaths = Array.from(new Set(activityPaths));

  return {
    matched,
    remaining,
    counts: {
      year: targetYear,
      attendance: matched.attendance.length,
      attendancePhotos,
      leaveRequests: matched.leaveRequests.length,
      activityReports: matched.activityReports.length,
      activityPhotos,
      performanceReports: matched.performanceReports.length,
      notifications: matched.notifications.length,
      auditLogs: matched.auditLogs.length,
      totalRecords,
      totalStoragePaths: uniqueAttPaths.length + uniqueActPaths.length
    },
    storagePaths: {
      attendancePaths: uniqueAttPaths,
      activityPaths: uniqueActPaths
    }
  };
}

export function buildAnnualBackupPayload(
  targetYear: BackupTargetYear,
  datasets: HistoricalDatasetBundle,
  profiles: Profile[],
  settings: WorkSettings,
  operatorName = 'Admin'
): AnnualBackupPayload {
  const { matched, counts, storagePaths } = filterDatasetByTargetYear(datasets, targetYear);

  return {
    schemaVersion: '1.0',
    app: `SIP-SPENDAKU — Sistem Informasi Presensi ${settings.nama_sekolah}`,
    exportedAt: new Date().toISOString(),
    exportedBy: operatorName,
    targetYear,
    targetLabel: getTargetYearLabel(targetYear),
    sekolah: {
      nama_sekolah: settings.nama_sekolah,
      alamat_sekolah: settings.alamat_sekolah,
      nama_kepala_sekolah: settings.nama_kepala_sekolah,
      nip_kepala_sekolah: settings.nip_kepala_sekolah
    },
    summary: {
      attendance: counts.attendance,
      leaveRequests: counts.leaveRequests,
      activityReports: counts.activityReports,
      performanceReports: counts.performanceReports,
      notifications: counts.notifications,
      auditLogs: counts.auditLogs,
      totalRecords: counts.totalRecords,
      storagePathsCount: storagePaths.attendancePaths.length + storagePaths.activityPaths.length
    },
    data: matched,
    masterSnapshot: {
      profilesCount: profiles.length,
      profiles: profiles.map((p) => ({
        id: p.id,
        user_id: p.user_id,
        nip: p.nip,
        nama: p.nama,
        jabatan: p.jabatan,
        role: p.role,
        status_aktif: p.status_aktif
      }))
    }
  };
}

export function downloadAnnualBackupJson(
  targetYear: BackupTargetYear,
  datasets: HistoricalDatasetBundle,
  profiles: Profile[],
  settings: WorkSettings,
  operatorName = 'Admin'
): { filename: string; payload: AnnualBackupPayload } {
  const payload = buildAnnualBackupPayload(targetYear, datasets, profiles, settings, operatorName);
  const dateStamp = getTodayDateString();
  const safeYear = targetYear.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `BACKUP_SIP_SPENDAKU_${safeYear}_${dateStamp}.json`;

  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { filename, payload };
}

export function downloadAnnualAttendanceCsv(
  targetYear: BackupTargetYear,
  datasets: HistoricalDatasetBundle
): string {
  const { matched } = filterDatasetByTargetYear(datasets, targetYear);
  const dateStamp = getTodayDateString();
  const safeYear = targetYear.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `REKAP_ABSENSI_${safeYear}_${dateStamp}`;

  const headers = [
    'No',
    'Tanggal',
    'NIP',
    'Nama Pegawai',
    'Role',
    'Jabatan',
    'Status',
    'Jam Masuk',
    'Jam Pulang',
    'Jarak (m)',
    'Keterangan'
  ];

  const rows = matched.attendance
    .slice()
    .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''))
    .map((rec, idx) => [
      idx + 1,
      rec.tanggal,
      rec.user_nip || '-',
      rec.user_name || '-',
      rec.user_role || '-',
      rec.user_jabatan || '-',
      rec.status,
      rec.jam_masuk || '-',
      rec.jam_pulang || '-',
      rec.jarak_meter ?? '-',
      rec.keterangan || ''
    ]);

  exportToCSV(filename, headers, rows);
  return `${filename}.csv`;
}

export function parseAnnualBackupJson(rawText: string): {
  valid: boolean;
  error?: string;
  payload?: AnnualBackupPayload;
} {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || !parsed.data) {
      return {
        valid: false,
        error: 'Format file backup tidak sesuai struktur arsip SIP-SPENDAKU (.json).'
      };
    }

    const d = parsed.data;
    const normalizedData: HistoricalDatasetBundle = {
      attendance: Array.isArray(d.attendance) ? d.attendance : [],
      leaveRequests: Array.isArray(d.leaveRequests) ? d.leaveRequests : [],
      activityReports: Array.isArray(d.activityReports) ? d.activityReports : [],
      performanceReports: Array.isArray(d.performanceReports) ? d.performanceReports : [],
      notifications: Array.isArray(d.notifications) ? d.notifications : [],
      auditLogs: Array.isArray(d.auditLogs) ? d.auditLogs : []
    };

    const total =
      normalizedData.attendance.length +
      normalizedData.leaveRequests.length +
      normalizedData.activityReports.length +
      normalizedData.performanceReports.length +
      normalizedData.notifications.length +
      normalizedData.auditLogs.length;

    if (total === 0) {
      return {
        valid: false,
        error: 'File backup valid tetapi tidak berisi data historis apa pun.'
      };
    }

    return {
      valid: true,
      payload: {
        ...parsed,
        data: normalizedData
      } as AnnualBackupPayload
    };
  } catch (err: any) {
    return {
      valid: false,
      error: `File JSON tidak dapat dibaca: ${err?.message || 'Format rusak'}`
    };
  }
}

export function getBackupHistoryState(): BackupHistoryState {
  try {
    const raw = localStorage.getItem(BACKUP_HISTORY_KEY);
    if (!raw) {
      return {
        lastBackupAt: null,
        lastCleanupAt: null,
        lastTargetYear: null,
        entries: []
      };
    }
    const parsed = JSON.parse(raw);
    return {
      lastBackupAt: parsed.lastBackupAt || null,
      lastCleanupAt: parsed.lastCleanupAt || null,
      lastTargetYear: parsed.lastTargetYear || null,
      entries: Array.isArray(parsed.entries) ? parsed.entries : []
    };
  } catch {
    return {
      lastBackupAt: null,
      lastCleanupAt: null,
      lastTargetYear: null,
      entries: []
    };
  }
}

export function recordBackupHistoryEvent(entry: BackupHistoryEntry): BackupHistoryState {
  const prev = getBackupHistoryState();
  const updatedEntries = [entry, ...prev.entries.filter((e) => e.id !== entry.id)].slice(0, 15);
  const next: BackupHistoryState = {
    lastBackupAt: entry.downloadedAt || prev.lastBackupAt,
    lastCleanupAt: entry.cleanedAt || prev.lastCleanupAt,
    lastTargetYear: entry.targetYear || prev.lastTargetYear,
    entries: updatedEntries
  };

  try {
    localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(next));
  } catch (e) {
    console.warn('Could not persist backup history:', e);
  }
  return next;
}

export function getAnnualCleanupReminderStatus(datasets: HistoricalDatasetBundle): {
  shouldRemind: boolean;
  priorYearRecordsCount: number;
  oldestYear: string | null;
  lastBackupAt: string | null;
  daysSinceLastBackup: number | null;
} {
  const currentYear = new Date().getFullYear();
  const pastData = filterDatasetByTargetYear(datasets, 'ALL_PAST', currentYear);
  const pastYears = collectAvailableYears(pastData.matched).filter((y) => parseInt(y, 10) < currentYear);
  const oldestYear = pastYears.length > 0 ? pastYears[pastYears.length - 1] : null;

  const history = getBackupHistoryState();
  let daysSinceLastBackup: number | null = null;
  if (history.lastBackupAt) {
    const diffMs = Date.now() - new Date(history.lastBackupAt).getTime();
    if (!Number.isNaN(diffMs)) {
      daysSinceLastBackup = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    }
  }

  const overdueByAge = daysSinceLastBackup !== null && daysSinceLastBackup >= 365;
  const shouldRemind = pastData.counts.totalRecords > 0 || overdueByAge;

  return {
    shouldRemind,
    priorYearRecordsCount: pastData.counts.totalRecords,
    oldestYear,
    lastBackupAt: history.lastBackupAt,
    daysSinceLastBackup
  };
}
