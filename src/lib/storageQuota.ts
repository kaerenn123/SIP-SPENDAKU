import {
  ActivityReport,
  AttendanceRecord,
  AuditLog,
  LeaveRequest,
  NotificationItem,
  PerformanceReport,
  Profile
} from '../types';
import { getSupabaseClient } from './supabase';

export const SUPABASE_DB_LIMIT_MB = 500;
export const SUPABASE_STORAGE_LIMIT_MB = 1024;
export const LOCAL_STORAGE_SAFE_LIMIT_MB = 4.5;
export const RECORD_WARNING_COUNT = 12000;
export const RECORD_CRITICAL_COUNT = 18000;

export type StorageAlertLevel = 'aman' | 'peringatan' | 'kritis';

export interface QuotaMetric {
  usedMb: number;
  limitMb: number;
  percent: number;
  label: string;
}

export interface StorageHealthReport {
  level: StorageAlertLevel;
  highestPercent: number;
  primaryReason: string;
  recommendation: string;
  totalRecords: number;
  totalPhotos: number;
  database: QuotaMetric;
  storage: QuotaMetric;
  localCache: QuotaMetric;
  isLiveCloudMeasured: boolean;
}

export interface StorageCalculationInput {
  profiles: Profile[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  activityReports: ActivityReport[];
  performanceReports: PerformanceReport[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  liveBucketBytes?: number | null;
  liveBucketFileCount?: number | null;
}

function approxByteLength(str?: string | null): number {
  if (!str) return 0;
  return str.length;
}

export function measureLocalStorageSipAbsenBytes(): number {
  if (typeof localStorage === 'undefined') return 0;
  let totalBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('sipabsen_')) continue;
      const val = localStorage.getItem(key) || '';
      totalBytes += (key.length + val.length) * 2;
    }
  } catch {
    return 0;
  }
  return totalBytes;
}

export async function fetchSupabaseStorageUsage(): Promise<{
  bytes: number;
  fileCount: number;
} | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const buckets = ['attendance-photos', 'activity-photos'] as const;
  let totalBytes = 0;
  let totalFiles = 0;

  try {
    for (const bucket of buckets) {
      const { data: rootItems, error } = await client.storage.from(bucket).list('', { limit: 100 });
      if (error || !Array.isArray(rootItems)) continue;

      const folderNames: string[] = [];
      for (const item of rootItems) {
        if (!item?.name) continue;
        const itemSize = Number((item as any).metadata?.size || 0);
        if (item.id && itemSize > 0) {
          totalBytes += itemSize;
          totalFiles += 1;
        } else if (!item.id) {
          folderNames.push(item.name);
        } else if (item.id) {
          totalBytes += 18 * 1024;
          totalFiles += 1;
        }
      }

      // Sample up to 30 most recent date folders to stay fast
      const recentFolders = folderNames.slice(0, 30);
      if (recentFolders.length > 0) {
        const nestedResults = await Promise.all(
          recentFolders.map(folder =>
            client.storage.from(bucket).list(folder, { limit: 200 })
          )
        );
        for (const res of nestedResults) {
          if (!Array.isArray(res.data)) continue;
          for (const file of res.data) {
            if (!file?.name || !file.id) continue;
            const size = Number((file as any).metadata?.size || 0);
            totalBytes += size > 0 ? size : 18 * 1024;
            totalFiles += 1;
          }
        }
      }
    }
    return { bytes: totalBytes, fileCount: totalFiles };
  } catch {
    return null;
  }
}

export function computeStorageHealthReport(input: StorageCalculationInput): StorageHealthReport {
  const {
    profiles,
    attendance,
    leaveRequests,
    activityReports,
    performanceReports,
    notifications,
    auditLogs,
    liveBucketBytes,
    liveBucketFileCount
  } = input;

  // 1. Estimate PostgreSQL Database Size (rows + index + inline base64 if any)
  let dbBytes = 0;
  profiles.forEach(p => {
    dbBytes += 650 + approxByteLength(p.foto);
  });

  let estimatedPhotoKb = 0;
  let totalPhotos = 0;

  attendance.forEach(a => {
    const inlineIn = a.foto_masuk && a.foto_masuk.startsWith('data:') ? approxByteLength(a.foto_masuk) : 0;
    const inlineOut = a.foto_pulang && a.foto_pulang.startsWith('data:') ? approxByteLength(a.foto_pulang) : 0;
    dbBytes += 720 + approxByteLength(a.keterangan) + inlineIn + inlineOut;

    if (a.foto_masuk || a.foto_masuk_storage_path) {
      totalPhotos += 1;
      estimatedPhotoKb += a.foto_masuk_size_kb && a.foto_masuk_size_kb > 0 ? a.foto_masuk_size_kb : 18;
    }
    if (a.foto_pulang || a.foto_pulang_storage_path) {
      totalPhotos += 1;
      estimatedPhotoKb += a.foto_pulang_size_kb && a.foto_pulang_size_kb > 0 ? a.foto_pulang_size_kb : 18;
    }
  });

  leaveRequests.forEach(l => {
    const inlineDoc = l.dokumen && l.dokumen.startsWith('data:') ? approxByteLength(l.dokumen) : 0;
    dbBytes += 600 + approxByteLength(l.alasan) + approxByteLength(l.catatan_admin) + inlineDoc;
  });

  activityReports.forEach(act => {
    const inlineAtt = act.attachment && act.attachment.startsWith('data:') ? approxByteLength(act.attachment) : 0;
    dbBytes +=
      850 +
      approxByteLength(act.judul) +
      approxByteLength(act.deskripsi) +
      approxByteLength(act.hasil) +
      inlineAtt;

    if (act.attachment || act.attachment_storage_path) {
      totalPhotos += 1;
      estimatedPhotoKb += act.attachment_size_kb && act.attachment_size_kb > 0 ? act.attachment_size_kb : 20;
    }
  });

  performanceReports.forEach(perf => {
    dbBytes += 950 + approxByteLength(perf.catatan) + (perf.scores?.length || 0) * 160;
  });

  notifications.forEach(n => {
    dbBytes += 420 + approxByteLength(n.judul) + approxByteLength(n.pesan);
  });

  auditLogs.forEach(log => {
    dbBytes += 450 + approxByteLength(log.keterangan);
  });

  // Include ~1.4x PostgreSQL tuple/index overhead
  const dbUsedMb = Number(((dbBytes * 1.4) / (1024 * 1024)).toFixed(2));
  const dbPercent = Math.min(100, Math.round((dbUsedMb / SUPABASE_DB_LIMIT_MB) * 100));

  // 2. Supabase Storage (Photos) Size
  const isLiveCloudMeasured = typeof liveBucketBytes === 'number' && liveBucketBytes >= 0;
  const storageBytes = isLiveCloudMeasured ? liveBucketBytes : estimatedPhotoKb * 1024;
  const storageUsedMb = Number((storageBytes / (1024 * 1024)).toFixed(2));
  const storagePercent = Math.min(100, Math.round((storageUsedMb / SUPABASE_STORAGE_LIMIT_MB) * 100));
  const resolvedPhotos =
    typeof liveBucketFileCount === 'number' && liveBucketFileCount > totalPhotos
      ? liveBucketFileCount
      : totalPhotos;

  // 3. Local Browser Cache (localStorage)
  const localBytes = measureLocalStorageSipAbsenBytes();
  const localUsedMb = Number((localBytes / (1024 * 1024)).toFixed(2));
  const localPercent = Math.min(100, Math.round((localUsedMb / LOCAL_STORAGE_SAFE_LIMIT_MB) * 100));

  const totalRecords =
    attendance.length +
    leaveRequests.length +
    activityReports.length +
    performanceReports.length +
    notifications.length +
    auditLogs.length;

  const recordPercent = Math.min(100, Math.round((totalRecords / RECORD_CRITICAL_COUNT) * 100));
  const highestPercent = Math.max(dbPercent, storagePercent, localPercent, recordPercent);

  let level: StorageAlertLevel = 'aman';
  if (
    dbPercent >= 88 ||
    storagePercent >= 88 ||
    localPercent >= 85 ||
    totalRecords >= RECORD_CRITICAL_COUNT
  ) {
    level = 'kritis';
  } else if (
    dbPercent >= 70 ||
    storagePercent >= 70 ||
    localPercent >= 68 ||
    totalRecords >= RECORD_WARNING_COUNT
  ) {
    level = 'peringatan';
  }

  let primaryReason = `Penyimpanan masih longgar (${totalRecords.toLocaleString('id-ID')} data historis, ${resolvedPhotos} foto).`;
  let recommendation = 'Lakukan backup arsip tahunan secara berkala agar kuota tetap ringan.';

  if (localPercent >= 85 || (localPercent >= 68 && localPercent >= dbPercent && localPercent >= storagePercent)) {
    primaryReason = `Memori cache lokal aplikasi mencapai ${localPercent}% (${localUsedMb} MB / ${LOCAL_STORAGE_SAFE_LIMIT_MB} MB).`;
    recommendation = 'Segera unduh Backup (.json) lalu hapus data historis lama agar aplikasi HP/browser tidak error saat menyimpan absen baru.';
  } else if (storagePercent >= 70 && storagePercent >= dbPercent) {
    primaryReason = `Penyimpanan foto Storage Supabase mencapai ${storagePercent}% (${storageUsedMb} MB / ${SUPABASE_STORAGE_LIMIT_MB} MB).`;
    recommendation = 'Unduh Backup (.json) lalu bersihkan arsip tahun lalu untuk mengosongkan ruang foto absensi & kegiatan.';
  } else if (dbPercent >= 70) {
    primaryReason = `Kapasitas Database Supabase mencapai ${dbPercent}% (${dbUsedMb} MB / ${SUPABASE_DB_LIMIT_MB} MB).`;
    recommendation = 'Segera unduh Backup (.json) dan kosongkan data tahun sebelumnya agar database tidak penuh.';
  } else if (totalRecords >= RECORD_WARNING_COUNT) {
    primaryReason = `Jumlah baris data historis mencapai ${totalRecords.toLocaleString('id-ID')} record.`;
    recommendation = 'Disarankan backup & bersihkan arsip tahun lalu agar loading aplikasi di HP tetap cepat.';
  }

  return {
    level,
    highestPercent,
    primaryReason,
    recommendation,
    totalRecords,
    totalPhotos: resolvedPhotos,
    database: {
      usedMb: dbUsedMb,
      limitMb: SUPABASE_DB_LIMIT_MB,
      percent: dbPercent,
      label: 'Database PostgreSQL'
    },
    storage: {
      usedMb: storageUsedMb,
      limitMb: SUPABASE_STORAGE_LIMIT_MB,
      percent: storagePercent,
      label: 'Storage Foto Cloud'
    },
    localCache: {
      usedMb: localUsedMb,
      limitMb: LOCAL_STORAGE_SAFE_LIMIT_MB,
      percent: localPercent,
      label: 'Memori Aplikasi Lokal'
    },
    isLiveCloudMeasured
  };
}
