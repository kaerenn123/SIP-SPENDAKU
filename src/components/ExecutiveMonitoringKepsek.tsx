import React, { useState, useMemo, useEffect } from 'react';
import {
  Profile,
  AttendanceRecord,
  LeaveRequest,
  ActivityReport,
  PerformanceReport,
  PerformanceIndicator,
  WorkSettings,
  NotificationItem
} from '../types';
import { getProfileAvatar } from '../lib/defaultAvatar';
import {
  ShieldCheck,
  TrendingUp,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Download,
  Search,
  Eye,
  GraduationCap,
  Building,
  Printer,
  X,
  Camera,
  CalendarCheck,
  ArrowLeft,
  ChevronRight,
  Check,
  XCircle,
  MessageSquare
} from 'lucide-react';
import { exportToCSV, exportOfficialRecapPDF, exportActivityRecapPDF } from '../lib/exportUtils';
import { getTodayDateString } from '../lib/mockData';
import {
  getCheckoutTimeForDate,
  isAttendedStatus,
  isSchoolWorkDay,
  listEffectiveWorkDates
} from '../lib/scheduleUtils';
import { findProfileInList, getOperationalStaffStats, isRecordOwnedByUser } from '../lib/userMatch';
import { PerformanceReportView } from './PerformanceReportView';
import { AttendanceView } from './AttendanceView';
import { AttendanceHistoryView } from './AttendanceHistoryView';

interface ExecutiveMonitoringKepsekProps {
  currentUser: Profile;
  profiles: Profile[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  activityReports: ActivityReport[];
  performanceReports?: PerformanceReport[];
  indicators?: PerformanceIndicator[];
  workSettings: WorkSettings;
  notifications?: NotificationItem[];
  todayAttendance?: AttendanceRecord;
  activeTab?: string;
  navSignal?: number;
  onNavigateTab?: (tab: string) => void;
  onApproveLeave?: (requestId: string, status: 'Disetujui' | 'Ditolak', catatanAdmin: string) => void;
  onVerifyActivity?: (reportId: string, catatanVerifikasi: string) => void;
  onSubmitPerformance?: (report: Omit<PerformanceReport, 'id' | 'created_at'>) => void;
  onUpdatePerformance?: (report: PerformanceReport) => void;
  onDeletePerformance?: (reportId: string) => void;
  onSubmitAttendance?: (
    type: 'masuk' | 'pulang',
    foto: string | null,
    lat: number | null,
    lon: number | null,
    distance: number | null,
    keterangan: string
  ) => void;
}

type ExecutiveMainTab = 'dashboard' | 'kehadiran' | 'izin' | 'kegiatan' | 'absen_pribadi';

const normalizeMatchNip = (nip?: string | null) => (nip || '').replace(/\s+/g, '');

export const ExecutiveMonitoringKepsek: React.FC<ExecutiveMonitoringKepsekProps> = ({
  currentUser,
  profiles = [],
  attendance = [],
  leaveRequests = [],
  activityReports = [],
  performanceReports = [],
  indicators = [],
  workSettings,
  todayAttendance,
  activeTab = 'dashboard',
  navSignal = 0,
  onNavigateTab,
  onApproveLeave,
  onVerifyActivity,
  onSubmitPerformance,
  onUpdatePerformance,
  onDeletePerformance,
  onSubmitAttendance
}) => {
  const kepsekMustAttend = workSettings.kepsek_wajib_absen === true;

  const mapPropTabToMain = (tab?: string): ExecutiveMainTab => {
    if (tab === 'absensi' || tab === 'rekap') return 'kehadiran';
    if (tab === 'izin') return 'izin';
    if (tab === 'kegiatan' || tab === 'kinerja') return 'kegiatan';
    return 'dashboard';
  };

  const [mainTab, setMainTab] = useState<ExecutiveMainTab>(() => mapPropTabToMain(activeTab));
  const [kehadiranMode, setKehadiranMode] = useState<'harian' | 'rekap'>(
    activeTab === 'rekap' ? 'rekap' : 'harian'
  );
  const [kegiatanMode, setKegiatanMode] = useState<'jurnal' | 'rekap_kegiatan' | 'skp'>(
    activeTab === 'kinerja' ? 'skp' : 'jurnal'
  );

  useEffect(() => {
    setMainTab(mapPropTabToMain(activeTab));
    if (activeTab === 'rekap') setKehadiranMode('rekap');
    else if (activeTab === 'absensi') setKehadiranMode('harian');
    if (activeTab === 'kinerja') setKegiatanMode('skp');
    else if (activeTab === 'kegiatan') setKegiatanMode('jurnal');
    setSearchEmployee('');
  }, [activeTab, navSignal]);

  useEffect(() => {
    if (!kepsekMustAttend && mainTab === 'absen_pribadi') {
      setMainTab('dashboard');
    }
  }, [kepsekMustAttend, mainTab]);

  const switchMainTab = (
    tab: ExecutiveMainTab,
    subMode?: 'harian' | 'rekap' | 'jurnal' | 'rekap_kegiatan' | 'skp'
  ) => {
    setSearchEmployee('');
    setMainTab(tab);
    if (subMode === 'harian' || subMode === 'rekap') setKehadiranMode(subMode);
    if (subMode === 'jurnal' || subMode === 'rekap_kegiatan' || subMode === 'skp') {
      setKegiatanMode(subMode);
    }
    if (onNavigateTab && tab !== 'absen_pribadi') {
      if (tab === 'kehadiran') onNavigateTab(subMode === 'rekap' ? 'rekap' : 'absensi');
      else if (tab === 'kegiatan') onNavigateTab(subMode === 'skp' ? 'kinerja' : 'kegiatan');
      else onNavigateTab(tab);
    }
  };

  const todayStr = getTodayDateString();
  const currentYear = new Date().getFullYear();

  const [searchEmployee, setSearchEmployee] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<'semua' | 'guru' | 'tu'>('semua');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<string>('semua');
  const [rekapPeriodType, setRekapPeriodType] = useState<'bulanan' | 'tahunan'>('bulanan');
  const [kegiatanCategoryFilter, setKegiatanCategoryFilter] = useState<'semua' | 'guru' | 'tu' | 'upacara'>('semua');
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<'semua' | 'Menunggu' | 'Disetujui' | 'Ditolak'>('Menunggu');

  const [selectedEmployeeDetail, setSelectedEmployeeDetail] = useState<Profile | null>(null);
  const [selectedStaffActivityDetail, setSelectedStaffActivityDetail] = useState<{
    staff: Profile;
    reports: ActivityReport[];
    totalHours: number;
  } | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string; meta?: string } | null>(null);
  const [previewImageFailed, setPreviewImageFailed] = useState<boolean>(false);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [rekapFeedback, setRekapFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    downloadUrl?: string;
    downloadName?: string;
  } | null>(null);

  const [leaveDecisionModal, setLeaveDecisionModal] = useState<{
    request: LeaveRequest;
    decision: 'Disetujui' | 'Ditolak';
  } | null>(null);
  const [leaveDecisionNote, setLeaveDecisionNote] = useState<string>('');

  const [activityVerifyModal, setActivityVerifyModal] = useState<ActivityReport | null>(null);
  const [activityVerifyNote, setActivityVerifyNote] = useState<string>(
    'Telah diperiksa dan diverifikasi oleh Kepala Sekolah.'
  );

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 4000);
  };

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([currentYear - 1, currentYear, currentYear + 1]);
    attendance.forEach(a => {
      if (a.tanggal && a.tanggal.length >= 4) {
        const y = Number(a.tanggal.slice(0, 4));
        if (!Number.isNaN(y) && y > 2020 && y < 2100) yearSet.add(y);
      }
    });
    activityReports.forEach(a => {
      if (a.tanggal && a.tanggal.length >= 4) {
        const y = Number(a.tanggal.slice(0, 4));
        if (!Number.isNaN(y) && y > 2020 && y < 2100) yearSet.add(y);
      }
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [attendance, activityReports, currentYear]);

  const staffStats = useMemo(
    () => getOperationalStaffStats(profiles, workSettings),
    [profiles, workSettings]
  );
  const operationalStaff = staffStats.staff;
  const totalGuru = staffStats.totalGuru;
  const totalTU = staffStats.totalTU;
  const totalStaff = staffStats.totalStaff;

  const todaySchedule = isSchoolWorkDay(todayStr, workSettings);
  const todayCheckoutSchedule = getCheckoutTimeForDate(todayStr, workSettings);
  const selectedDateSchedule = isSchoolWorkDay(selectedDate, workSettings);

  const matchesStaffIdentity = (
    staff: Profile,
    userId?: string | null,
    userNip?: string | null,
    userName?: string | null
  ): boolean => {
    if (
      isRecordOwnedByUser(
        { user_id: userId, user_nip: userNip, user_name: userName },
        staff,
        { allowNameFallback: true }
      )
    ) {
      return true;
    }
    const cleanStaffNip = normalizeMatchNip(staff.nip);
    const cleanRecNip = normalizeMatchNip(userNip);
    return Boolean(cleanStaffNip && cleanRecNip && cleanStaffNip === cleanRecNip);
  };

  const todayRecords = useMemo(() => attendance.filter(a => a.tanggal === todayStr), [attendance, todayStr]);

  const todayStaffAttendance = useMemo(() => {
    return operationalStaff.map(staff => {
      const rec = todayRecords.find(r => matchesStaffIdentity(staff, r.user_id, r.user_nip));
      const approvedLeave =
        !rec &&
        leaveRequests.find(
          l =>
            l.status === 'Disetujui' &&
            l.tanggal_mulai <= todayStr &&
            l.tanggal_selesai >= todayStr &&
            matchesStaffIdentity(staff, l.user_id, l.user_nip, l.user_name)
        );

      const resolvedStatus = rec
        ? rec.status
        : approvedLeave
        ? approvedLeave.jenis === 'Cuti'
          ? 'Izin'
          : approvedLeave.jenis
        : todaySchedule.isWorkDay
        ? 'Belum Absen'
        : 'Libur';

      return {
        staff,
        record: rec,
        status: resolvedStatus,
        isComplete: Boolean(rec?.jam_masuk && rec?.jam_pulang)
      };
    });
  }, [operationalStaff, todayRecords, leaveRequests, todayStr, todaySchedule.isWorkDay]);

  const countHadirToday = todayStaffAttendance.filter(
    i => i.record && isAttendedStatus(i.record.status)
  ).length;
  const countTerlambatToday = todayStaffAttendance.filter(
    i => i.record && i.record.status === 'Terlambat'
  ).length;
  const countBelumMasukToday = todaySchedule.isWorkDay
    ? todayStaffAttendance.filter(i => i.status === 'Belum Absen').length
    : 0;
  const countLengkapToday = todayStaffAttendance.filter(i => i.isComplete).length;
  const countIzinToday = todayStaffAttendance.filter(i => ['Izin', 'Sakit', 'Dinas'].includes(i.status)).length;

  const attendancePercentageToday =
    totalStaff > 0 ? Math.min(100, Math.round((countHadirToday / totalStaff) * 100)) : 0;

  const selectedDateRecords = useMemo(() => attendance.filter(a => a.tanggal === selectedDate), [attendance, selectedDate]);

  const selectedDateStaffAttendance = useMemo(() => {
    const isPastDate = selectedDate < todayStr;
    return operationalStaff.map(staff => {
      const rec = selectedDateRecords.find(r => matchesStaffIdentity(staff, r.user_id, r.user_nip));
      const approvedLeave =
        !rec &&
        leaveRequests.find(
          l =>
            l.status === 'Disetujui' &&
            l.tanggal_mulai <= selectedDate &&
            l.tanggal_selesai >= selectedDate &&
            matchesStaffIdentity(staff, l.user_id, l.user_nip, l.user_name)
        );

      const resolvedStatus = rec
        ? rec.status
        : approvedLeave
        ? approvedLeave.jenis === 'Cuti'
          ? 'Izin'
          : approvedLeave.jenis
        : !selectedDateSchedule.isWorkDay
        ? 'Libur'
        : isPastDate
        ? 'Alpa'
        : 'Belum Masuk';

      return { staff, record: rec, status: resolvedStatus };
    });
  }, [operationalStaff, selectedDateRecords, leaveRequests, selectedDate, todayStr, selectedDateSchedule.isWorkDay]);

  const totalPendingReports = activityReports.filter(a => a.status !== 'Diverifikasi').length;
  const pendingLeaveRequests = leaveRequests.filter(l => l.status === 'Menunggu');

  // 7-Day Trend Chart Data
  const last7DaysTrend = useMemo(() => {
    const days: {
      label: string;
      hadir: number;
      total: number;
      pct: number;
      isWorkDay: boolean;
      reason?: string;
    }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayLabel = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' });
      const daySchedule = isSchoolWorkDay(ds, workSettings);
      const dayRecs = attendance.filter(a => a.tanggal === ds);
      const hadirCount = dayRecs.filter(a => isAttendedStatus(a.status)).length;
      const pct = totalStaff > 0 ? Math.min(100, Math.round((hadirCount / totalStaff) * 100)) : 0;

      days.push({
        label: dayLabel,
        hadir: hadirCount,
        total: totalStaff,
        pct,
        isWorkDay: daySchedule.isWorkDay,
        reason: daySchedule.reason
      });
    }
    return days;
  }, [attendance, totalStaff, workSettings]);

  const teacherAttendanceRate = useMemo(() => {
    const guruToday = todayStaffAttendance.filter(i => i.staff.role === 'guru');
    const hadir = guruToday.filter(
      i => i.record && isAttendedStatus(i.record.status)
    ).length;
    return guruToday.length > 0 ? Math.min(100, Math.round((hadir / guruToday.length) * 100)) : 0;
  }, [todayStaffAttendance]);

  const tuAttendanceRate = useMemo(() => {
    const tuToday = todayStaffAttendance.filter(i => i.staff.role === 'tu' || i.staff.role === 'admin');
    const hadir = tuToday.filter(
      i => i.record && isAttendedStatus(i.record.status)
    ).length;
    return tuToday.length > 0 ? Math.min(100, Math.round((hadir / tuToday.length) * 100)) : 0;
  }, [todayStaffAttendance]);

  const filteredAttendanceList = useMemo(() => {
    return selectedDateStaffAttendance.filter(item => {
      if (selectedRole !== 'semua') {
        if (selectedRole === 'guru' && item.staff.role !== 'guru') return false;
        if (selectedRole === 'tu' && item.staff.role !== 'tu' && item.staff.role !== 'admin') return false;
      }
      if (searchEmployee.trim()) {
        const query = searchEmployee.toLowerCase();
        const matchName = item.staff.nama.toLowerCase().includes(query);
        const matchNip = (item.staff.nip || '').includes(searchEmployee);
        if (!matchName && !matchNip) return false;
      }
      if (attendanceStatusFilter !== 'semua') {
        if (attendanceStatusFilter === 'Alpa' && item.status === 'Belum Masuk') return false;
        if (item.status !== attendanceStatusFilter) return false;
      }
      return true;
    });
  }, [selectedDateStaffAttendance, selectedRole, searchEmployee, attendanceStatusFilter]);

  const rekapData = useMemo(() => {
    let startDate = '';
    let endDate = '';
    let periodLabel = '';

    if (rekapPeriodType === 'bulanan') {
      startDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
      const lastDay = new Date(selectedYear, selectedMonth, 0).getDate();
      endDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      const monthNames = [
        '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
      ];
      periodLabel = `Bulan ${monthNames[selectedMonth]} ${selectedYear}`;
    } else {
      startDate = `${selectedYear}-01-01`;
      endDate = `${selectedYear}-12-31`;
      periodLabel = `Tahun ${selectedYear}`;
    }

    const effectiveWorkDates = listEffectiveWorkDates(startDate, endDate, workSettings, true);
    const workingDays = effectiveWorkDates.length;
    const rangeRecords = attendance.filter(a => a.tanggal >= startDate && a.tanggal <= endDate);

    const rows = operationalStaff
      .filter(staff => {
        if (selectedRole !== 'semua') {
          if (selectedRole === 'guru' && staff.role !== 'guru') return false;
          if (selectedRole === 'tu' && staff.role !== 'tu' && staff.role !== 'admin') return false;
        }
        if (searchEmployee.trim()) {
          const q = searchEmployee.toLowerCase();
          return staff.nama.toLowerCase().includes(q) || (staff.nip || '').includes(q);
        }
        return true;
      })
      .map(staff => {
        const staffRecs = rangeRecords.filter(r => matchesStaffIdentity(staff, r.user_id, r.user_nip));
        const recordedDates = new Set(staffRecs.map(r => r.tanggal));

        const hadir = staffRecs.filter(r => r.status === 'Hadir' || r.status === 'Pulang Cepat').length;
        const terlambat = staffRecs.filter(r => r.status === 'Terlambat').length;
        const totalHadir = hadir + terlambat;

        let izin = staffRecs.filter(r => r.status === 'Izin').length;
        let sakit = staffRecs.filter(r => r.status === 'Sakit').length;
        let dinas = staffRecs.filter(r => r.status === 'Dinas').length;

        const staffLeaves = leaveRequests.filter(
          l =>
            matchesStaffIdentity(staff, l.user_id, l.user_nip, l.user_name) &&
            l.status === 'Disetujui' &&
            l.tanggal_mulai <= endDate &&
            l.tanggal_selesai >= startDate
        );

        if (staffLeaves.length > 0) {
          effectiveWorkDates.forEach(ds => {
            if (recordedDates.has(ds)) return;
            const leaveOnDate = staffLeaves.find(l => l.tanggal_mulai <= ds && l.tanggal_selesai >= ds);
            if (leaveOnDate) {
              if (leaveOnDate.jenis === 'Sakit') sakit += 1;
              else if (leaveOnDate.jenis === 'Dinas') dinas += 1;
              else izin += 1;
            }
          });
        }

        const totalAccounted = totalHadir + izin + sakit + dinas;
        const alpa = workingDays > 0 ? Math.max(0, workingDays - totalAccounted) : 0;
        const persentase =
          workingDays > 0
            ? Math.min(100, Math.round((totalHadir / workingDays) * 100))
            : totalHadir > 0
            ? 100
            : 0;

        return { staff, workingDays, hadir, terlambat, totalHadir, izin, sakit, dinas, alpa, persentase };
      });

    return { periodLabel, workingDays, rows };
  }, [attendance, leaveRequests, operationalStaff, workSettings, rekapPeriodType, selectedMonth, selectedYear, selectedRole, searchEmployee]);

  const handleExportExcel = () => {
    try {
      const headers = ['No', 'Nama Pegawai', 'NIP', 'Jabatan', 'Hari Kerja', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Dinas', 'Alpa', 'Persentase (%)'];
      const rows = rekapData.rows.map((item, idx) => [
        idx + 1, item.staff.nama, item.staff.nip || '-', item.staff.jabatan,
        item.workingDays, item.hadir, item.terlambat, item.izin, item.sakit, item.dinas, item.alpa, `${item.persentase}%`
      ]);
      exportToCSV(`Rekap_Kehadiran_${rekapData.periodLabel.replace(/[\s/\\:]/g, '_')}`, headers, rows);
      setRekapFeedback({ type: 'success', text: `File Excel (.csv) ${rekapData.periodLabel} berhasil diunduh.` });
    } catch {
      setRekapFeedback({ type: 'error', text: 'Gagal mengunduh file Excel.' });
    }
  };

  const handleExportPDF = () => {
    if (rekapData.rows.length === 0) {
      setRekapFeedback({ type: 'error', text: 'Tidak ada data pegawai untuk dicetak.' });
      return;
    }
    setIsExportingPDF(true);
    try {
      const safePeriod = rekapData.periodLabel.replace(/[\s/\\:().]+/g, '_').replace(/^_+|_+$/g, '');
      const kategoriLabel =
        selectedRole === 'semua' ? 'Semua Pegawai (Guru & TU)' : selectedRole === 'guru' ? 'Dewan Guru' : 'Tenaga Administrasi (TU)';
      const pdfFilename = `REKAP_KEHADIRAN_${safePeriod || 'LAPORAN'}`;
      const blobUrl = exportOfficialRecapPDF({
        filename: pdfFilename,
        title: 'LAPORAN REKAPITULASI KEHADIRAN PEGAWAI',
        periode: `${rekapData.periodLabel} (${rekapData.workingDays} Hari Kerja)`,
        kategoriLabel,
        settings: workSettings,
        rows: rekapData.rows.map((row, idx) => ({
          no: idx + 1, nip: row.staff.nip || '-', nama: row.staff.nama, jabatan: row.staff.jabatan,
          hadir: row.hadir, terlambat: row.terlambat, izin: row.izin, sakit: row.sakit, dinas: row.dinas, alpa: row.alpa, persentase: row.persentase
        }))
      });
      setRekapFeedback(prev => {
        if (prev?.downloadUrl) URL.revokeObjectURL(prev.downloadUrl);
        return {
          type: 'success',
          text: `Dokumen PDF ${rekapData.periodLabel} berhasil dibuat.`,
          downloadUrl: blobUrl,
          downloadName: `${pdfFilename}.pdf`
        };
      });
    } catch {
      setRekapFeedback({ type: 'error', text: 'Gagal membuat dokumen PDF.' });
    } finally {
      setIsExportingPDF(false);
    }
  };

  const activityRekapData = useMemo(() => {
    const monthNames = [
      '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const datePrefix =
      rekapPeriodType === 'bulanan'
        ? `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`
        : `${selectedYear}`;
    const periodLabel =
      rekapPeriodType === 'bulanan'
        ? `Bulan ${monthNames[selectedMonth]} ${selectedYear}`
        : `Tahun ${selectedYear}`;

    const calcHours = (mulai?: string, selesai?: string): number => {
      if (!mulai || !selesai) return 0;
      const [h1, m1] = mulai.split(':').map(Number);
      const [h2, m2] = selesai.split(':').map(Number);
      if (!Number.isFinite(h1) || !Number.isFinite(m1) || !Number.isFinite(h2) || !Number.isFinite(m2)) {
        return 0;
      }
      const diff = h2 * 60 + m2 - (h1 * 60 + m1);
      return diff > 0 ? diff / 60 : 0;
    };

    const rangeActs = activityReports.filter(act => Boolean(act.tanggal && act.tanggal.startsWith(datePrefix)));

    const rows = operationalStaff
      .filter(staff => {
        if (selectedRole !== 'semua') {
          if (selectedRole === 'guru' && staff.role !== 'guru') return false;
          if (selectedRole === 'tu' && staff.role !== 'tu' && staff.role !== 'admin') return false;
        }
        if (searchEmployee.trim()) {
          const q = searchEmployee.toLowerCase();
          return staff.nama.toLowerCase().includes(q) || (staff.nip || '').includes(searchEmployee);
        }
        return true;
      })
      .map(staff => {
        const staffActs = rangeActs
          .filter(act => matchesStaffIdentity(staff, act.user_id, null, act.user_name))
          .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));

        const totalJurnal = staffActs.length;
        const diverifikasi = staffActs.filter(a => a.status === 'Diverifikasi').length;
        const menunggu = staffActs.filter(a => a.status !== 'Diverifikasi').length;
        const totalHours = staffActs.reduce((sum, a) => sum + calcHours(a.waktu_mulai, a.waktu_selesai), 0);
        const terakhirLapor = staffActs[0]?.tanggal || '-';

        return {
          staff,
          totalJurnal,
          diverifikasi,
          menunggu,
          totalHours,
          terakhirLapor,
          reports: staffActs
        };
      });

    const summary = rows.reduce(
      (acc, r) => {
        acc.totalJurnal += r.totalJurnal;
        acc.diverifikasi += r.diverifikasi;
        acc.menunggu += r.menunggu;
        acc.totalHours += r.totalHours;
        if (r.totalJurnal > 0) acc.staffAktifLapor += 1;
        return acc;
      },
      { totalJurnal: 0, diverifikasi: 0, menunggu: 0, totalHours: 0, staffAktifLapor: 0 }
    );

    return { periodLabel, rows, summary };
  }, [activityReports, operationalStaff, rekapPeriodType, selectedMonth, selectedYear, selectedRole, searchEmployee]);

  const handleExportActivityExcel = () => {
    try {
      const headers = [
        'No',
        'NIP',
        'Nama Pegawai',
        'Jabatan',
        'Total Jurnal',
        'Diverifikasi',
        'Menunggu',
        'Total Durasi (Jam)',
        'Terakhir Lapor'
      ];
      const rows = activityRekapData.rows.map((item, idx) => [
        idx + 1,
        item.staff.nip || '-',
        item.staff.nama,
        item.staff.jabatan,
        item.totalJurnal,
        item.diverifikasi,
        item.menunggu,
        item.totalHours.toFixed(1),
        item.terakhirLapor
      ]);
      exportToCSV(
        `Rekap_Kegiatan_${activityRekapData.periodLabel.replace(/[\s/\\:]/g, '_')}`,
        headers,
        rows
      );
      setRekapFeedback({
        type: 'success',
        text: `File Excel (.csv) rekap kegiatan ${activityRekapData.periodLabel} berhasil diunduh.`
      });
    } catch {
      setRekapFeedback({ type: 'error', text: 'Gagal mengunduh file Excel rekap kegiatan.' });
    }
  };

  const handleExportActivityPDF = () => {
    if (activityRekapData.rows.length === 0) {
      setRekapFeedback({ type: 'error', text: 'Tidak ada data pegawai untuk dicetak.' });
      return;
    }
    setIsExportingPDF(true);
    try {
      const safePeriod = activityRekapData.periodLabel
        .replace(/[\s/\\:().]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const kategoriLabel =
        selectedRole === 'semua'
          ? 'Semua Pegawai (Guru & TU)'
          : selectedRole === 'guru'
          ? 'Dewan Guru'
          : 'Tenaga Administrasi (TU)';
      const pdfFilename = `REKAP_KEGIATAN_${safePeriod || 'LAPORAN'}`;
      const blobUrl = exportActivityRecapPDF({
        filename: pdfFilename,
        title: 'REKAPITULASI LAPORAN KEGIATAN PEGAWAI',
        periode: activityRekapData.periodLabel,
        kategoriLabel,
        settings: workSettings,
        rows: activityRekapData.rows.map((row, idx) => ({
          no: idx + 1,
          nip: row.staff.nip || '-',
          nama: row.staff.nama,
          jabatan: row.staff.jabatan,
          totalJurnal: row.totalJurnal,
          diverifikasi: row.diverifikasi,
          menunggu: row.menunggu,
          totalJam: row.totalHours,
          terakhirLapor: row.terakhirLapor
        }))
      });
      setRekapFeedback(prev => {
        if (prev?.downloadUrl) URL.revokeObjectURL(prev.downloadUrl);
        return {
          type: 'success',
          text: `Dokumen PDF rekap kegiatan ${activityRekapData.periodLabel} berhasil dibuat.`,
          downloadUrl: blobUrl,
          downloadName: `${pdfFilename}.pdf`
        };
      });
    } catch {
      setRekapFeedback({ type: 'error', text: 'Gagal membuat dokumen PDF rekap kegiatan.' });
    } finally {
      setIsExportingPDF(false);
    }
  };

  const filteredActivities = useMemo(() => {
    return activityReports.filter(report => {
      if (kegiatanCategoryFilter === 'guru') {
        const user =
          findProfileInList(profiles, report.user_id) ||
          profiles.find(p => p.nama === report.user_name);
        if (user && user.role !== 'guru') return false;
      } else if (kegiatanCategoryFilter === 'tu') {
        const user =
          findProfileInList(profiles, report.user_id) ||
          profiles.find(p => p.nama === report.user_name);
        if (user && user.role !== 'tu' && user.role !== 'admin') return false;
      } else if (kegiatanCategoryFilter === 'upacara') {
        if (report.jenis_kegiatan !== 'Upacara Bendera') return false;
      }
      if (searchEmployee.trim()) {
        const q = searchEmployee.toLowerCase();
        if (
          !(report.user_name || '').toLowerCase().includes(q) &&
          !(report.judul || '').toLowerCase().includes(q) &&
          !(report.jenis_kegiatan || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [activityReports, kegiatanCategoryFilter, profiles, searchEmployee]);

  const filteredLeaveRequests = useMemo(() => {
    return leaveRequests.filter(req => {
      if (leaveStatusFilter !== 'semua' && req.status !== leaveStatusFilter) return false;
      if (searchEmployee.trim()) {
        const q = searchEmployee.toLowerCase();
        if (
          !(req.user_name || '').toLowerCase().includes(q) &&
          !(req.alasan || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [leaveRequests, leaveStatusFilter, searchEmployee]);

  const handleConfirmLeaveDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveDecisionModal || !onApproveLeave) return;
    onApproveLeave(leaveDecisionModal.request.id, leaveDecisionModal.decision, leaveDecisionNote.trim());
    showToast(`Permohonan ${leaveDecisionModal.request.jenis} (${leaveDecisionModal.request.user_name}) telah ${leaveDecisionModal.decision.toLowerCase()}.`);
    setLeaveDecisionModal(null);
    setLeaveDecisionNote('');
  };

  const handleConfirmActivityVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityVerifyModal || !onVerifyActivity) return;
    onVerifyActivity(activityVerifyModal.id, activityVerifyNote.trim() || 'Diverifikasi oleh Kepala Sekolah.');
    showToast(`Laporan "${activityVerifyModal.judul}" telah diverifikasi.`);
    setActivityVerifyModal(null);
  };

  const resolveValidAttachmentUrl = (attachment?: string | null): string | null => {
    if (!attachment) return null;
    const trimmed = attachment.trim();
    if (trimmed.startsWith('data:image/') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
      return trimmed;
    }
    return null;
  };

  const isKepsekCheckedIn = Boolean(todayAttendance && todayAttendance.jam_masuk);
  const isKepsekCheckedOut = Boolean(todayAttendance && todayAttendance.jam_pulang);

  const todayFormatted = new Date(`${todayStr}T00:00:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  return (
    <div className="flex flex-col gap-4 md:gap-5 max-w-7xl mx-auto pb-16 text-slate-800">
      {/* Calm Executive Header */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0B1324] via-[#131F38] to-[#1A2947] border border-slate-800/80 p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300 font-medium mb-1.5">
                <span className="text-amber-300 font-semibold">Kepala Sekolah</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="truncate">{currentUser.nama}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>{todayFormatted}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
                Pemantauan Sekolah
              </h1>
            </div>

            {kepsekMustAttend && onSubmitAttendance && (
              <button
                type="button"
                onClick={() => switchMainTab('absen_pribadi')}
                className="shrink-0 py-2 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap self-start lg:self-auto"
              >
                <CalendarCheck className="w-4 h-4" />
                {isKepsekCheckedOut
                  ? 'Sudah Absen Lengkap'
                  : isKepsekCheckedIn
                  ? 'Absen Pulang Saya'
                  : 'Absen Mandiri Saya'}
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-300 shrink-0" />
              {todaySchedule.isWorkDay
                ? `Hari Kerja Efektif · Masuk ${workSettings.jam_masuk} WIB · Pulang ${todayCheckoutSchedule.dayLabel} ${todayCheckoutSchedule.time} WIB`
                : `Hari Libur (${todaySchedule.reason || 'Tanggal Merah'})`}
            </span>
          </div>
        </div>
      </section>

      {actionToast && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-2xl flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{actionToast}</span>
        </div>
      )}

      {/* Simplified 4-Tab Desktop Navigation */}
      <nav
        aria-label="Navigasi Kepala Sekolah"
        className="hidden md:flex items-center gap-1 p-1.5 bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-x-auto"
      >
        <button
          type="button"
          onClick={() => switchMainTab('dashboard')}
          className={`px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            mainTab === 'dashboard' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <TrendingUp className={`w-3.5 h-3.5 ${mainTab === 'dashboard' ? 'text-amber-300' : 'text-slate-500'}`} />
          Ringkasan
        </button>

        <button
          type="button"
          onClick={() => switchMainTab('kehadiran', 'harian')}
          className={`px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            mainTab === 'kehadiran' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Calendar className={`w-3.5 h-3.5 ${mainTab === 'kehadiran' ? 'text-amber-300' : 'text-slate-500'}`} />
          Kehadiran &amp; Rekap
        </button>

        <button
          type="button"
          onClick={() => switchMainTab('izin')}
          className={`px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            mainTab === 'izin' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ShieldCheck className={`w-3.5 h-3.5 ${mainTab === 'izin' ? 'text-amber-300' : 'text-slate-500'}`} />
          Izin &amp; Dinas
          {pendingLeaveRequests.length > 0 && (
            <span className={`text-[10px] font-mono font-bold tabular-nums ${mainTab === 'izin' ? 'text-amber-300' : 'text-amber-600'}`}>
              ({pendingLeaveRequests.length})
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => switchMainTab('kegiatan', 'jurnal')}
          className={`px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            mainTab === 'kegiatan' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <FileText className={`w-3.5 h-3.5 ${mainTab === 'kegiatan' ? 'text-amber-300' : 'text-slate-500'}`} />
          Kegiatan &amp; Kinerja
          {totalPendingReports > 0 && (
            <span className={`text-[10px] font-mono font-bold tabular-nums ${mainTab === 'kegiatan' ? 'text-amber-300' : 'text-indigo-600'}`}>
              ({totalPendingReports})
            </span>
          )}
        </button>

        {kepsekMustAttend && (
          <button
            type="button"
            onClick={() => switchMainTab('absen_pribadi')}
            className={`px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              mainTab === 'absen_pribadi' ? 'bg-indigo-700 text-white font-semibold' : 'text-indigo-700 hover:bg-indigo-50'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            Absen Saya
          </button>
        )}
      </nav>

      {/* Mobile Back Bar for Self-Attendance */}
      {mainTab === 'absen_pribadi' && (
        <div className="md:hidden flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-3">
          <button
            type="button"
            onClick={() => switchMainTab('dashboard')}
            className="text-xs font-semibold text-indigo-700 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
          <span className="text-xs font-semibold text-slate-700">Absen Mandiri</span>
        </div>
      )}

      {/* VIEW 1: RINGKASAN EKSEKUTIF */}
      {mainTab === 'dashboard' && (
        <div className="flex flex-col gap-5">
          {/* 3 Clean Executive KPI Cards */}
          <section aria-label="Ringkasan Utama" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => switchMainTab('kehadiran', 'harian')}
              className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-xs transition flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Hadir Hari Ini</p>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                        {countHadirToday}
                      </span>
                      <span className="text-xs text-slate-500 font-medium tabular-nums">/ {totalStaff} pegawai</span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <CalendarCheck className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <div className="flex-1 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${attendancePercentageToday}%` }} />
                  </div>
                  <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                    {attendancePercentageToday}%
                  </span>
                </div>
              </div>
              <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>{countLengkapToday} lengkap · {countBelumMasukToday} belum masuk</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => switchMainTab('kehadiran', 'harian')}
              className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-xs transition flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Terlambat &amp; Izin Hari Ini</p>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                        {countTerlambatToday}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">terlambat</span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-600 tabular-nums">
                  Izin / Sakit / Dinas: <strong className="text-slate-900">{countIzinToday}</strong> pegawai
                </p>
              </div>
              <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>Lihat daftar kehadiran harian</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => switchMainTab(pendingLeaveRequests.length > 0 ? 'izin' : 'kegiatan', 'jurnal')}
              className="group text-left bg-white border border-slate-200/85 hover:border-slate-300 rounded-2xl p-5 shadow-xs transition flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Menunggu Persetujuan</p>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                        {pendingLeaveRequests.length + totalPendingReports}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">item</span>
                    </div>
                  </div>
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      pendingLeaveRequests.length + totalPendingReports > 0
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-600 tabular-nums">
                  <strong className="text-slate-900">{pendingLeaveRequests.length}</strong> izin ·{' '}
                  <strong className="text-slate-900">{totalPendingReports}</strong> jurnal kegiatan
                </p>
              </div>
              <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>Tinjau pengajuan &amp; laporan</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          </section>

          {/* 1 Clean Trend Chart + Unit Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white border border-slate-200/85 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Tren Kehadiran 7 Hari Terakhir</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Persentase kehadiran seluruh guru &amp; staf TU</p>
                </div>
                <button
                  type="button"
                  onClick={() => switchMainTab('kehadiran', 'rekap')}
                  className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 cursor-pointer whitespace-nowrap"
                >
                  Rekap Bulanan →
                </button>
              </div>

              <div className="h-44 flex items-end justify-between gap-2 sm:gap-3 pt-3 px-1">
                {last7DaysTrend.map((item, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <span className="text-[11px] font-mono font-medium text-slate-600 tabular-nums">
                      {!item.isWorkDay && item.hadir === 0 ? 'Libur' : `${item.pct}%`}
                    </span>
                    <div className="w-full max-w-[38px] bg-slate-100 rounded-lg relative overflow-hidden h-full flex flex-col justify-end">
                      <div
                        className={`w-full rounded-lg transition-all duration-300 ${
                          !item.isWorkDay && item.hadir === 0
                            ? 'bg-slate-300'
                            : item.pct >= 90
                            ? 'bg-emerald-600'
                            : item.pct >= 75
                            ? 'bg-indigo-600'
                            : item.pct > 0
                            ? 'bg-amber-600'
                            : 'bg-slate-200'
                        }`}
                        style={{
                          height: !item.isWorkDay && item.hadir === 0 ? '16%' : `${Math.max(8, item.pct)}%`
                        }}
                        title={
                          !item.isWorkDay && item.hadir === 0
                            ? `${item.label}: ${item.reason || 'Hari Libur'}`
                            : `${item.label}: ${item.pct}% (${item.hadir}/${item.total})`
                        }
                      />
                    </div>
                    <span className="text-[11px] text-slate-500 font-medium truncate max-w-[54px] text-center">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200/85 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Kehadiran Unit Kerja</h3>
                <p className="text-xs text-slate-500 mt-0.5">Persentase hadir hari ini</p>
              </div>

              <div className="flex flex-col divide-y divide-slate-100">
                <div className="pb-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <GraduationCap className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">Dewan Guru</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">{totalGuru} guru</p>
                      </div>
                    </div>
                    <span className="text-lg font-mono font-bold text-emerald-700 tabular-nums">
                      {teacherAttendanceRate}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${teacherAttendanceRate}%` }} />
                  </div>
                </div>

                <div className="pt-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                        <Building className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">Staf TU</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">{totalTU} staf</p>
                      </div>
                    </div>
                    <span className="text-lg font-mono font-bold text-indigo-700 tabular-nums">
                      {tuAttendanceRate}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${tuAttendanceRate}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Focused Action List */}
          <div className="grid grid-cols-1 gap-5">
            {/* Pending Leaves */}
            <div className="bg-white border border-slate-200/85 rounded-2xl p-5 shadow-xs flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                  Permohonan Izin Menunggu ({pendingLeaveRequests.length})
                </h4>
                <button
                  type="button"
                  onClick={() => switchMainTab('izin')}
                  className="text-xs text-indigo-700 hover:text-indigo-800 font-semibold cursor-pointer"
                >
                  Semua Izin →
                </button>
              </div>

              <div className="flex flex-col divide-y divide-slate-100">
                {pendingLeaveRequests.slice(0, 4).map((l, i) => (
                  <div key={l.id || i} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 truncate">
                        {l.user_name} ({l.jenis})
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono truncate tabular-nums">
                        {l.tanggal_mulai} s.d {l.tanggal_selesai}
                      </p>
                    </div>
                    {onApproveLeave && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setLeaveDecisionNote('');
                            setLeaveDecisionModal({ request: l, decision: 'Disetujui' });
                          }}
                          className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                          title="Setujui"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLeaveDecisionNote('');
                            setLeaveDecisionModal({ request: l, decision: 'Ditolak' });
                          }}
                          className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer"
                          title="Tolak"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {pendingLeaveRequests.length === 0 && (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    Tidak ada permohonan izin yang tertunda.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: KEHADIRAN & REKAP (UNIFIED) */}
      {mainTab === 'kehadiran' && (
        <div className="flex flex-col gap-4">
          {/* Clean 2-Way Switcher */}
          <div className="flex items-center justify-between flex-wrap gap-3 bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => switchMainTab('kehadiran', 'harian')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  kehadiranMode === 'harian' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                Presensi Harian
              </button>
              <button
                type="button"
                onClick={() => switchMainTab('kehadiran', 'rekap')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  kehadiranMode === 'rekap' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                Rekap &amp; Ekspor
              </button>
            </div>

            {kehadiranMode === 'rekap' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel (.csv)
                </button>
                <button
                  type="button"
                  disabled={isExportingPDF}
                  onClick={handleExportPDF}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {isExportingPDF ? 'Membuat...' : 'Cetak PDF'}
                </button>
              </div>
            )}
          </div>

          {kehadiranMode === 'harian' ? (
            <>
              <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col gap-3">
                {!selectedDateSchedule.isWorkDay && (
                  <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-xs text-sky-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>
                      Tanggal <strong>{selectedDate}</strong> adalah <strong>{selectedDateSchedule.reason || 'Hari Libur'}</strong>.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={selectedDate}
                      max={todayStr}
                      onChange={e => setSelectedDate(e.target.value || todayStr)}
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-800 outline-none"
                    />
                    {selectedDate !== todayStr && (
                      <button
                        type="button"
                        onClick={() => setSelectedDate(todayStr)}
                        className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold cursor-pointer"
                      >
                        Hari Ini
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari nama atau NIP..."
                      value={searchEmployee}
                      onChange={e => setSearchEmployee(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-slate-800 outline-none"
                    />
                  </div>

                  <select
                    value={selectedRole}
                    onChange={e => setSelectedRole(e.target.value as 'semua' | 'guru' | 'tu')}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none font-medium"
                  >
                    <option value="semua">Semua Pegawai</option>
                    <option value="guru">Dewan Guru</option>
                    <option value="tu">Staf TU</option>
                  </select>

                  <select
                    value={attendanceStatusFilter}
                    onChange={e => setAttendanceStatusFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none font-medium"
                  >
                    <option value="semua">Semua Status</option>
                    <option value="Hadir">Hadir</option>
                    <option value="Terlambat">Terlambat</option>
                    <option value="Pulang Cepat">Pulang Cepat</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Dinas">Dinas</option>
                    <option value="Alpa">Alpa</option>
                    <option value="Belum Masuk">Belum Masuk</option>
                  </select>
                </div>
              </div>

              <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Pegawai</th>
                        <th className="py-3 px-3 font-mono">Masuk</th>
                        <th className="py-3 px-3 font-mono">Pulang</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3">Jarak</th>
                        <th className="py-3 px-4 text-center">Foto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAttendanceList.map((item, idx) => {
                        const photoUrl = resolveValidAttachmentUrl(item.record?.foto_masuk);
                        return (
                          <tr key={item.staff.id || idx} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={getProfileAvatar(item.staff.foto)}
                                  alt={item.staff.nama}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0 bg-[#DFE5E7]"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate">{item.staff.nama}</p>
                                  <p className="text-[11px] text-slate-500 truncate">{item.staff.jabatan}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums">
                              {item.record?.jam_masuk ? item.record.jam_masuk.slice(0, 5) : '—'}
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums">
                              {item.record?.jam_pulang ? item.record.jam_pulang.slice(0, 5) : '—'}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`font-semibold ${
                                  item.status === 'Hadir'
                                    ? 'text-emerald-700'
                                    : item.status === 'Terlambat' || item.status === 'Pulang Cepat'
                                    ? 'text-amber-700'
                                    : item.status === 'Alpa' || item.status === 'Belum Masuk'
                                    ? 'text-rose-700'
                                    : item.status === 'Libur'
                                    ? 'text-sky-700'
                                    : 'text-blue-700'
                                }`}
                              >
                                {item.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-500 tabular-nums">
                              {item.record?.jarak_meter !== null && item.record?.jarak_meter !== undefined
                                ? `${item.record.jarak_meter}m`
                                : '—'}
                            </td>
                            <td className="py-3 px-4 text-center">
                              {photoUrl ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewImageFailed(false);
                                    setPreviewImage({
                                      url: photoUrl,
                                      title: `Foto Masuk: ${item.staff.nama}`,
                                      meta: `${item.record?.tanggal} · ${item.record?.jam_masuk || ''}`
                                    });
                                  }}
                                  className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer"
                                  title="Lihat Foto"
                                >
                                  <Camera className="w-4 h-4" />
                                </button>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredAttendanceList.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                            Tidak ada data pegawai yang sesuai filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col gap-3">
                {rekapFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 border ${
                      rekapFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {rekapFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      <span>{rekapFeedback.text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (rekapFeedback.downloadUrl) URL.revokeObjectURL(rekapFeedback.downloadUrl);
                        setRekapFeedback(null);
                      }}
                      className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['bulanan', 'tahunan'] as const).map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setRekapPeriodType(p)}
                        className={`px-3 py-1.5 rounded-md capitalize cursor-pointer ${
                          rekapPeriodType === p ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>

                  {rekapPeriodType === 'bulanan' && (
                    <select
                      value={selectedMonth}
                      onChange={e => setSelectedMonth(Number(e.target.value))}
                      className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 outline-none"
                    >
                      {[
                        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
                        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
                      ].map((m, idx) => (
                        <option key={m} value={idx + 1}>{m}</option>
                      ))}
                    </select>
                  )}

                  <select
                    value={selectedYear}
                    onChange={e => setSelectedYear(Number(e.target.value))}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-800 outline-none"
                  >
                    {availableYears.map(yr => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>

                  <select
                    value={selectedRole}
                    onChange={e => setSelectedRole(e.target.value as 'semua' | 'guru' | 'tu')}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 outline-none"
                  >
                    <option value="semua">Semua Pegawai</option>
                    <option value="guru">Dewan Guru</option>
                    <option value="tu">Staf TU</option>
                  </select>

                  <div className="relative flex-1 min-w-[160px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari nama atau NIP..."
                      value={searchEmployee}
                      onChange={e => setSearchEmployee(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-slate-800 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Pegawai</th>
                        <th className="py-3 px-3 text-center font-mono text-emerald-700">Hadir</th>
                        <th className="py-3 px-3 text-center font-mono text-amber-700">Telat</th>
                        <th className="py-3 px-3 text-center font-mono">Izin</th>
                        <th className="py-3 px-3 text-center font-mono">Sakit</th>
                        <th className="py-3 px-3 text-center font-mono">Dinas</th>
                        <th className="py-3 px-3 text-center font-mono text-rose-700">Alpa</th>
                        <th className="py-3 px-4 text-center font-mono">Kehadiran</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rekapData.rows.map((row, idx) => (
                        <tr key={row.staff.id || idx} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{row.staff.nama}</p>
                            <p className="text-[11px] text-slate-500">{row.staff.jabatan}</p>
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-emerald-700 tabular-nums">{row.hadir}</td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-amber-700 tabular-nums">{row.terlambat}</td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums">{row.izin}</td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums">{row.sakit}</td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums">{row.dinas}</td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-rose-700 tabular-nums">{row.alpa}</td>
                          <td className="py-3 px-4 text-center font-mono font-bold text-slate-900 tabular-nums">{row.persentase}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW 3: PERSETUJUAN IZIN, SAKIT & DINAS */}
      {mainTab === 'izin' && (
        <div className="flex flex-col gap-4">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit overflow-x-auto">
              {(['Menunggu', 'Disetujui', 'Ditolak', 'semua'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setLeaveStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize whitespace-nowrap cursor-pointer ${
                    leaveStatusFilter === st ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                  }`}
                >
                  {st === 'semua' ? 'Semua' : st}
                </button>
              ))}
            </div>

            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nama pegawai..."
                value={searchEmployee}
                onChange={e => setSearchEmployee(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-800 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredLeaveRequests.map((req, idx) => (
              <div key={req.id || idx} className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-bold text-slate-900">{req.jenis}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{req.tanggal_mulai} s.d {req.tanggal_selesai}</span>
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 mt-1">{req.user_name}</h4>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        req.status === 'Disetujui'
                          ? 'text-emerald-700'
                          : req.status === 'Ditolak'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="mt-3 text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {req.alasan}
                  </p>
                  {req.catatan_admin && (
                    <p className="mt-2 text-[11px] text-blue-900 bg-blue-50/70 p-2 rounded-lg border border-blue-100">
                      <strong>Catatan:</strong> {req.catatan_admin}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Diajukan {req.created_at.slice(0, 10)}</span>
                  {req.status === 'Menunggu' && onApproveLeave && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setLeaveDecisionNote('');
                          setLeaveDecisionModal({ request: req, decision: 'Disetujui' });
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLeaveDecisionNote('');
                          setLeaveDecisionModal({ request: req, decision: 'Ditolak' });
                        }}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Tolak
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {filteredLeaveRequests.length === 0 && (
              <div className="md:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-8 text-center text-xs text-slate-400">
                Tidak ada pengajuan izin untuk filter ini.
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 4: KEGIATAN & KINERJA SKP */}
      {mainTab === 'kegiatan' && (
        <div className="flex flex-col gap-5">
          {/* Sub-switch between Jurnal, Rekap Kegiatan, and Penilaian SKP */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col gap-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit max-w-full overflow-x-auto">
                <button
                  type="button"
                  onClick={() => switchMainTab('kegiatan', 'jurnal')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    kegiatanMode === 'jurnal'
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  Laporan Kegiatan ({activityReports.length})
                </button>
                <button
                  type="button"
                  onClick={() => switchMainTab('kegiatan', 'rekap_kegiatan')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    kegiatanMode === 'rekap_kegiatan'
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  Rekap Kegiatan
                </button>
                <button
                  type="button"
                  onClick={() => switchMainTab('kegiatan', 'skp')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    kegiatanMode === 'skp'
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  Penilaian SKP
                </button>
              </div>

              {kegiatanMode === 'rekap_kegiatan' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleExportActivityExcel}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    Excel (.csv)
                  </button>
                  <button
                    type="button"
                    disabled={isExportingPDF}
                    onClick={handleExportActivityPDF}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    {isExportingPDF ? 'Membuat...' : 'Cetak PDF'}
                  </button>
                </div>
              )}
            </div>

            {kegiatanMode === 'jurnal' && (
              <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs w-fit overflow-x-auto max-w-full">
                  {(['semua', 'guru', 'tu', 'upacara'] as const).map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setKegiatanCategoryFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg capitalize cursor-pointer whitespace-nowrap ${
                        kegiatanCategoryFilter === cat
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600'
                      }`}
                    >
                      {cat === 'tu' ? 'TU' : cat === 'upacara' ? 'Upacara' : cat}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Cari nama pegawai atau judul..."
                    value={searchEmployee}
                    onChange={e => setSearchEmployee(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {kegiatanMode === 'skp' && onSubmitPerformance ? (
            <PerformanceReportView
              currentUser={currentUser}
              profiles={profiles}
              indicators={indicators}
              performanceReports={performanceReports}
              attendance={attendance}
              activityReports={activityReports}
              leaveRequests={leaveRequests}
              workSettings={workSettings}
              onSubmitPerformance={onSubmitPerformance}
              onUpdatePerformance={onUpdatePerformance}
              onDeletePerformance={onDeletePerformance}
            />
          ) : kegiatanMode === 'rekap_kegiatan' ? (
            <div className="flex flex-col gap-4">
              {rekapFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 border ${
                    rekapFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {rekapFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{rekapFeedback.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (rekapFeedback.downloadUrl) URL.revokeObjectURL(rekapFeedback.downloadUrl);
                      setRekapFeedback(null);
                    }}
                    className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-wrap items-center gap-2.5 text-xs">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  {(['bulanan', 'tahunan'] as const).map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setRekapPeriodType(p)}
                      className={`px-3 py-1.5 rounded-lg capitalize cursor-pointer whitespace-nowrap ${
                        rekapPeriodType === p ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                {rekapPeriodType === 'bulanan' && (
                  <select
                    value={selectedMonth}
                    onChange={e => setSelectedMonth(Number(e.target.value))}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 outline-none"
                  >
                    {[
                      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
                      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
                    ].map((m, idx) => (
                      <option key={m} value={idx + 1}>{m}</option>
                    ))}
                  </select>
                )}

                <select
                  value={selectedYear}
                  onChange={e => setSelectedYear(Number(e.target.value))}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-800 outline-none"
                >
                  {availableYears.map(yr => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>

                <select
                  value={selectedRole}
                  onChange={e => setSelectedRole(e.target.value as 'semua' | 'guru' | 'tu')}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 outline-none"
                >
                  <option value="semua">Semua Pegawai ({totalStaff})</option>
                  <option value="guru">Dewan Guru ({totalGuru})</option>
                  <option value="tu">Staf TU ({totalTU})</option>
                </select>

                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Cari nama atau NIP..."
                    value={searchEmployee}
                    onChange={e => setSearchEmployee(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-slate-800 outline-none"
                  />
                </div>
              </div>

              {/* Compact Summary Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-slate-500">Pegawai Melapor</p>
                  <p className="text-xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                    {activityRekapData.summary.staffAktifLapor}{' '}
                    <span className="text-xs font-normal text-slate-500">/ {activityRekapData.rows.length}</span>
                  </p>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-slate-500">Total Jurnal</p>
                  <p className="text-xl font-bold font-mono text-indigo-700 mt-1 tabular-nums">
                    {activityRekapData.summary.totalJurnal}
                  </p>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-slate-500">Diverifikasi</p>
                  <p className="text-xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
                    {activityRekapData.summary.diverifikasi}{' '}
                    <span className="text-[11px] font-normal text-amber-700">
                      ({activityRekapData.summary.menunggu} menunggu)
                    </span>
                  </p>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-slate-500">Total Durasi</p>
                  <p className="text-xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                    {activityRekapData.summary.totalHours.toFixed(1)}{' '}
                    <span className="text-xs font-normal text-slate-500">jam</span>
                  </p>
                </div>
              </div>

              <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Pegawai</th>
                        <th className="py-3 px-3 text-center font-mono text-indigo-700">Jurnal</th>
                        <th className="py-3 px-3 text-center font-mono text-emerald-700">Terverifikasi</th>
                        <th className="py-3 px-3 text-center font-mono text-amber-700">Menunggu</th>
                        <th className="py-3 px-3 text-center font-mono">Durasi (Jam)</th>
                        <th className="py-3 px-3 text-center font-mono">Terakhir Lapor</th>
                        <th className="py-3 px-4 text-center">Rincian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activityRekapData.rows.map((row, idx) => (
                        <tr key={row.staff.id || idx} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{row.staff.nama}</p>
                            <p className="text-[11px] text-slate-500">{row.staff.jabatan}</p>
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-indigo-700 tabular-nums">
                            {row.totalJurnal}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-emerald-700 tabular-nums">
                            {row.diverifikasi}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-amber-700 tabular-nums">
                            {row.menunggu}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-slate-800 tabular-nums">
                            {row.totalHours.toFixed(1)}
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-slate-500 tabular-nums">
                            {row.terakhirLapor}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {row.totalJurnal > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedStaffActivityDetail({
                                    staff: row.staff,
                                    reports: row.reports,
                                    totalHours: row.totalHours
                                  })
                                }
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-[11px] cursor-pointer"
                              >
                                Detail ({row.totalJurnal})
                              </button>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {activityRekapData.rows.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                            Tidak ada data pegawai yang sesuai filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span>Menampilkan {filteredActivities.length} laporan kegiatan</span>
                <span>{totalPendingReports} menunggu verifikasi</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredActivities.map((act, idx) => {
                  const attachmentUrl = resolveValidAttachmentUrl(act.attachment);
                  const isVerified = act.status === 'Diverifikasi';

                  return (
                    <div
                      key={act.id || idx}
                      className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-3.5"
                    >
                      <div className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <span className="text-slate-500 font-medium">
                            {act.jenis_kegiatan} · <span className="font-mono">{act.tanggal}</span>
                            {act.waktu_mulai && act.waktu_selesai
                              ? ` · ${act.waktu_mulai.slice(0, 5)}–${act.waktu_selesai.slice(0, 5)}`
                              : ''}
                          </span>
                          <span
                            className={`font-semibold flex items-center gap-1 shrink-0 ${
                              isVerified ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {isVerified ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                            {act.status}
                          </span>
                        </div>

                        <div>
                          <h4 className="font-bold text-sm text-slate-900">{act.judul}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {act.user_name}
                            {act.tempat ? ` · ${act.tempat}` : ''}
                          </p>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed">{act.deskripsi}</p>

                        {attachmentUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewImageFailed(false);
                              setPreviewImage({
                                url: attachmentUrl,
                                title: act.judul,
                                meta: `${act.user_name} · ${act.tanggal}`
                              });
                            }}
                            className="w-fit inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Lihat Foto Dokumentasi
                          </button>
                        )}

                        {act.kendala && (
                          <div className="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-200/70">
                            <span className="font-semibold text-slate-800">Catatan:</span> {act.kendala}
                          </div>
                        )}
                      </div>

                      {onVerifyActivity && (
                        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setActivityVerifyNote(
                                isVerified
                                  ? 'Catatan tambahan Kepala Sekolah:'
                                  : 'Telah diperiksa dan diverifikasi oleh Kepala Sekolah.'
                              );
                              setActivityVerifyModal(act);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                              isVerified
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            {isVerified ? 'Beri / Edit Catatan' : 'Verifikasi Laporan'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {filteredActivities.length === 0 && (
                  <div className="md:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-8 text-center text-xs text-slate-400">
                    Tidak ada laporan kegiatan yang sesuai filter.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 5: ABSEN MANDIRI (OPTIONAL) */}
      {mainTab === 'absen_pribadi' && kepsekMustAttend && onSubmitAttendance && (
        <div className="flex flex-col gap-6">
          <AttendanceView
            currentUser={currentUser}
            todayAttendance={todayAttendance}
            workSettings={workSettings}
            onSubmitAttendance={onSubmitAttendance}
          />
          <AttendanceHistoryView currentUser={currentUser} attendance={attendance} />
        </div>
      )}

      {/* MODAL: DETAIL PEGAWAI */}
      {selectedEmployeeDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white rounded-2xl p-5 shadow-xl border border-slate-200 flex flex-col gap-4 my-auto max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <img
                  src={getProfileAvatar(selectedEmployeeDetail.foto)}
                  alt={selectedEmployeeDetail.nama}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-[#DFE5E7]"
                />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">{selectedEmployeeDetail.nama}</h3>
                  <p className="text-xs text-slate-500">{selectedEmployeeDetail.jabatan}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmployeeDetail(null)}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-semibold">
                  <tr>
                    <th className="p-2.5">Tanggal</th>
                    <th className="p-2.5 font-mono">Masuk</th>
                    <th className="p-2.5 font-mono">Pulang</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendance
                    .filter(a => matchesStaffIdentity(selectedEmployeeDetail, a.user_id, a.user_nip))
                    .slice(0, 10)
                    .map((rec, i) => (
                      <tr key={rec.id || i}>
                        <td className="p-2.5 font-mono tabular-nums">{rec.tanggal}</td>
                        <td className="p-2.5 font-mono tabular-nums">{rec.jam_masuk ? rec.jam_masuk.slice(0, 5) : '—'}</td>
                        <td className="p-2.5 font-mono tabular-nums">{rec.jam_pulang ? rec.jam_pulang.slice(0, 5) : '—'}</td>
                        <td className="p-2.5 font-semibold text-slate-800">{rec.status}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={() => setSelectedEmployeeDetail(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-medium cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* MODAL: RINCIAN REKAP KEGIATAN PEGAWAI */}
      {selectedStaffActivityDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-2xl p-5 shadow-xl border border-slate-200 flex flex-col gap-4 my-auto max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">{selectedStaffActivityDetail.staff.nama}</h3>
                <p className="text-xs text-slate-500">
                  {selectedStaffActivityDetail.staff.jabatan} · {selectedStaffActivityDetail.reports.length} jurnal (
                  {selectedStaffActivityDetail.totalHours.toFixed(1)} jam)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStaffActivityDetail(null)}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col divide-y divide-slate-100 text-xs">
              {selectedStaffActivityDetail.reports.map((rep, idx) => (
                <div key={rep.id || idx} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{rep.judul}</span>
                    <span
                      className={`text-[11px] font-semibold ${
                        rep.status === 'Diverifikasi' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {rep.tanggal} · {rep.waktu_mulai?.slice(0, 5)}–{rep.waktu_selesai?.slice(0, 5)} WIB ·{' '}
                    <span className="font-sans text-slate-600">{rep.jenis_kegiatan}</span>
                  </div>
                  {rep.deskripsi && <p className="text-slate-700 mt-1">{rep.deskripsi}</p>}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSelectedStaffActivityDetail(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-medium cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* MODAL: KEPUTUSAN IZIN */}
      {leaveDecisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <form
            onSubmit={handleConfirmLeaveDecision}
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-xl border border-slate-200 flex flex-col gap-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-sm text-slate-900">
                  {leaveDecisionModal.decision === 'Disetujui' ? 'Setujui Izin / Dinas' : 'Tolak Izin / Dinas'}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {leaveDecisionModal.request.user_name} · {leaveDecisionModal.request.jenis}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLeaveDecisionModal(null)}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs">
              <label className="font-semibold text-slate-700 block mb-1.5">Catatan (opsional):</label>
              <textarea
                rows={3}
                placeholder="Catatan disposisi Kepala Sekolah..."
                value={leaveDecisionNote}
                onChange={e => setLeaveDecisionNote(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLeaveDecisionModal(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className={`px-4 py-2 text-white rounded-xl text-xs font-semibold cursor-pointer ${
                  leaveDecisionModal.decision === 'Disetujui' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                Konfirmasi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: VERIFIKASI KEGIATAN */}
      {activityVerifyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <form
            onSubmit={handleConfirmActivityVerify}
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-xl border border-slate-200 flex flex-col gap-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-sm text-slate-900">Verifikasi Laporan Kegiatan</h4>
                <p className="text-xs text-slate-500 mt-0.5">{activityVerifyModal.judul}</p>
              </div>
              <button
                type="button"
                onClick={() => setActivityVerifyModal(null)}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs">
              <label className="font-semibold text-slate-700 block mb-1.5">Catatan Kepala Sekolah:</label>
              <textarea
                rows={3}
                value={activityVerifyNote}
                onChange={e => setActivityVerifyNote(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActivityVerifyModal(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PRATINJAU FOTO */}
      {previewImage && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-white rounded-2xl p-5 shadow-xl border border-slate-200 flex flex-col gap-3 my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h4 className="font-bold text-sm text-slate-900">{previewImage.title}</h4>
                {previewImage.meta && <p className="text-xs text-slate-500">{previewImage.meta}</p>}
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center min-h-[200px]">
              {!previewImageFailed ? (
                <img
                  src={previewImage.url}
                  alt={previewImage.title}
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewImageFailed(true)}
                  className="w-full max-h-80 object-contain"
                />
              ) : (
                <div className="p-6 text-center text-slate-500 text-xs">Foto tidak dapat dimuat.</div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
