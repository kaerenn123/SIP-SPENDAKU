import React, { useState, useEffect } from 'react';
import {
  Users,
  UserCheck,
  Edit,
  Search,
  FileText,
  CalendarCheck,
  PlusCircle,
  Calendar,
  Check,
  Camera,
  Eye,
  Maximize2,
  Filter,
  MapPin,
  X,
  ExternalLink,
  CheckCircle2,
  ChevronRight,
  ShieldCheck,
  ClipboardCheck,
  HardDrive,
  AlertTriangle,
  Archive
} from 'lucide-react';
import { Profile, AttendanceRecord, LeaveRequest, WorkSettings, ActivityReport, PasswordResetRequest, NotificationItem, AuditLog, PerformanceReport } from '../types';
import { TabType } from './BottomNav';
import { getProfileAvatar } from '../lib/defaultAvatar';
import { getTodayDateString } from '../lib/mockData';
import { getCheckoutTimeForDate, isAttendedStatus, isSchoolWorkDay } from '../lib/scheduleUtils';
import { getOperationalStaffStats, isRecordOwnedByUser } from '../lib/userMatch';
import { computeStorageHealthReport, fetchSupabaseStorageUsage } from '../lib/storageQuota';
import { getSupabaseConfig } from '../lib/supabase';

interface DashboardAdminProps {
  currentUser: Profile;
  profiles: Profile[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  activityReports?: ActivityReport[];
  performanceReports?: PerformanceReport[];
  notifications?: NotificationItem[];
  auditLogs?: AuditLog[];
  passwordResetRequests?: PasswordResetRequest[];
  workSettings: WorkSettings;
  onNavigate: (tab: TabType) => void;
  onOpenBackupCleanup?: () => void;
  onCorrectAttendance: (
    recordId: string,
    newStatus: AttendanceRecord['status'],
    newJamMasuk: string,
    newJamPulang: string,
    alasan: string
  ) => void;
  onApproveLeave: (requestId: string, status: 'Disetujui' | 'Ditolak', catatanAdmin: string) => void;
  onManualAttendance?: (
    userId: string,
    tanggal: string,
    status: AttendanceRecord['status'],
    jamMasuk: string,
    jamPulang: string,
    keterangan: string
  ) => void;
  onVerifyActivity?: (reportId: string, catatanVerifikasi: string) => void;
  onApprovePasswordReset?: (requestId: string, newPassword: string) => void;
  onRejectPasswordReset?: (requestId: string) => void;
  onDeletePasswordReset?: (requestId: string) => void;
  onToggleGpsAttendance?: (enabled: boolean) => void;
}

export const DashboardAdmin: React.FC<DashboardAdminProps> = ({
  currentUser,
  profiles,
  attendance,
  leaveRequests,
  activityReports = [],
  performanceReports = [],
  notifications = [],
  auditLogs = [],
  passwordResetRequests = [],
  workSettings,
  onNavigate,
  onOpenBackupCleanup,
  onCorrectAttendance,
  onApproveLeave,
  onManualAttendance,
  onVerifyActivity,
  onApprovePasswordReset,
  onRejectPasswordReset,
  onToggleGpsAttendance
}) => {
  const todayStr = getTodayDateString();
  const todaySchedule = isSchoolWorkDay(todayStr, workSettings);
  const todayCheckoutSchedule = getCheckoutTimeForDate(todayStr, workSettings);
  const todayRecords = attendance.filter(a => a.tanggal === todayStr);

  const staffStats = getOperationalStaffStats(profiles, workSettings);
  const operationalStaff = staffStats.staff;
  const totalGuru = staffStats.totalGuru;
  const totalTU = staffStats.totalTU;
  const totalStaff = staffStats.totalStaff;

  const countHadir = todayRecords.filter(a => a.status === 'Hadir' || a.status === 'Pulang Cepat').length;
  const countPulangCepat = todayRecords.filter(a => a.status === 'Pulang Cepat').length;
  const countTerlambat = todayRecords.filter(a => a.status === 'Terlambat').length;
  const countIzinSakitDinas = todayRecords.filter(a => ['Izin', 'Sakit', 'Dinas'].includes(a.status)).length;
  const totalAttended = todayRecords.filter(a => isAttendedStatus(a.status)).length;
  const countBelumAbsen = todaySchedule.isWorkDay
    ? Math.max(0, totalStaff - (totalAttended + countIzinSakitDinas))
    : 0;

  const attendanceRate = totalStaff > 0 ? Math.min(100, Math.round((totalAttended / totalStaff) * 100)) : 0;

  const adminTodayAttendance = attendance.find(
    a => a.tanggal === todayStr && isRecordOwnedByUser(a, currentUser)
  );
  const isOperatorCheckedIn = Boolean(adminTodayAttendance && adminTodayAttendance.jam_masuk);
  const isOperatorCheckedOut = Boolean(adminTodayAttendance && adminTodayAttendance.jam_pulang);

  const pendingLeaves = leaveRequests.filter(l => l.status === 'Menunggu');
  const pendingActivities = activityReports.filter(a => a.status === 'Terkirim');
  const pendingResets = passwordResetRequests.filter(r => r.status === 'Menunggu Konfirmasi TU');
  const totalPendingQueue = pendingLeaves.length + pendingActivities.length + pendingResets.length;

  const [queueTab, setQueueTab] = useState<'izin' | 'jurnal' | 'reset'>(() => {
    if (pendingLeaves.length > 0) return 'izin';
    if (pendingActivities.length > 0) return 'jurnal';
    return 'reset';
  });

  useEffect(() => {
    if (queueTab === 'izin' && pendingLeaves.length === 0) {
      if (pendingActivities.length > 0) setQueueTab('jurnal');
      else if (pendingResets.length > 0) setQueueTab('reset');
    } else if (queueTab === 'jurnal' && pendingActivities.length === 0) {
      if (pendingLeaves.length > 0) setQueueTab('izin');
      else if (pendingResets.length > 0) setQueueTab('reset');
    } else if (queueTab === 'reset' && pendingResets.length === 0) {
      if (pendingLeaves.length > 0) setQueueTab('izin');
      else if (pendingActivities.length > 0) setQueueTab('jurnal');
    }
  }, [queueTab, pendingLeaves.length, pendingActivities.length, pendingResets.length]);

  const [liveBucketUsage, setLiveBucketUsage] = useState<{ bytes: number; fileCount: number } | null>(null);
  const supabaseConfig = getSupabaseConfig();

  useEffect(() => {
    let active = true;
    if (!supabaseConfig.configured) {
      setLiveBucketUsage(null);
      return;
    }
    fetchSupabaseStorageUsage().then(res => {
      if (active && res) setLiveBucketUsage(res);
    });
    return () => {
      active = false;
    };
  }, [supabaseConfig.configured, attendance.length, activityReports.length]);

  const storageHealth = computeStorageHealthReport({
    profiles,
    attendance,
    leaveRequests,
    activityReports,
    performanceReports,
    notifications,
    auditLogs,
    liveBucketBytes: liveBucketUsage?.bytes ?? null,
    liveBucketFileCount: liveBucketUsage?.fileCount ?? null
  });

  const [selectedPhotoRecord, setSelectedPhotoRecord] = useState<AttendanceRecord | null>(null);
  const [activePhotoViewTab, setActivePhotoViewTab] = useState<'masuk' | 'pulang'>('masuk');
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null);
  const [attendanceSearch, setAttendanceSearch] = useState<string>('');
  const [attendanceRoleFilter, setAttendanceRoleFilter] = useState<'semua' | 'guru' | 'tu'>('semua');

  // Correction Modal
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [correctStatus, setCorrectStatus] = useState<AttendanceRecord['status']>('Hadir');
  const [correctJamMasuk, setCorrectJamMasuk] = useState<string>(workSettings.jam_masuk || '07:00');
  const [correctJamPulang, setCorrectJamPulang] = useState<string>(todayCheckoutSchedule.time);
  const [correctReason, setCorrectReason] = useState<string>('');

  // Manual Attendance Modal
  const [showManualModal, setShowManualModal] = useState<boolean>(false);
  const [manualUserId, setManualUserId] = useState<string>(
    operationalStaff[0]?.user_id || operationalStaff[0]?.id || profiles[0]?.user_id || currentUser?.user_id || ''
  );
  const [manualTanggal, setManualTanggal] = useState<string>(todayStr);
  const [manualStatus, setManualStatus] = useState<AttendanceRecord['status']>('Hadir');
  const [manualJamMasuk, setManualJamMasuk] = useState<string>(workSettings.jam_masuk || '07:00');
  const [manualJamPulang, setManualJamPulang] = useState<string>(todayCheckoutSchedule.time);
  const [manualKeterangan, setManualKeterangan] = useState<string>('Input manual oleh Operator');
  const [manualSuccessMsg, setManualSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const list = operationalStaff.length > 0 ? operationalStaff : profiles;
    if (list.length === 0) return;
    const exists = list.some(p => (p.user_id || p.id) === manualUserId);
    if (!manualUserId || !exists) {
      setManualUserId(list[0]?.user_id || list[0]?.id || '');
    }
  }, [operationalStaff, profiles, manualUserId]);

  const handleOpenCorrection = (record: AttendanceRecord) => {
    setEditingRecord(record);
    setCorrectStatus(record.status);
    setCorrectJamMasuk(record.jam_masuk || workSettings.jam_masuk || '07:00');
    setCorrectJamPulang(record.jam_pulang || getCheckoutTimeForDate(record.tanggal || todayStr, workSettings).time);
    setCorrectReason('');
  };

  const handleSaveCorrection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !correctReason.trim()) return;
    onCorrectAttendance(
      editingRecord.id,
      correctStatus,
      correctJamMasuk,
      correctJamPulang,
      correctReason
    );
    setEditingRecord(null);
  };

  const handleSaveManualAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    const targetProfile = profiles.find(p => (p.user_id || p.id) === manualUserId) || profiles[0];
    if (!targetProfile || !onManualAttendance) return;

    onManualAttendance(
      targetProfile.user_id || targetProfile.id,
      manualTanggal,
      manualStatus,
      manualJamMasuk,
      manualJamPulang,
      manualKeterangan.trim() || 'Presensi Manual Operator'
    );

    setManualSuccessMsg(`Presensi untuk ${targetProfile.nama} (${manualStatus}) berhasil dicatat.`);
    setShowManualModal(false);
    setTimeout(() => setManualSuccessMsg(null), 4000);
  };

  const scrollToAttendanceLog = () => {
    const el = document.getElementById('admin-attendance-log');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const todayFormatted = new Date(`${todayStr}T00:00:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const filteredTodayRecords = todayRecords.filter(rec => {
    const q = attendanceSearch.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (rec.user_name || '').toLowerCase().includes(q) ||
      (rec.user_nip || '').toLowerCase().includes(q) ||
      (rec.user_jabatan || '').toLowerCase().includes(q);
    const matchesRole = attendanceRoleFilter === 'semua' || rec.user_role === attendanceRoleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="flex flex-col gap-5 pb-8 text-slate-800">
      {/* Compact Operator Header */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0B1324] via-[#131F38] to-[#1A2947] border border-slate-800/80 p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300 font-medium mb-1.5">
                <span className="text-amber-300 font-semibold">Operator Sekolah</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="truncate">{currentUser.nama}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>{todayFormatted}</span>
                {todaySchedule.isWorkDay && (
                  <>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="font-mono text-emerald-300 tabular-nums">
                      Masuk {workSettings.jam_masuk} · Pulang {todayCheckoutSchedule.dayLabel} {todayCheckoutSchedule.time} WIB
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
                Kontrol Presensi Harian
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onManualAttendance && (
                <button
                  type="button"
                  onClick={() => setShowManualModal(true)}
                  className="py-2 px-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  Input Absen Manual
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('kegiatan')}
                className="py-2 px-3.5 bg-white/10 hover:bg-white/15 text-white font-semibold text-xs rounded-xl border border-white/15 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4 shrink-0 text-amber-300" />
                <span>Verifikasi Jurnal</span>
                {pendingActivities.length > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 font-mono font-bold text-[10px] leading-none tabular-nums">
                    {pendingActivities.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('rekap')}
                className="py-2 px-3.5 bg-white/10 hover:bg-white/15 text-white font-semibold text-xs rounded-xl border border-white/15 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-4 h-4 shrink-0" />
                Rekap &amp; Ekspor
              </button>
            </div>
          </div>

          <div className="pt-3.5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <CalendarCheck className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="text-slate-300">Presensi Anda:</span>
              {isOperatorCheckedOut ? (
                <strong className="text-emerald-300 font-semibold tabular-nums">
                  Lengkap ({adminTodayAttendance?.jam_masuk?.slice(0, 5)} – {adminTodayAttendance?.jam_pulang?.slice(0, 5)})
                </strong>
              ) : isOperatorCheckedIn ? (
                <strong className="text-emerald-300 font-semibold tabular-nums">
                  Masuk {adminTodayAttendance?.jam_masuk?.slice(0, 5)} · Belum Pulang
                </strong>
              ) : !todaySchedule.isWorkDay ? (
                <strong className="text-sky-300 font-semibold">{todaySchedule.reason || 'Hari Libur'}</strong>
              ) : (
                <strong className="text-amber-300 font-semibold">Belum Absen</strong>
              )}
              <button
                type="button"
                onClick={() => onNavigate('absensi')}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isOperatorCheckedIn && !isOperatorCheckedOut ? 'Absen Pulang' : 'Absen Saya'}
              </button>
            </div>

            {onToggleGpsAttendance && (
              <button
                type="button"
                onClick={() => {
                  const nextEnabled = workSettings.wajib_gps_masuk === false;
                  onToggleGpsAttendance(nextEnabled);
                  setManualSuccessMsg(
                    nextEnabled
                      ? 'Validasi Wajib GPS Masuk DIAKTIFKAN.'
                      : 'Validasi Wajib GPS Masuk DINONAKTIFKAN.'
                  );
                  setTimeout(() => setManualSuccessMsg(null), 4000);
                }}
                className={`py-1.5 px-3 rounded-lg font-medium flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto ${
                  workSettings.wajib_gps_masuk !== false
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/30'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-400 font-semibold'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>Wajib GPS: {workSettings.wajib_gps_masuk !== false ? 'Aktif' : 'Nonaktif'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {manualSuccessMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-2xl flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{manualSuccessMsg}</span>
        </div>
      )}

      {!todaySchedule.isWorkDay && (
        <div className="p-4 bg-white border border-sky-200 text-slate-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <Calendar className="w-5 h-5 text-sky-600 shrink-0" />
            <div>
              <p className="font-bold text-slate-900">Hari Libur Sekolah ({todaySchedule.reason})</p>
              <p className="text-slate-500 mt-0.5">Pegawai tidak ditandai Alpa atau Belum Absen hari ini.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pengaturan')}
            className="shrink-0 py-1.5 px-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Atur Kalender
          </button>
        </div>
      )}

      {/* Database & Storage Capacity Warning Banner */}
      {storageHealth.level !== 'aman' ? (
        <div
          role="alert"
          className={`rounded-2xl border p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            storageHealth.level === 'kritis'
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                storageHealth.level === 'kritis' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-slate-950'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-sm">
                  {storageHealth.level === 'kritis'
                    ? 'Peringatan Kritis: Penyimpanan Database Hampir Penuh'
                    : 'Peringatan: Penyimpanan Database Mendekati Batas'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10px] tabular-nums ${
                    storageHealth.level === 'kritis'
                      ? 'bg-rose-200 text-rose-900'
                      : 'bg-amber-200 text-amber-900'
                  }`}
                >
                  {storageHealth.highestPercent}% Terpakai
                </span>
              </div>
              <p className="mt-1 font-medium leading-relaxed">{storageHealth.primaryReason}</p>
              <p className="mt-0.5 text-[11px] opacity-90 leading-relaxed">{storageHealth.recommendation}</p>
              <div className="mt-2.5 flex flex-wrap gap-2 text-[11px] font-mono tabular-nums">
                <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-black/10">
                  DB: {storageHealth.database.usedMb} / {storageHealth.database.limitMb} MB ({storageHealth.database.percent}%)
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-black/10">
                  Foto: {storageHealth.storage.usedMb} / {storageHealth.storage.limitMb} MB ({storageHealth.storage.percent}%)
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-black/10">
                  Lokal: {storageHealth.localCache.usedMb} / {storageHealth.localCache.limitMb} MB ({storageHealth.localCache.percent}%)
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (onOpenBackupCleanup ? onOpenBackupCleanup() : onNavigate('pengaturan'))}
            className={`shrink-0 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer whitespace-nowrap ${
              storageHealth.level === 'kritis'
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            <Archive className="w-4 h-4" />
            Backup &amp; Hapus Data Lama
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/85 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-bold text-slate-900">Status Database &amp; Penyimpanan: Aman</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    supabaseConfig.configured
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {supabaseConfig.configured ? 'Supabase Terhubung' : 'Mode Lokal (Belum ke Supabase)'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums truncate">
                DB {storageHealth.database.usedMb}/{storageHealth.database.limitMb} MB · Foto {storageHealth.storage.usedMb}/{storageHealth.storage.limitMb} MB · Lokal {storageHealth.localCache.percent}% · {storageHealth.totalRecords.toLocaleString('id-ID')} data
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (onOpenBackupCleanup ? onOpenBackupCleanup() : onNavigate('pengaturan'))}
            className="shrink-0 py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto"
          >
            <Archive className="w-3.5 h-3.5 text-indigo-600" />
            <span>{supabaseConfig.configured ? 'Kelola Backup' : 'Hubungkan Supabase'}</span>
          </button>
        </div>
      )}

      {/* 3 Focused KPI Cards */}
      <section aria-label="Ringkasan Kehadiran" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={scrollToAttendanceLog}
          className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-xs transition-all flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Hadir Hari Ini</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                    {totalAttended}
                  </span>
                  <span className="text-xs text-slate-500 font-medium tabular-nums">/ {totalStaff} pegawai</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <div className="flex-1 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${attendanceRate}%` }} />
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">{attendanceRate}%</span>
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              {countHadir} hadir{countPulangCepat > 0 ? ` (${countPulangCepat} plg cepat)` : ''} · {countTerlambat} terlambat
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('users')}
          className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-xs transition-all flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {todaySchedule.isWorkDay ? 'Belum Absen Hari Ini' : 'Total Pegawai Aktif'}
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                    {todaySchedule.isWorkDay ? countBelumAbsen : totalStaff}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    {todaySchedule.isWorkDay ? 'pegawai' : 'terdaftar'}
                  </span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-600 tabular-nums">
              Guru: <strong className="text-slate-900">{totalGuru}</strong> · TU:{' '}
              <strong className="text-slate-900">{totalTU}</strong>
            </p>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>{countIzinSakitDinas} izin / sakit / dinas hari ini</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (pendingActivities.length > 0) onNavigate('kegiatan');
            else if (pendingResets.length > 0 && pendingLeaves.length === 0) onNavigate('users');
            else if (pendingLeaves.length > 0) onNavigate('izin');
            else onNavigate('kegiatan');
          }}
          className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-xs transition-all flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Perlu Verifikasi &amp; Izin</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                    {totalPendingQueue}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">antrean</span>
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  totalPendingQueue > 0 ? 'bg-amber-50 text-amber-700' : 'bg-indigo-50 text-indigo-700'
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
            <p className={`mt-3 text-xs font-medium tabular-nums ${totalPendingQueue > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
              {totalPendingQueue > 0
                ? `${pendingActivities.length} jurnal · ${pendingLeaves.length} izin · ${pendingResets.length} sandi`
                : 'Semua jurnal & permohonan telah diproses'}
            </p>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Buka verifikasi jurnal &amp; antrean</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </button>
      </section>

      {/* Pending Action Queue (Izin, Jurnal Kegiatan & Reset Sandi) */}
      {totalPendingQueue > 0 && (
        <section
          aria-label="Antrean Persetujuan Operator"
          className="bg-white border border-slate-200/85 rounded-2xl p-5 shadow-xs flex flex-col gap-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Perlu Tindak Lanjut ({totalPendingQueue})</h2>
              <p className="text-xs text-slate-500 mt-0.5">Verifikasi jurnal kegiatan, izin pegawai, dan permintaan reset sandi</p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setQueueTab('jurnal')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  queueTab === 'jurnal' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                Jurnal ({pendingActivities.length})
              </button>
              <button
                type="button"
                onClick={() => setQueueTab('izin')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  queueTab === 'izin' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                Izin / Cuti ({pendingLeaves.length})
              </button>
              <button
                type="button"
                onClick={() => setQueueTab('reset')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  queueTab === 'reset' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                Reset Sandi ({pendingResets.length})
              </button>
            </div>
          </div>

          {queueTab === 'jurnal' && (
            <div className="flex flex-col divide-y divide-slate-100">
              {pendingActivities.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">Semua jurnal kegiatan telah diverifikasi.</p>
              ) : (
                <>
                  {pendingActivities.slice(0, 6).map((act, idx) => (
                    <div key={`${act.id}-${idx}`} className="py-3 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-bold text-slate-900">{act.user_name}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-indigo-700">{act.jenis_kegiatan}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {act.tanggal} ({act.waktu_mulai?.slice(0, 5)}–{act.waktu_selesai?.slice(0, 5)})
                          </span>
                        </div>
                        <p className="font-semibold text-slate-800 mt-1">{act.judul}</p>
                        {act.deskripsi && (
                          <p className="text-slate-600 mt-0.5 line-clamp-2">{act.deskripsi}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onNavigate('kegiatan')}
                          className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg cursor-pointer"
                        >
                          Detail
                        </button>
                        {onVerifyActivity && (
                          <button
                            type="button"
                            onClick={() => onVerifyActivity(act.id, 'Diverifikasi langsung oleh operator.')}
                            className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Verifikasi
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="pt-3 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Menampilkan {Math.min(6, pendingActivities.length)} dari {pendingActivities.length} jurnal menunggu verifikasi
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('kegiatan')}
                      className="font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                    >
                      Buka Semua Jurnal →
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {queueTab === 'izin' && (
            <div className="flex flex-col divide-y divide-slate-100">
              {pendingLeaves.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">Tidak ada permohonan izin menunggu.</p>
              ) : (
                pendingLeaves.map((leave, idx) => (
                  <div key={`${leave.id}-${idx}`} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-bold text-slate-900">{leave.user_name}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-semibold text-amber-700">{leave.jenis}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {leave.tanggal_mulai} s.d {leave.tanggal_selesai}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-1">{leave.alasan}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onApproveLeave(leave.id, 'Ditolak', 'Pengajuan belum memenuhi syarat.')}
                        className="py-1.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs rounded-lg border border-rose-200 cursor-pointer"
                      >
                        Tolak
                      </button>
                      <button
                        type="button"
                        onClick={() => onApproveLeave(leave.id, 'Disetujui', 'Disetujui oleh operator.')}
                        className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg cursor-pointer"
                      >
                        Setujui
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {queueTab === 'reset' && (
            <div className="flex flex-col divide-y divide-slate-100">
              {pendingResets.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">Tidak ada permintaan reset sandi menunggu.</p>
              ) : (
                pendingResets.map((req, idx) => (
                  <div key={`${req.id}-${idx}`} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-bold text-slate-900">{req.user_nama}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500 tabular-nums">NIP. {req.user_nip || '-'}</span>
                      </div>
                      <p className="text-slate-600 mt-1">{req.alasan || 'Lupa kata sandi'}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {onApprovePasswordReset && (
                        <button
                          type="button"
                          onClick={() => onApprovePasswordReset(req.id, '123456')}
                          className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Reset ke 123456
                        </button>
                      )}
                      {onRejectPasswordReset && (
                        <button
                          type="button"
                          onClick={() => onRejectPasswordReset(req.id)}
                          className="py-1.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs rounded-lg border border-rose-200 cursor-pointer"
                        >
                          Tolak
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      )}

      {/* Today's Attendance Log */}
      <section
        id="admin-attendance-log"
        className="bg-white border border-slate-200/85 rounded-2xl p-5 text-slate-800 shadow-xs flex flex-col gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-bold text-sm sm:text-base text-slate-900">Log Presensi Hari Ini</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {todayRecords.length} presensi tercatat · Klik koreksi jika ada perubahan status/jam
            </p>
          </div>
          {onManualAttendance && (
            <button
              type="button"
              onClick={() => setShowManualModal(true)}
              className="py-2 px-3.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Input Manual
            </button>
          )}
        </div>

        {/* Simple Search + Role Filter */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 text-xs">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={attendanceSearch}
              onChange={e => setAttendanceSearch(e.target.value)}
              placeholder="Cari nama pegawai atau NIP..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-8 py-2 text-xs text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
            />
            {attendanceSearch && (
              <button
                type="button"
                onClick={() => setAttendanceSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              aria-label="Filter role pegawai"
              value={attendanceRoleFilter}
              onChange={e => setAttendanceRoleFilter(e.target.value as 'semua' | 'guru' | 'tu')}
              className="bg-transparent text-xs text-slate-800 font-medium outline-none cursor-pointer"
            >
              <option value="semua">Semua Pegawai</option>
              <option value="guru">Dewan Guru</option>
              <option value="tu">Staf TU</option>
            </select>
          </div>
        </div>

        {filteredTodayRecords.length === 0 ? (
          <div className="text-center py-10 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200 text-slate-500 text-xs">
            {todayRecords.length === 0
              ? 'Belum ada data presensi yang masuk hari ini.'
              : 'Tidak ada data presensi yang sesuai dengan pencarian.'}
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200/80 rounded-2xl">
            <table className="w-full text-xs text-left text-slate-700">
              <thead className="bg-slate-50 text-slate-500 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Pegawai</th>
                  <th className="py-3 px-3 font-mono">Masuk</th>
                  <th className="py-3 px-3 font-mono">Pulang</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-center">Bukti</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTodayRecords.map((rec, idx) => {
                  const hasFotoMasuk = Boolean(rec.foto_masuk);
                  const hasFotoPulang = Boolean(rec.foto_pulang);
                  const hasAnyPhoto = hasFotoMasuk || hasFotoPulang;

                  return (
                    <tr key={`${rec.id}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={getProfileAvatar(
                              profiles.find(
                                p =>
                                  p.user_id === rec.user_id ||
                                  Boolean(rec.user_nip && p.nip === rec.user_nip)
                              )?.foto ?? rec.user_foto
                            )}
                            alt={rec.user_name || ''}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0 bg-[#DFE5E7]"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{rec.user_name}</p>
                            <p className="text-[11px] text-slate-500 truncate">{rec.user_jabatan || '-'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-emerald-700 whitespace-nowrap tabular-nums">
                        {rec.jam_masuk ? rec.jam_masuk.slice(0, 5) : '—'}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-indigo-700 whitespace-nowrap tabular-nums">
                        {rec.jam_pulang ? rec.jam_pulang.slice(0, 5) : '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            rec.status === 'Hadir'
                              ? 'text-emerald-700'
                              : rec.status === 'Terlambat' || rec.status === 'Pulang Cepat'
                              ? 'text-amber-700'
                              : rec.status === 'Alpa'
                              ? 'text-rose-700'
                              : 'text-indigo-700'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPhotoRecord(rec);
                            setActivePhotoViewTab(hasFotoMasuk ? 'masuk' : 'pulang');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-[11px] cursor-pointer"
                        >
                          {hasAnyPhoto ? <Camera className="w-3 h-3 text-emerald-600" /> : <MapPin className="w-3 h-3 text-slate-400" />}
                          <span>{hasAnyPhoto ? 'Foto' : 'GPS'}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPhotoRecord(rec);
                              setActivePhotoViewTab(hasFotoMasuk ? 'masuk' : 'pulang');
                            }}
                            className="p-1.5 bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-700 rounded-lg transition-colors cursor-pointer"
                            title="Lihat Detail"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenCorrection(rec)}
                            className="p-1.5 bg-slate-100 hover:bg-amber-600 hover:text-white text-slate-700 rounded-lg transition-colors cursor-pointer"
                            title="Koreksi Presensi"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Manual Attendance Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Input Presensi Manual</h3>
                <p className="text-xs text-slate-500">Catat kehadiran pegawai karena tugas luar atau kendala perangkat</p>
              </div>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveManualAttendance} className="flex flex-col gap-3.5 text-xs">
              <div>
                <label className="text-slate-700 font-semibold block mb-1">Pilih Pegawai:</label>
                <select
                  value={manualUserId}
                  onChange={e => setManualUserId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 outline-none focus:bg-white focus:border-indigo-500 font-medium"
                >
                  {operationalStaff.map((p, idx) => (
                    <option key={`${p.id || p.user_id || idx}`} value={p.user_id || p.id}>
                      {p.nama} - {p.jabatan}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-semibold block mb-1">Tanggal:</label>
                  <input
                    type="date"
                    required
                    value={manualTanggal}
                    onChange={e => {
                      const nextDate = e.target.value;
                      setManualTanggal(nextDate);
                      if (nextDate) {
                        setManualJamPulang(getCheckoutTimeForDate(nextDate, workSettings).time);
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 outline-none focus:bg-white focus:border-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-700 font-semibold block mb-1">Status:</label>
                  <select
                    value={manualStatus}
                    onChange={e => setManualStatus(e.target.value as AttendanceRecord['status'])}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 outline-none focus:bg-white focus:border-indigo-500 font-medium"
                  >
                    <option value="Hadir">Hadir (Tepat Waktu)</option>
                    <option value="Terlambat">Terlambat</option>
                    <option value="Pulang Cepat">Pulang Cepat</option>
                    <option value="Dinas">Dinas Luar</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Alpa">Alpa</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-semibold block mb-1">Jam Masuk:</label>
                  <input
                    type="text"
                    value={manualJamMasuk}
                    onChange={e => setManualJamMasuk(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-slate-700 font-semibold block mb-1">Jam Pulang:</label>
                  <input
                    type="text"
                    value={manualJamPulang}
                    onChange={e => setManualJamPulang(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-700 font-semibold block mb-1">Keterangan:</label>
                <textarea
                  rows={2}
                  value={manualKeterangan}
                  onChange={e => setManualKeterangan(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl cursor-pointer"
                >
                  Simpan Presensi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Correction Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-slate-900">Koreksi Presensi</h3>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCorrection} className="flex flex-col gap-3.5 text-xs">
              <div>
                <label className="text-slate-500 text-[11px] font-medium">Pegawai:</label>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{editingRecord.user_name}</p>
              </div>

              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Status Baru:</label>
                <select
                  value={correctStatus}
                  onChange={e => setCorrectStatus(e.target.value as AttendanceRecord['status'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
                >
                  <option value="Hadir">Hadir (Tepat Waktu)</option>
                  <option value="Terlambat">Terlambat</option>
                  <option value="Pulang Cepat">Pulang Cepat</option>
                  <option value="Izin">Izin</option>
                  <option value="Sakit">Sakit</option>
                  <option value="Dinas">Dinas</option>
                  <option value="Alpa">Alpa</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Jam Masuk:</label>
                  <input
                    type="text"
                    value={correctJamMasuk}
                    onChange={e => setCorrectJamMasuk(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-slate-700 block mb-1 font-semibold">Jam Pulang:</label>
                  <input
                    type="text"
                    value={correctJamPulang}
                    onChange={e => setCorrectJamPulang(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-700 block mb-1 font-semibold">Alasan Koreksi:</label>
                <textarea
                  required
                  rows={2}
                  placeholder="Contoh: Disposisi dinas luar..."
                  value={correctReason}
                  onChange={e => setCorrectReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl cursor-pointer"
                >
                  Simpan Koreksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo & GPS Detail Modal */}
      {selectedPhotoRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <img
                  src={getProfileAvatar(
                    profiles.find(
                      p =>
                        p.user_id === selectedPhotoRecord.user_id ||
                        Boolean(selectedPhotoRecord.user_nip && p.nip === selectedPhotoRecord.user_nip)
                    )?.foto ?? selectedPhotoRecord.user_foto
                  )}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0 bg-[#DFE5E7]"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-base text-slate-900 truncate">{selectedPhotoRecord.user_name}</h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {selectedPhotoRecord.tanggal} · {selectedPhotoRecord.status}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhotoRecord(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setActivePhotoViewTab('masuk')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  activePhotoViewTab === 'masuk' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Masuk ({selectedPhotoRecord.jam_masuk || '--:--'})
              </button>
              <button
                type="button"
                onClick={() => setActivePhotoViewTab('pulang')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  activePhotoViewTab === 'pulang' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Pulang ({selectedPhotoRecord.jam_pulang || '--:--'})
              </button>
            </div>

            {activePhotoViewTab === 'masuk' ? (
              selectedPhotoRecord.foto_masuk ? (
                <div className="relative w-full aspect-16/10 rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                  <img
                    src={selectedPhotoRecord.foto_masuk}
                    alt="Foto Masuk"
                    className="w-full h-full object-contain cursor-zoom-in"
                    onClick={() => setZoomPhotoUrl(selectedPhotoRecord.foto_masuk)}
                  />
                  <button
                    type="button"
                    onClick={() => setZoomPhotoUrl(selectedPhotoRecord.foto_masuk)}
                    className="absolute top-3 right-3 bg-slate-950/80 text-white p-2 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="py-10 px-6 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
                  Tidak ada lampiran foto masuk (tervalidasi via GPS).
                </div>
              )
            ) : selectedPhotoRecord.foto_pulang ? (
              <div className="relative w-full aspect-16/10 rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                <img
                  src={selectedPhotoRecord.foto_pulang}
                  alt="Foto Pulang"
                  className="w-full h-full object-contain cursor-zoom-in"
                  onClick={() => setZoomPhotoUrl(selectedPhotoRecord.foto_pulang)}
                />
                <button
                  type="button"
                  onClick={() => setZoomPhotoUrl(selectedPhotoRecord.foto_pulang)}
                  className="absolute top-3 right-3 bg-slate-950/80 text-white p-2 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="py-10 px-6 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
                {selectedPhotoRecord.jam_pulang ? 'Tidak ada lampiran foto pulang.' : 'Pegawai belum presensi pulang.'}
              </div>
            )}

            <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="flex items-center gap-1.5 font-medium text-slate-800 tabular-nums">
                <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                Jarak ke sekolah: {selectedPhotoRecord.jarak_meter ?? 0} m
              </span>
              <span className="text-slate-500 italic truncate max-w-xs">
                {selectedPhotoRecord.keterangan || 'Tanpa catatan'}
              </span>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  const rec = selectedPhotoRecord;
                  setSelectedPhotoRecord(null);
                  handleOpenCorrection(rec);
                }}
                className="py-2.5 px-4 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold text-xs rounded-xl border border-amber-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                Koreksi
              </button>
              <button
                type="button"
                onClick={() => setSelectedPhotoRecord(null)}
                className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zoom Photo Modal */}
      {zoomPhotoUrl && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/95 p-4"
          onClick={() => setZoomPhotoUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[92vh] w-full flex flex-col items-center" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomPhotoUrl(null)}
              className="self-end mb-2 text-white p-2 bg-slate-800 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={zoomPhotoUrl}
              alt="Perbesaran Foto"
              className="max-w-full max-h-[78vh] rounded-2xl object-contain"
            />
            <div className="mt-3 flex items-center gap-3">
              <a
                href={zoomPhotoUrl}
                target="_blank"
                rel="noreferrer"
                className="py-2 px-4 bg-indigo-600 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka Ukuran Asli
              </a>
              <button
                type="button"
                onClick={() => setZoomPhotoUrl(null)}
                className="py-2 px-4 bg-slate-800 text-slate-200 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
