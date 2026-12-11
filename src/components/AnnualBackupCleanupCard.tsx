import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Download,
  FileSpreadsheet,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Upload,
  Clock,
  HardDrive,
  RefreshCw,
  Copy,
  Check,
  X,
  Lock
} from 'lucide-react';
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
import {
  AnnualBackupPayload,
  BackupHistoryState,
  BackupTargetYear,
  collectAvailableYears,
  downloadAnnualAttendanceCsv,
  downloadAnnualBackupJson,
  filterDatasetByTargetYear,
  getAnnualCleanupReminderStatus,
  getBackupHistoryState,
  getTargetYearLabel,
  HistoricalDatasetBundle,
  parseAnnualBackupJson,
  recordBackupHistoryEvent
} from '../lib/backupUtils';
import { SupabaseService } from '../lib/supabaseService';
import { getSupabaseConfig } from '../lib/supabase';
import { getOperationalStaffStats } from '../lib/userMatch';
import { computeStorageHealthReport, fetchSupabaseStorageUsage } from '../lib/storageQuota';
import { copyTextSafely } from '../lib/exportUtils';

const RLS_DELETE_SQL_SNIPPET = `-- Jalankan di Supabase SQL Editor jika penghapusan historis terhalang RLS
CREATE POLICY "Allow delete historical attendance" ON public.attendance FOR DELETE TO authenticated, anon USING (true);
CREATE POLICY "Allow delete historical leave_requests" ON public.leave_requests FOR DELETE TO authenticated, anon USING (true);
CREATE POLICY "Allow delete historical activity_reports" ON public.activity_reports FOR DELETE TO authenticated, anon USING (true);
CREATE POLICY "Allow delete historical performance_reports" ON public.performance_reports FOR DELETE TO authenticated, anon USING (true);
CREATE POLICY "Allow delete historical notifications" ON public.notifications FOR DELETE TO authenticated, anon USING (true);
CREATE POLICY "Allow delete historical audit_logs" ON public.audit_logs FOR DELETE TO authenticated, anon USING (true);
CREATE POLICY "Allow delete storage objects" ON storage.objects FOR DELETE TO authenticated, anon USING (bucket_id IN ('attendance-photos', 'activity-photos'));`;

export interface AnnualPurgeExecutionResult {
  localDeleted: number;
  supabaseResult: Awaited<ReturnType<typeof SupabaseService.purgeAnnualHistory>>;
}

interface AnnualBackupCleanupCardProps {
  currentUser?: Profile | null;
  profiles: Profile[];
  workSettings: WorkSettings;
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  activityReports: ActivityReport[];
  performanceReports: PerformanceReport[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  onPurgeAnnualHistory?: (targetYear: string) => Promise<AnnualPurgeExecutionResult>;
  onRestoreBackup?: (payload: AnnualBackupPayload) => { restoredCount: number };
}

export const AnnualBackupCleanupCard: React.FC<AnnualBackupCleanupCardProps> = ({
  currentUser,
  profiles,
  workSettings,
  attendance,
  leaveRequests,
  activityReports,
  performanceReports,
  notifications,
  auditLogs,
  onPurgeAnnualHistory,
  onRestoreBackup
}) => {
  const currentYear = new Date().getFullYear();

  const datasets: HistoricalDatasetBundle = useMemo(
    () => ({
      attendance,
      leaveRequests,
      activityReports,
      performanceReports,
      notifications,
      auditLogs
    }),
    [attendance, leaveRequests, activityReports, performanceReports, notifications, auditLogs]
  );

  const availableYears = useMemo(() => collectAvailableYears(datasets), [datasets]);
  const reminderStatus = useMemo(() => getAnnualCleanupReminderStatus(datasets), [datasets]);

  const [targetYear, setTargetYear] = useState<BackupTargetYear>(() =>
    reminderStatus.priorYearRecordsCount > 0 ? 'ALL_PAST' : String(currentYear)
  );
  const [downloadedTargetKey, setDownloadedTargetKey] = useState<string | null>(null);
  const [downloadedFilename, setDownloadedFilename] = useState<string | null>(null);
  const [backupHistory, setBackupHistory] = useState<BackupHistoryState>(() => getBackupHistoryState());

  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [confirmPhraseInput, setConfirmPhraseInput] = useState<string>('');
  const [isPurging, setIsPurging] = useState<boolean>(false);

  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    title: string;
    message: string;
    rlsBlocked?: boolean;
    warnings?: string[];
  } | null>(null);

  const [copiedRlsSql, setCopiedRlsSql] = useState<boolean>(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const filteredPreview = useMemo(
    () => filterDatasetByTargetYear(datasets, targetYear, currentYear),
    [datasets, targetYear, currentYear]
  );

  const { counts } = filteredPreview;
  const targetLabel = getTargetYearLabel(targetYear, currentYear);
  const isBackupDownloadedForTarget = downloadedTargetKey === targetYear;
  const supabaseConfigured = getSupabaseConfig().configured;

  const [liveBucketUsage, setLiveBucketUsage] = useState<{ bytes: number; fileCount: number } | null>(null);
  const [isCheckingCloudQuota, setIsCheckingCloudQuota] = useState<boolean>(false);

  const refreshCloudQuota = async () => {
    if (!supabaseConfigured) return;
    setIsCheckingCloudQuota(true);
    const res = await fetchSupabaseStorageUsage();
    if (res) setLiveBucketUsage(res);
    setIsCheckingCloudQuota(false);
  };

  React.useEffect(() => {
    if (supabaseConfigured) {
      refreshCloudQuota();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabaseConfigured]);

  const storageHealth = useMemo(
    () =>
      computeStorageHealthReport({
        profiles,
        attendance,
        leaveRequests,
        activityReports,
        performanceReports,
        notifications,
        auditLogs,
        liveBucketBytes: liveBucketUsage?.bytes ?? null,
        liveBucketFileCount: liveBucketUsage?.fileCount ?? null
      }),
    [
      profiles,
      attendance,
      leaveRequests,
      activityReports,
      performanceReports,
      notifications,
      auditLogs,
      liveBucketUsage
    ]
  );

  const expectedConfirmPhrase =
    targetYear === 'ALL_PAST'
      ? 'HAPUS ARSIP'
      : targetYear === 'ALL'
      ? 'HAPUS SEMUA'
      : `HAPUS ${targetYear}`;

  const handleDownloadJsonBackup = () => {
    const operatorName = currentUser?.nama || 'Admin';
    const { filename, payload } = downloadAnnualBackupJson(
      targetYear,
      datasets,
      profiles,
      workSettings,
      operatorName
    );

    setDownloadedTargetKey(targetYear);
    setDownloadedFilename(filename);

    const updated = recordBackupHistoryEvent({
      id: `bkp-${Date.now()}`,
      targetYear,
      targetLabel,
      downloadedAt: payload.exportedAt,
      totalRecords: payload.summary.totalRecords,
      operatorName
    });
    setBackupHistory(updated);

    setStatusFeedback({
      type: 'success',
      title: 'File Backup Berhasil Diunduh',
      message: `Arsip "${filename}" berisi ${payload.summary.totalRecords} data historis telah tersimpan di perangkat Anda. Langkah hapus data sekarang terbuka.`
    });
  };

  const handleDownloadCsvRecap = () => {
    const csvName = downloadAnnualAttendanceCsv(targetYear, datasets);
    setStatusFeedback({
      type: 'success',
      title: 'Rekap CSV Berhasil Diunduh',
      message: `File "${csvName}" berisi ${counts.attendance} baris rekap presensi siap dibuka di Excel.`
    });
  };

  const handleExecutePurge = async () => {
    if (!onPurgeAnnualHistory || confirmPhraseInput.trim().toUpperCase() !== expectedConfirmPhrase) {
      return;
    }

    setIsPurging(true);
    try {
      const result = await onPurgeAnnualHistory(targetYear);
      const { localDeleted, supabaseResult } = result;
      const totalDbDeleted = (Object.values(supabaseResult.dbDeletedCounts) as number[]).reduce(
        (s, n) => s + n,
        0
      );

      const updated = recordBackupHistoryEvent({
        id: `cln-${Date.now()}`,
        targetYear,
        targetLabel,
        downloadedAt: backupHistory.lastBackupAt || new Date().toISOString(),
        cleanedAt: new Date().toISOString(),
        totalRecords: localDeleted,
        totalStorageDeleted: supabaseResult.storageDeletedCount,
        supabaseCleaned: supabaseResult.configured && supabaseResult.success,
        operatorName: currentUser?.nama || 'Admin'
      });
      setBackupHistory(updated);

      setShowConfirmModal(false);
      setConfirmPhraseInput('');
      setDownloadedTargetKey(null);

      if (supabaseResult.configured && supabaseResult.rlsBlocked) {
        setStatusFeedback({
          type: 'warning',
          title: 'Data Lokal Bersih, Supabase Memerlukan Kebijakan DELETE (RLS)',
          message: `${localDeleted} data historis lokal sudah dikosongkan. Di Supabase: ${totalDbDeleted} baris & ${supabaseResult.storageDeletedCount} file terhapus, sisanya tertahan RLS.`,
          rlsBlocked: true,
          warnings: supabaseResult.warnings
        });
      } else {
        setStatusFeedback({
          type: 'success',
          title: 'Pembersihan Historis Tahunan Berhasil',
          message: supabaseResult.configured
            ? `${localDeleted} data lokal, ${totalDbDeleted} baris database Supabase, dan ${supabaseResult.storageDeletedCount} foto storage telah dihapus. Data Pegawai & Pengaturan tetap utuh.`
            : `${localDeleted} data historis lokal telah dibersihkan (${targetLabel}). Data Pegawai & Pengaturan tetap utuh.`
        });
      }
    } catch (err: any) {
      setStatusFeedback({
        type: 'error',
        title: 'Gagal Membersihkan Data Historis',
        message: err?.message || 'Terjadi kesalahan saat menghapus data historis.'
      });
    } finally {
      setIsPurging(false);
    }
  };

  const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onRestoreBackup) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseAnnualBackupJson(text);
      if (!parsed.valid || !parsed.payload) {
        setStatusFeedback({
          type: 'error',
          title: 'File Backup Tidak Valid',
          message: parsed.error || 'Gagal membaca file backup JSON.'
        });
        return;
      }

      const { restoredCount } = onRestoreBackup(parsed.payload);
      setStatusFeedback({
        type: 'success',
        title: 'Arsip Berhasil Dipulihkan ke Aplikasi',
        message: `${restoredCount} data historis dari "${file.name}" (${parsed.payload.targetLabel || parsed.payload.targetYear}) berhasil dipulihkan tanpa menimpa data pegawai.`
      });
    };
    reader.readAsText(file);
  };

  const handleCopyRlsSql = async () => {
    const ok = await copyTextSafely(RLS_DELETE_SQL_SNIPPET);
    if (ok) {
      setCopiedRlsSql(true);
      setTimeout(() => setCopiedRlsSql(false), 3000);
    }
  };

  const formatDateTime = (iso: string | null) => {
    if (!iso) return 'Belum pernah';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return iso;
    }
  };

  const staffStats = useMemo(() => getOperationalStaffStats(profiles, workSettings), [profiles, workSettings]);

  return (
    <div className="border border-slate-200 rounded-2xl p-4 sm:p-5 text-slate-800 bg-white flex flex-col gap-4">
      {/* Card Header */}
      <div className="flex items-start justify-between border-b border-slate-100 pb-3.5 flex-wrap gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 shrink-0">
            <Archive className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm text-slate-900">
                Backup Tahunan, Pembersihan &amp; Pemulihan Arsip
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Jaga Kuota Database
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh arsip tahunan (JSON &amp; CSV) sebelum membersihkan data lama, atau pulihkan arsip lama kapan saja.
            </p>
          </div>
        </div>
      </div>

      {/* Live Storage & Database Quota Meters */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <HardDrive className="w-4 h-4 text-indigo-600" />
            <span>Monitor Kapasitas Database &amp; Penyimpanan Foto</span>
          </div>
          {supabaseConfigured && (
            <button
              type="button"
              onClick={refreshCloudQuota}
              disabled={isCheckingCloudQuota}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isCheckingCloudQuota ? 'animate-spin' : ''}`} />
              <span>{isCheckingCloudQuota ? 'Menghitung...' : 'Perbarui Kuota Cloud'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          {[storageHealth.database, storageHealth.storage, storageHealth.localCache].map((metric) => {
            const barColor =
              metric.percent >= 88
                ? 'bg-rose-600'
                : metric.percent >= 70
                ? 'bg-amber-500'
                : 'bg-emerald-600';
            const badgeColor =
              metric.percent >= 88
                ? 'text-rose-700 bg-rose-50 border-rose-200'
                : metric.percent >= 70
                ? 'text-amber-800 bg-amber-50 border-amber-200'
                : 'text-emerald-700 bg-emerald-50 border-emerald-200';
            return (
              <div key={metric.label} className="bg-white border border-slate-200/90 rounded-xl p-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-700 truncate">{metric.label}</span>
                  <span className={`px-1.5 py-0.5 rounded-md border font-mono font-bold text-[10px] tabular-nums ${badgeColor}`}>
                    {metric.percent}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${Math.max(metric.percent, 2)}%` }} />
                </div>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                  {metric.usedMb} MB / {metric.limitMb} MB
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Full Storage / Annual Reminder Banner */}
      {(storageHealth.level !== 'aman' || reminderStatus.shouldRemind) ? (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
            storageHealth.level === 'kritis'
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <AlertTriangle
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              storageHealth.level === 'kritis' ? 'text-rose-600' : 'text-amber-600'
            }`}
          />
          <div className="flex-1">
            {storageHealth.level !== 'aman' ? (
              <>
                <p className="font-bold">
                  {storageHealth.level === 'kritis'
                    ? 'Peringatan Kritis: Kapasitas Penyimpanan Hampir Penuh!'
                    : 'Peringatan Kapasitas: Segera Backup & Bersihkan Data Lama'}
                </p>
                <p className="text-[11px] mt-0.5">
                  {storageHealth.primaryReason} {storageHealth.recommendation}
                </p>
              </>
            ) : (
              <>
                <p className="font-bold">
                  Pengingat Siklus Tahunan: Ditemukan {reminderStatus.priorYearRecordsCount} data historis dari tahun sebelumnya
                  {reminderStatus.oldestYear ? ` (mulai tahun ${reminderStatus.oldestYear})` : ''}.
                </p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Lakukan <strong>Backup (.json)</strong> lalu bersihkan data tahun lalu agar batas 500 MB Database &amp; 1 GB Storage Supabase tidak penuh.
                </p>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-900 text-xs flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              <strong>Status Penyimpanan Aman:</strong> Tidak ada tunggakan arsip tahun sebelumnya.
            </span>
          </div>
          <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Backup terakhir: {formatDateTime(backupHistory.lastBackupAt)}
          </span>
        </div>
      )}

      {/* Target Year Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
        <div className="md:col-span-2">
          <label className="text-xs font-bold text-slate-700 block mb-1.5">
            Pilih Periode / Tahun Data Historis yang Akan Di-Backup &amp; Dibersihkan:
          </label>
          <select
            value={targetYear}
            onChange={(e) => {
              setTargetYear(e.target.value);
              setDownloadedFilename(null);
            }}
            className="w-full bg-white border border-slate-300 focus:border-indigo-500 rounded-xl p-2.5 text-xs font-bold text-slate-800 outline-none"
          >
            <option value="ALL_PAST">
              Arsip Tahun Lalu (Semua data sebelum tahun {currentYear})
            </option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                Khusus Tahun {yr} {yr === String(currentYear) ? '(Tahun Berjalan)' : '(Arsip)'}
              </option>
            ))}
            <option value="ALL">Seluruh Data Historis (Reset Semua Tahun)</option>
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 font-semibold">Total Record Terpilih:</span>
          <span className="font-mono font-black text-sm text-indigo-700">{counts.totalRecords} data</span>
        </div>
      </div>

      {/* Preview Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Presensi</span>
          <p className="text-lg font-black text-slate-800 font-mono mt-0.5">{counts.attendance}</p>
          <span className="text-[10px] text-slate-500">{counts.attendancePhotos} foto absen</span>
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Izin &amp; Cuti</span>
          <p className="text-lg font-black text-slate-800 font-mono mt-0.5">{counts.leaveRequests}</p>
          <span className="text-[10px] text-slate-500">pengajuan</span>
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Jurnal Kerja</span>
          <p className="text-lg font-black text-slate-800 font-mono mt-0.5">{counts.activityReports}</p>
          <span className="text-[10px] text-slate-500">{counts.activityPhotos} foto kegiatan</span>
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Nilai Kinerja</span>
          <p className="text-lg font-black text-slate-800 font-mono mt-0.5">{counts.performanceReports}</p>
          <span className="text-[10px] text-slate-500">penilaian SKP</span>
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 col-span-2 sm:col-span-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Log &amp; Notif</span>
          <p className="text-lg font-black text-slate-800 font-mono mt-0.5">
            {counts.notifications + counts.auditLogs}
          </p>
          <span className="text-[10px] text-slate-500">riwayat sistem</span>
        </div>
      </div>

      {/* Protected Master Data Guarantee */}
      <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-950 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Data Master Tetap Aman (Tidak Pernah Dihapus):</p>
          <p className="text-[11px] text-blue-800 mt-0.5">
            Akun &amp; profil seluruh pegawai ({staffStats.totalStaff} Guru &amp; TU aktif), Pengaturan Jam Kerja &amp; Radius Geofence Sekolah, Kategori Kegiatan, serta Indikator Kinerja akan tetap tersimpan utuh.
          </p>
        </div>
      </div>

      {/* 2-Step Action Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        {/* Step 1: Mandatory Backup Download */}
        <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                Langkah 1 (Wajib)
              </span>
              {isBackupDownloadedForTarget && (
                <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Sudah Diunduh
                </span>
              )}
            </div>
            <h4 className="font-bold text-xs text-slate-900 mt-2">Unduh Arsip Backup Sebelum Menghapus</h4>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Simpan file JSON lengkap (bisa dipulihkan kembali kapan saja) serta rekap Excel CSV untuk arsip TU.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadJsonBackup}
              disabled={counts.totalRecords === 0}
              className="flex-1 py-2.5 px-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition"
            >
              <Download className="w-4 h-4" />
              Unduh Backup (.json)
            </button>

            <button
              type="button"
              onClick={handleDownloadCsvRecap}
              disabled={counts.attendance === 0}
              className="py-2.5 px-3 bg-white hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed text-slate-700 font-bold text-xs rounded-xl border border-slate-300 flex items-center justify-center gap-1.5 transition"
              title="Unduh rekap presensi format Excel CSV"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              CSV
            </button>
          </div>
        </div>

        {/* Step 2: Guarded Annual Purge */}
        <div
          className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition ${
            isBackupDownloadedForTarget
              ? 'border-rose-300 bg-rose-50/50'
              : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  isBackupDownloadedForTarget
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-300 text-slate-700'
                }`}
              >
                Langkah 2
              </span>
              {!isBackupDownloadedForTarget && (
                <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Terkunci
                </span>
              )}
            </div>
            <h4 className="font-bold text-xs text-slate-900 mt-2">
              Kosongkan Data Historis {supabaseConfigured ? '(Supabase & Lokal)' : '(Lokal)'}
            </h4>
            <p className="text-[11px] text-slate-600 mt-0.5">
              {isBackupDownloadedForTarget
                ? `Backup "${downloadedFilename || targetLabel}" siap. Anda dapat mengosongkan ${counts.totalRecords} data historis.`
                : 'Unduh file Backup (.json) pada Langkah 1 terlebih dahulu untuk membuka tombol hapus permanen.'}
            </p>
          </div>

          <button
            type="button"
            disabled={!isBackupDownloadedForTarget || counts.totalRecords === 0 || !onPurgeAnnualHistory}
            onClick={() => {
              setConfirmPhraseInput('');
              setShowConfirmModal(true);
            }}
            className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Kosongkan Historis ({counts.totalRecords} Data)
          </button>
        </div>
      </div>

      {/* Dedicated Restore Section (Pemulihan Arsip .json) */}
      {onRestoreBackup && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-indigo-600 flex items-center justify-center shrink-0 shadow-2xs">
              <Upload className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-bold text-xs text-slate-900">Pemulihan Arsip Data (.json)</h4>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700">
                  Aman untuk Data Pegawai
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                Unggah file backup <span className="font-mono font-semibold text-slate-800">.json</span> hasil unduhan sebelumnya untuk mengembalikan riwayat absensi, izin, dan jurnal ke aplikasi tanpa menimpa akun atau pengaturan sekolah.
              </p>
            </div>
          </div>

          <div className="shrink-0 w-full sm:w-auto">
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="w-full sm:w-auto py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl border border-slate-300 shadow-2xs flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-600" />
              Pilih File Backup (.json)
            </button>
          </div>
        </div>
      )}

      {/* Feedback Notice / RLS SQL Help */}
      {statusFeedback && (
        <div
          className={`p-4 rounded-2xl border text-xs flex flex-col gap-2.5 ${
            statusFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : statusFeedback.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              {statusFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold">{statusFeedback.title}</p>
                <p className="mt-0.5 leading-relaxed">{statusFeedback.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {statusFeedback.rlsBlocked && (
            <div className="bg-slate-900 text-emerald-300 rounded-xl p-3 font-mono text-[10px] flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-amber-300 font-sans font-bold text-[11px]">
                  Salin &amp; jalankan di Supabase SQL Editor agar fitur hapus cloud diizinkan:
                </span>
                <button
                  type="button"
                  onClick={handleCopyRlsSql}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-sans font-bold text-[10px] flex items-center gap-1 shrink-0"
                >
                  {copiedRlsSql ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedRlsSql ? 'Tersalin!' : 'Salin SQL'}
                </button>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap leading-relaxed">{RLS_DELETE_SQL_SNIPPET}</pre>
            </div>
          )}
        </div>
      )}

      {/* Recent Backup Log */}
      {backupHistory.entries.length > 0 && (
        <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Riwayat Backup &amp; Pembersihan Terakhir
          </span>
          <div className="flex flex-col gap-1.5">
            {backupHistory.entries.slice(0, 3).map((entry) => (
              <div
                key={entry.id}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between flex-wrap gap-2 text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      entry.cleanedAt
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-indigo-100 text-indigo-800'
                    }`}
                  >
                    {entry.cleanedAt ? 'Backup + Bersihkan' : 'Unduh Backup'}
                  </span>
                  <span className="font-bold text-slate-800">{entry.targetLabel}</span>
                  <span className="text-slate-500">({entry.totalRecords} data)</span>
                </div>
                <span className="text-slate-500 font-mono text-[10px]">
                  {formatDateTime(entry.cleanedAt || entry.downloadedAt)} • {entry.operatorName}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in overflow-y-auto">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 flex flex-col gap-4 shadow-2xl max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Konfirmasi Kosongkan Historis</h3>
                  <p className="text-[11px] text-slate-500">{targetLabel}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isPurging}
                onClick={() => setShowConfirmModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex flex-col gap-1.5">
              <p className="font-bold">Data yang akan dihapus permanen:</p>
              <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                <li>{counts.attendance} data presensi &amp; {counts.attendancePhotos} foto absensi</li>
                <li>{counts.leaveRequests} pengajuan izin / sakit / dinas</li>
                <li>{counts.activityReports} jurnal kegiatan &amp; {counts.activityPhotos} foto dokumentasi</li>
                <li>{counts.performanceReports} laporan penilaian kinerja</li>
                <li>{counts.notifications + counts.auditLogs} notifikasi &amp; log aktivitas</li>
              </ul>
              {supabaseConfigured && (
                <p className="text-[11px] font-semibold text-rose-800 mt-1">
                  Penghapusan akan dijalankan pada penyimpanan lokal sekaligus database &amp; storage Supabase.
                </p>
              )}
            </div>

            <div className="text-xs">
              <label className="font-bold text-slate-700 block mb-1.5">
                Ketik <span className="font-mono text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded">{expectedConfirmPhrase}</span> untuk melanjutkan:
              </label>
              <input
                type="text"
                value={confirmPhraseInput}
                onChange={(e) => setConfirmPhraseInput(e.target.value)}
                placeholder={expectedConfirmPhrase}
                className="w-full bg-slate-50 border border-slate-300 focus:bg-white focus:border-rose-500 rounded-xl p-2.5 font-mono text-xs font-bold uppercase outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isPurging}
                onClick={() => setShowConfirmModal(false)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  isPurging ||
                  confirmPhraseInput.trim().toUpperCase() !== expectedConfirmPhrase
                }
                onClick={handleExecutePurge}
                className="py-2.5 px-4 bg-rose-600 hover:bg-rose-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition"
              >
                {isPurging ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Ya, Kosongkan Sekarang
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
