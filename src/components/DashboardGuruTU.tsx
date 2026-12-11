import React from 'react';
import {
  CalendarCheck,
  Clock,
  CheckCircle2,
  History,
  FileSpreadsheet,
  FileText,
  Award,
  ChevronRight,
  Calendar,
  MapPin,
  ClipboardCheck,
  Megaphone
} from 'lucide-react';
import {
  Profile,
  AttendanceRecord,
  LeaveRequest,
  ActivityReport,
  PerformanceReport,
  WorkSettings
} from '../types';
import { TabType } from './BottomNav';
import { MonthlyAttendanceChart } from './MonthlyAttendanceChart';
import { getProfileAvatar } from '../lib/defaultAvatar';
import { getTodayDateString } from '../lib/mockData';
import { getCheckoutTimeForDate, isAttendedStatus, isSchoolWorkDay } from '../lib/scheduleUtils';
import { isRecordOwnedByUser } from '../lib/userMatch';

interface DashboardGuruTUProps {
  currentUser: Profile;
  todayAttendance: AttendanceRecord | undefined;
  attendance?: AttendanceRecord[];
  leaveRequests?: LeaveRequest[];
  activityReports?: ActivityReport[];
  performanceReports?: PerformanceReport[];
  workSettings: WorkSettings;
  onNavigate: (tab: TabType) => void;
}

export const DashboardGuruTU: React.FC<DashboardGuruTUProps> = ({
  currentUser,
  todayAttendance,
  attendance = [],
  leaveRequests = [],
  activityReports = [],
  performanceReports = [],
  workSettings,
  onNavigate
}) => {
  const isCheckedIn = Boolean(todayAttendance && todayAttendance.jam_masuk);
  const isCheckedOut = Boolean(todayAttendance && todayAttendance.jam_pulang);
  const todayStr = getTodayDateString();
  const todaySchedule = isSchoolWorkDay(todayStr, workSettings);
  const todayCheckout = getCheckoutTimeForDate(todayStr, workSettings);

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthRecords = attendance.filter(
    a => isRecordOwnedByUser(a, currentUser) && Boolean(a.tanggal && a.tanggal.startsWith(currentMonthPrefix))
  );

  const hadirMonthCount = currentMonthRecords.filter(
    a => a.status === 'Hadir' || a.status === 'Pulang Cepat'
  ).length;
  const terlambatMonthCount = currentMonthRecords.filter(a => a.status === 'Terlambat').length;
  const totalMasukMonth = currentMonthRecords.filter(a => isAttendedStatus(a.status)).length;
  const onTimeRateMonth = totalMasukMonth > 0 ? Math.round((hadirMonthCount / totalMasukMonth) * 100) : 100;

  const myLeaves = leaveRequests.filter(l => isRecordOwnedByUser(l, currentUser));
  const myPendingLeavesCount = myLeaves.filter(l => l.status === 'Menunggu').length;
  const myApprovedLeavesCount = myLeaves.filter(l => l.status === 'Disetujui').length;

  const myActivities = activityReports.filter(a => isRecordOwnedByUser(a, currentUser, { allowNameFallback: true }));
  const myActivitiesThisMonth = myActivities.filter(a => a.tanggal?.startsWith(currentMonthPrefix)).length;
  const myVerifiedActivities = myActivities.filter(a => a.status === 'Diverifikasi').length;

  const myPerformances = performanceReports.filter(p => isRecordOwnedByUser(p, currentUser, { allowNameFallback: true }));
  const latestPerformance = myPerformances[0];

  const todayFormatted = new Date(`${todayStr}T00:00:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const primaryActionLabel = isCheckedOut
    ? 'Lihat Detail Presensi'
    : isCheckedIn
    ? 'Absen Pulang Sekarang'
    : 'Absen Masuk Sekarang';

  const statusText = isCheckedOut
    ? `Lengkap (${todayAttendance?.jam_masuk?.slice(0, 5)} – ${todayAttendance?.jam_pulang?.slice(0, 5)} WIB)`
    : isCheckedIn
    ? `Sudah Masuk (${todayAttendance?.jam_masuk?.slice(0, 5)} WIB · ${todayAttendance?.status})`
    : !todaySchedule.isWorkDay
    ? todaySchedule.reason || 'Hari Libur Sekolah'
    : 'Belum Absen Masuk';

  return (
    <div className="flex flex-col gap-5 sm:gap-6 pb-8 text-slate-800">
      {/* Executive Midnight Navy Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1324] via-[#131F38] to-[#1A2947] border border-slate-800/80 p-5 sm:p-7 text-white shadow-[0_12px_32px_-12px_rgba(15,23,42,0.45)]">
        <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-indigo-500/12 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-amber-400/8 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-5">
          {/* Top Row: User Identity + Single Primary Action */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
              <img
                src={getProfileAvatar(currentUser.foto)}
                alt={currentUser.nama}
                referrerPolicy="no-referrer"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border border-white/20 shrink-0 bg-slate-800"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300 font-medium">
                  <span className="text-amber-300/95 font-semibold">
                    {currentUser.role === 'tu' ? 'Staf Tata Usaha' : 'Dewan Guru'}
                  </span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="font-mono tabular-nums">NIP. {currentUser.nip || '-'}</span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="truncate">{currentUser.jabatan}</span>
                </div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-white mt-1 [text-wrap:balance] truncate">
                  {currentUser.nama}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300/90 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>Status Hari Ini:</span>
                  <strong
                    className={
                      isCheckedOut
                        ? 'text-emerald-300'
                        : isCheckedIn
                        ? 'text-emerald-300'
                        : !todaySchedule.isWorkDay
                        ? 'text-sky-300'
                        : 'text-amber-300'
                    }
                  >
                    {statusText}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('absensi')}
                className={`py-2.5 px-5 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-xs ${
                  isCheckedOut
                    ? 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                    : isCheckedIn
                    ? 'bg-indigo-500 hover:bg-indigo-400 text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                <CalendarCheck className="w-4 h-4 shrink-0" />
                {primaryActionLabel}
              </button>
            </div>
          </div>

          {/* Bottom Hairline Strip: School Workday Calendar & Geofence Mode */}
          <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <Calendar
                className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                  todaySchedule.isWorkDay ? 'text-emerald-300' : 'text-sky-300'
                }`}
              />
              <span className="text-slate-200 leading-relaxed">
                {todaySchedule.isWorkDay ? (
                  <>
                    <strong className="text-white font-semibold">{todayFormatted}</strong>
                    <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                    <span className="font-mono tabular-nums">
                      Masuk {workSettings.jam_masuk} · Pulang {todayCheckout.dayLabel} {todayCheckout.time} WIB
                    </span>
                  </>
                ) : (
                  <>
                    <strong className="text-white font-semibold">Hari Libur Sekolah</strong>
                    <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                    <span>{todaySchedule.reason || 'Tanggal Merah'} (tidak dihitung Alpa)</span>
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-300 shrink-0 tabular-nums">
              <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>
                {workSettings.wajib_gps_masuk !== false
                  ? `Validasi GPS Radius ${workSettings.radius_meter}m`
                  : 'Mode Presensi Non-GPS Aktif'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Metrics Summary Cards Grid */}
      <section aria-label="Ringkasan Aktivitas Pribadi" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Monthly Attendance Summary */}
        <button
          type="button"
          onClick={() => onNavigate('riwayat')}
          className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] hover:shadow-[0_8px_20px_rgba(15,23,42,0.07)] transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          <div className="w-full">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Kehadiran Bulan Ini</p>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                    {totalMasukMonth}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">hari hadir</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 group-hover:bg-emerald-100 transition-colors">
                <History className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-3.5 flex items-center gap-2.5">
              <div className="flex-1 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-600 h-full rounded-full transition-all duration-300"
                  style={{ width: `${totalMasukMonth > 0 ? onTimeRateMonth : 0}%` }}
                />
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums shrink-0">
                {totalMasukMonth > 0 ? `${onTimeRateMonth}%` : '—'}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500 w-full">
            <span className="truncate tabular-nums">
              {hadirMonthCount} tepat waktu · {terlambatMonthCount} terlambat
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
        </button>

        {/* Card 2: Today's Work Hours */}
        <button
          type="button"
          onClick={() => onNavigate('absensi')}
          className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] hover:shadow-[0_8px_20px_rgba(15,23,42,0.07)] transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          <div className="w-full">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Waktu Presensi Hari Ini</p>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                    {todayAttendance?.jam_masuk ? todayAttendance.jam_masuk.slice(0, 5) : '--:--'}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    / {todayAttendance?.jam_pulang ? todayAttendance.jam_pulang.slice(0, 5) : '--:--'}
                  </span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 group-hover:bg-indigo-100 transition-colors">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-600">
              Masuk · Pulang ({todayCheckout.dayLabel} {workSettings.jam_masuk}–{todayCheckout.time})
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500 w-full">
            <span className="truncate">
              {isCheckedOut ? 'Presensi hari ini lengkap' : isCheckedIn ? 'Menunggu presensi pulang' : 'Buka halaman presensi'}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
        </button>

        {/* Card 3: Leave Requests Summary */}
        <button
          type="button"
          onClick={() => onNavigate('izin')}
          className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] hover:shadow-[0_8px_20px_rgba(15,23,42,0.07)] transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          <div className="w-full">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Pengajuan Izin / Dinas</p>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                    {myLeaves.length}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">riwayat</span>
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  myPendingLeavesCount > 0
                    ? 'bg-amber-50 text-amber-700 group-hover:bg-amber-100'
                    : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200/80'
                }`}
              >
                <FileSpreadsheet className="w-5 h-5" />
              </div>
            </div>

            <p className={`mt-3 text-xs font-medium ${myPendingLeavesCount > 0 ? 'text-amber-700' : 'text-slate-600'}`}>
              {myPendingLeavesCount > 0
                ? `${myPendingLeavesCount} pengajuan sedang diproses`
                : 'Tidak ada pengajuan tertunda'}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500 w-full">
            <span className="truncate tabular-nums">{myApprovedLeavesCount} permohonan disetujui</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
        </button>

        {/* Card 4: Activity Journal & Performance Summary */}
        <button
          type="button"
          onClick={() => onNavigate('kegiatan')}
          className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] hover:shadow-[0_8px_20px_rgba(15,23,42,0.07)] transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          <div className="w-full">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Jurnal Kegiatan Bulan Ini</p>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                    {myActivitiesThisMonth}
                  </span>
                  <span className="text-xs text-slate-500 font-medium tabular-nums">
                    / {myActivities.length} total
                  </span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 group-hover:bg-indigo-100 transition-colors">
                <ClipboardCheck className="w-5 h-5" />
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-600 tabular-nums">
              {myVerifiedActivities} jurnal telah diverifikasi
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500 w-full">
            <span className="truncate">
              {latestPerformance ? `SKP terakhir: ${latestPerformance.total_nilai}%` : 'Catat aktivitas harian'}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
        </button>
      </section>

      {/* Quick Access Menu (Clean, Easy to Scan) */}
      <section aria-label="Akses Cepat Layanan" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Akses Cepat Layanan Pegawai</h2>
          <span className="text-xs text-slate-500 hidden sm:inline">Pilih layanan untuk langsung menuju halaman terkait</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('izin')}
            className="group bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-4 text-left shadow-[0_2px_8px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(15,23,42,0.06)] transition-all flex items-start gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                Izin / Sakit / Dinas
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Ajukan surat izin &amp; pantau persetujuan
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('kegiatan')}
            className="group bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-4 text-left shadow-[0_2px_8px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(15,23,42,0.06)] transition-all flex items-start gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                Jurnal Kegiatan
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Catat aktivitas KBM, tugas &amp; upacara
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('riwayat')}
            className="group bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-4 text-left shadow-[0_2px_8px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(15,23,42,0.06)] transition-all flex items-start gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                Riwayat Presensi
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Lihat catatan jam masuk &amp; pulang Anda
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('kinerja')}
            className="group bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-4 text-left shadow-[0_2px_8px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(15,23,42,0.06)] transition-all flex items-start gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                Kinerja &amp; SKP
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Lihat evaluasi indikator &amp; nilai SKP
              </p>
            </div>
          </button>

        </div>
      </section>

      {/* Monthly Attendance Chart */}
      <MonthlyAttendanceChart
        currentUser={currentUser}
        attendance={attendance}
        leaveRequests={leaveRequests}
        workSettings={workSettings}
        onNavigate={onNavigate}
      />

      {/* School Announcements Card (Single Elevation, Clean Hairline Divider) */}
      <section className="bg-white border border-slate-200/85 rounded-2xl p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
            <h3 className="font-bold text-xs sm:text-sm text-slate-900">Pengumuman &amp; Tata Tertib Sekolah</h3>
          </div>
          <span className="text-[11px] text-slate-500 font-medium">Info Admin SMPN 2 Kuningan</span>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          Seluruh bapak/ibu guru dan tenaga administrasi diimbau untuk melakukan presensi masuk dan pulang tepat waktu serta mengisi{' '}
          <strong className="text-slate-900 font-semibold">Jurnal Kegiatan Harian</strong> secara tertib sebelum pukul 16.00 WIB setiap hari kerja aktif.
        </p>
      </section>
    </div>
  );
};
