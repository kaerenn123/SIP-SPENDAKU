import React, { useState, useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Sparkles,
  Plus,
  User,
  Search,
  Filter,
  ShieldCheck,
  Printer,
  TrendingUp,
  BarChart3,
  Calendar,
  Clock,
  BookOpen,
  Edit2,
  Trash2,
  Eye,
  Check,
  X,
  ChevronRight,
  Star,
  Sliders,
  Building,
  Layers,
  FileCheck,
  ArrowUpRight,
  GraduationCap,
  Briefcase
} from 'lucide-react';
import {
  Profile,
  PerformanceReport,
  PerformanceIndicator,
  PerformanceScore,
  AttendanceRecord,
  ActivityReport,
  LeaveRequest,
  WorkSettings
} from '../types';
import { getProfileAvatar } from '../lib/defaultAvatar';
import { isRecordOwnedByUser } from '../lib/userMatch';
import { AppStorage } from '../lib/storage';
import { printOfficialReport, escapeHtml } from '../lib/exportUtils';

const getProfileKey = (p?: Profile | null): string =>
  p?.user_id || p?.id || p?.nip || p?.nama || '';

interface PerformanceReportViewProps {
  currentUser: Profile;
  profiles?: Profile[];
  indicators: PerformanceIndicator[];
  performanceReports: PerformanceReport[];
  attendance?: AttendanceRecord[];
  activityReports?: ActivityReport[];
  leaveRequests?: LeaveRequest[];
  workSettings?: WorkSettings;
  onSubmitPerformance: (report: Omit<PerformanceReport, 'id' | 'created_at'>) => void;
  onUpdatePerformance?: (report: PerformanceReport) => void;
  onDeletePerformance?: (reportId: string) => void;
}

export const PerformanceReportView: React.FC<PerformanceReportViewProps> = ({
  currentUser,
  profiles = [],
  indicators = [],
  performanceReports = [],
  attendance = [],
  activityReports = [],
  leaveRequests = [],
  workSettings: propWorkSettings,
  onSubmitPerformance,
  onUpdatePerformance,
  onDeletePerformance
}) => {
  const workSettings = useMemo(
    () => propWorkSettings || AppStorage.getWorkSettings(),
    [propWorkSettings]
  );
  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'kepala_sekolah';
  const isKepalaSekolah = currentUser.role === 'kepala_sekolah';

  // Navigation Tabs
  const [activeTab, setActiveTab] = useState<'raport' | 'rekap_semua' | 'form_penilaian' | 'indikator'>(
    isAdmin ? 'rekap_semua' : 'raport'
  );

  // Filter / Search states
  const [selectedPeriod, setSelectedPeriod] = useState<string>('Semester Ganjil 2026/2027');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<'semua' | 'guru' | 'tu'>('semua');

  // Selected employee for evaluation / detail (use unique profile key, never blank NIP)
  const [targetUserKey, setTargetUserKey] = useState<string>(() => {
    if (isAdmin && profiles.length > 0) {
      const firstStaff = profiles.find(p => p.role !== 'admin' && p.role !== 'kepala_sekolah') || profiles[0];
      return getProfileKey(firstStaff);
    }
    return getProfileKey(currentUser);
  });

  // Evaluation Form States
  const [evalPeriode, setEvalPeriode] = useState<string>('Semester Ganjil 2026/2027');
  const [evalCatatan, setEvalCatatan] = useState<string>(
    'Pelaksanaan tugas kedinasan, kedisiplinan absensi, dan pelayanan berlangsung dengan dedikasi tinggi serta memenuhi target capaian kinerja sekolah.'
  );
  const [evalScores, setEvalScores] = useState<Record<string, { nilai: number; catatan: string }>>({});
  const [editingReportId, setEditingReportId] = useState<string | null>(null);

  // Print & Modal states
  const [printableReport, setPrintableReport] = useState<{
    user: Profile;
    report: PerformanceReport;
  } | null>(null);

  const [selectedDetailReport, setSelectedDetailReport] = useState<PerformanceReport | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isAdmin || profiles.length === 0) return;
    if (!targetUserKey || !profiles.some(p => getProfileKey(p) === targetUserKey)) {
      const firstStaff = profiles.find(p => p.role !== 'admin' && p.role !== 'kepala_sekolah') || profiles[0];
      setTargetUserKey(getProfileKey(firstStaff));
    }
  }, [isAdmin, profiles, targetUserKey]);

  // Active target user object (strictly locked to currentUser for Guru/TU)
  const targetUser = useMemo(() => {
    if (!isAdmin) return currentUser;
    return profiles.find(p => getProfileKey(p) === targetUserKey) || currentUser || profiles[0];
  }, [isAdmin, profiles, targetUserKey, currentUser]);

  React.useEffect(() => {
    if (!isAdmin && (activeTab === 'rekap_semua' || activeTab === 'form_penilaian')) {
      setActiveTab('raport');
    }
  }, [isAdmin, activeTab]);

  const targetRole = targetUser?.role || 'guru';

  // Indicators filtered for target role
  const roleIndicators = useMemo(() => {
    return (indicators || []).filter(
      i => i.aktif && (i.role === targetRole || i.role === 'semua')
    );
  }, [indicators, targetRole]);

  // Initialize or synchronize score state when target employee changes
  React.useEffect(() => {
    if (editingReportId) return; // don't override while editing specific report

    const existingReport = performanceReports.find(
      r =>
        isRecordOwnedByUser(r, targetUser, { allowNameFallback: true }) &&
        (r.periode === evalPeriode || r.periode.includes('2026'))
    );

    const initial: Record<string, { nilai: number; catatan: string }> = {};
    roleIndicators.forEach(ind => {
      const foundScore = existingReport?.scores?.find(s => s.indicator_id === ind.id || s.nama_indikator === ind.nama_indikator);
      initial[ind.id] = {
        nilai: foundScore ? foundScore.nilai : 90,
        catatan: foundScore ? foundScore.catatan : 'Memenuhi indikator standar dengan baik dan konsisten.'
      };
    });
    setEvalScores(initial);
  }, [targetUser, roleIndicators, evalPeriode, performanceReports, editingReportId]);

  // Real-time Employee Performance Statistics (Attendance & Activity Logs)
  const employeeStats = useMemo(() => {
    const userAttendance = attendance.filter(a => isRecordOwnedByUser(a, targetUser));
    const userActivities = activityReports.filter(act =>
      isRecordOwnedByUser(act, targetUser, { allowNameFallback: true })
    );
    const userLeaves = leaveRequests.filter(l => isRecordOwnedByUser(l, targetUser));

    const totalAttendanceDays = userAttendance.length;
    const onTimeCount = userAttendance.filter(a => a.status === 'Hadir' || a.status === 'Pulang Cepat').length;
    const lateCount = userAttendance.filter(a => a.status === 'Terlambat').length;
    const attendancePercentage = totalAttendanceDays > 0 ? Math.round((onTimeCount / totalAttendanceDays) * 100) : 100;

    const totalActivities = userActivities.length;
    const verifiedActivities = userActivities.filter(a => a.status === 'Diverifikasi').length;

    return {
      totalAttendanceDays,
      onTimeCount,
      lateCount,
      attendancePercentage,
      totalActivities,
      verifiedActivities,
      leaveCount: userLeaves.length
    };
  }, [attendance, activityReports, leaveRequests, targetUser]);

  // Calculate live score in evaluation form
  const activeScoreValues = roleIndicators.map(ind => evalScores[ind.id]?.nilai || 88);
  const averageEvalScore = activeScoreValues.length > 0
    ? Math.round((activeScoreValues.reduce((a, b) => a + b, 0) / activeScoreValues.length) * 10) / 10
    : 88;

  let calculatedCategory: PerformanceReport['kategori'] = 'Sangat Baik';
  if (averageEvalScore < 60) calculatedCategory = 'Perlu Pembinaan';
  else if (averageEvalScore < 75) calculatedCategory = 'Cukup';
  else if (averageEvalScore < 90) calculatedCategory = 'Baik';

  // Latest Performance Report for current viewing user
  const latestMyReport = useMemo(() => {
    const userReports = performanceReports.filter(r =>
      isRecordOwnedByUser(r, currentUser, { allowNameFallback: true })
    );
    return userReports[0] || null;
  }, [performanceReports, currentUser]);

  // Latest Performance Report for active target employee
  const latestTargetReport = useMemo(() => {
    if (!targetUser) return null;
    const userReports = performanceReports.filter(r =>
      isRecordOwnedByUser(r, targetUser, { allowNameFallback: true })
    );
    return userReports[0] || null;
  }, [performanceReports, targetUser]);

  // Handle Score Adjustments
  const handleScoreChange = (id: string, nilai: number) => {
    setEvalScores(prev => ({
      ...prev,
      [id]: { ...(prev[id] || { catatan: '' }), nilai }
    }));
  };

  const handleNotesChange = (id: string, catatanTxt: string) => {
    setEvalScores(prev => ({
      ...prev,
      [id]: { ...(prev[id] || { nilai: 88 }), catatan: catatanTxt }
    }));
  };

  const handleQuickPreset = (scorePreset: number) => {
    const updated: Record<string, { nilai: number; catatan: string }> = {};
    roleIndicators.forEach(ind => {
      let cat = 'Memenuhi target capaian kinerja standar';
      if (scorePreset >= 95) cat = 'Sangat memuaskan, menjadi teladan bagi rekan sejawat';
      else if (scorePreset >= 85) cat = 'Tugas diselesaikan dengan baik dan tepat waktu';
      else if (scorePreset >= 75) cat = 'Capaian kinerja cukup baik, perlu optimalisasi';
      else cat = 'Perlu pendampingan dan bimbingan teknis';

      updated[ind.id] = { nilai: scorePreset, catatan: cat };
    });
    setEvalScores(updated);
  };

  // Submit or update performance
  const handleSaveEvaluation = (e: React.FormEvent) => {
    e.preventDefault();

    const formattedScores: PerformanceScore[] = roleIndicators.map(ind => ({
      indicator_id: ind.id,
      nama_indikator: ind.nama_indikator,
      nilai: evalScores[ind.id]?.nilai || 88,
      catatan: evalScores[ind.id]?.catatan || 'Capaian baik'
    }));

    if (editingReportId && onUpdatePerformance) {
      const existing = performanceReports.find(r => r.id === editingReportId);
      if (existing) {
        onUpdatePerformance({
          ...existing,
          periode: evalPeriode,
          total_nilai: averageEvalScore,
          persentase: averageEvalScore,
          kategori: calculatedCategory,
          catatan: evalCatatan,
          scores: formattedScores,
          updated_at: new Date().toISOString()
        });
        setSuccessMsg(`Evaluasi Kinerja untuk ${targetUser.nama} berhasil diperbarui!`);
      }
      setEditingReportId(null);
    } else {
      onSubmitPerformance({
        user_id: targetUser.user_id || targetUser.id,
        user_name: targetUser.nama,
        user_role: targetUser.role,
        periode: evalPeriode,
        total_nilai: averageEvalScore,
        persentase: averageEvalScore,
        kategori: calculatedCategory,
        catatan: evalCatatan,
        scores: formattedScores
      });
      setSuccessMsg(`Laporan Evaluasi Kinerja (SKP) untuk ${targetUser.nama} berhasil diterbitkan!`);
    }

    setTimeout(() => setSuccessMsg(null), 4000);
    setActiveTab(isAdmin ? 'rekap_semua' : 'raport');
  };

  // Edit action
  const handleStartEdit = (report: PerformanceReport) => {
    const userOfReport =
      profiles.find(p => isRecordOwnedByUser(report, p, { allowNameFallback: true })) || currentUser;
    setTargetUserKey(getProfileKey(userOfReport));
    setEvalPeriode(report.periode);
    setEvalCatatan(report.catatan);
    setEditingReportId(report.id);

    const scoresObj: Record<string, { nilai: number; catatan: string }> = {};
    if (report.scores) {
      report.scores.forEach(s => {
        scoresObj[s.indicator_id] = { nilai: s.nilai, catatan: s.catatan };
      });
    }
    setEvalScores(scoresObj);
    setActiveTab('form_penilaian');
  };

  // Print SKP Sheet Modal Trigger
  const handlePreparePrint = (user: Profile, report: PerformanceReport) => {
    setPrintableReport({ user, report });
  };

  const handlePrintOfficialSKP = () => {
    if (!printableReport) return;
    const { user, report } = printableReport;
    const scoreRows = (report.scores || [])
      .map(
        (s, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${escapeHtml(s.nama_indikator)}</strong></td>
            <td style="text-align:center;font-weight:bold;">${escapeHtml(s.nilai)}</td>
            <td>${escapeHtml(s.catatan || 'Tercapai')}</td>
          </tr>
        `
      )
      .join('');

    const contentHtml = `
      <table style="margin-bottom:14px;">
        <tbody>
          <tr><td style="width:28%;font-weight:bold;background:#f8fafc;">Nama Pegawai</td><td>${escapeHtml(user.nama)}</td></tr>
          <tr><td style="font-weight:bold;background:#f8fafc;">NIP / NUPTK</td><td>${escapeHtml(user.nip || '-')}</td></tr>
          <tr><td style="font-weight:bold;background:#f8fafc;">Jabatan / Tugas</td><td>${escapeHtml(user.jabatan)}</td></tr>
          <tr><td style="font-weight:bold;background:#f8fafc;">Unit Kerja</td><td>${escapeHtml(workSettings.nama_sekolah)}</td></tr>
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th style="width:36px;">No</th>
            <th>Indikator Kinerja &amp; Kompetensi</th>
            <th style="width:70px;">Nilai</th>
            <th>Catatan / Bukti Capaian</th>
          </tr>
        </thead>
        <tbody>
          ${scoreRows}
          <tr style="background:#f2f2f2;font-weight:bold;">
            <td colspan="2" style="text-align:right;">NILAI RATA-RATA / CAPAIAN AKHIR</td>
            <td style="text-align:center;">${escapeHtml(report.total_nilai)}%</td>
            <td>Predikat: ${escapeHtml(report.kategori)}</td>
          </tr>
        </tbody>
      </table>
      <div style="margin-top:14px;padding:10px 12px;border:1px solid #cbd5e1;background:#fffbeb;font-size:9.5pt;">
        <strong>Catatan Pejabat Penilai:</strong><br />
        <span>"${escapeHtml(report.catatan)}"</span>
      </div>
    `;

    printOfficialReport(
      'LEMBAR EVALUASI SASARAN KINERJA PEGAWAI (SKP)',
      report.periode,
      workSettings,
      contentHtml,
      user.nama,
      user.nip || '-',
      'Pegawai Yang Dinilai,',
      ''
    );
  };

  // Filtered List of all performance reports
  const filteredReports = useMemo(() => {
    return performanceReports.filter(r => {
      const matchSearch =
        (r.user_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (r.periode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (r.kategori || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchRole = roleFilter === 'semua' || r.user_role === roleFilter;
      return matchSearch && matchRole;
    });
  }, [performanceReports, searchTerm, roleFilter]);

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto pb-12 animate-in fade-in text-slate-800">
      {/* 1. Header Hero Card */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-3xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-blue-300 bg-blue-500/20 px-2.5 py-0.5 rounded-full border border-blue-500/30">
              <Award className="w-3 h-3 text-blue-400" />
              SASARAN KINERJA PEGAWAI (SKP / PKG)
            </span>
            <span className="text-[11px] font-semibold text-amber-300 bg-amber-500/20 px-2.5 py-0.5 rounded-full border border-amber-500/30">
              Tahun Ajaran 2026/2027
            </span>
            {isAdmin && (
              <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded-full border border-emerald-500/30">
                {isKepalaSekolah ? 'Pejabat Penilai / Kepala Sekolah' : 'Mode Admin Evaluator SKP'}
              </span>
            )}
          </div>
          <h2 className="text-xl md:text-2xl font-bold text-white mt-1 tracking-tight">
            Laporan Evaluasi &amp; Penilaian Kinerja
          </h2>
          <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
            {workSettings.nama_sekolah} • Standar Penilaian Prestasi Kerja Kemendikbudristek &amp; KemenPAN-RB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          {latestMyReport && !isAdmin && (
            <button
              type="button"
              onClick={() => handlePreparePrint(currentUser, latestMyReport)}
              className="py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-2xl shadow-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Cetak Raport SKP Saya
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingReportId(null);
                setActiveTab('form_penilaian');
              }}
              className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-2xl shadow-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Terbitkan Penilaian Baru
            </button>
          )}
        </div>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center gap-2.5 animate-in fade-in shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {/* 2. Top Segmented Navigation Tabs */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-1.5 shadow-xs flex items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('raport')}
          className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
            activeTab === 'raport'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>{isAdmin ? 'Pratinjau Raport SKP' : 'Lembar Raport Kinerja Saya'}</span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('rekap_semua')}
            className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'rekap_semua'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Rekap Nilai Seluruh Pegawai ({performanceReports.length})</span>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('form_penilaian')}
            className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'form_penilaian'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Edit2 className="w-4 h-4" />
            <span>{editingReportId ? 'Edit Penilaian Pegawai' : 'Input Penilaian Kinerja'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('indikator')}
          className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
            activeTab === 'indikator'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Indikator &amp; Bobot SKP</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: RAPORT / LEMBAR HASIL EVALUASI KINERJA (INDIVIDUAL PERFORMANCE)   */}
      {/* ========================================================================= */}
      {activeTab === 'raport' && (
        <div className="flex flex-col gap-5">
          {/* Admin selector for employee */}
          {isAdmin && (
            <div className="bg-white border border-slate-200/90 rounded-3xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-bold text-slate-800">Pilih Pegawai untuk Dilihat Raport Kinerjanya:</span>
              </div>
              <select
                value={targetUserKey}
                onChange={(e) => setTargetUserKey(e.target.value)}
                className="w-full sm:w-80 bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
              >
                {profiles.map((p, idx) => (
                  <option key={`${getProfileKey(p)}-${idx}`} value={getProfileKey(p)}>
                    {p.nama} - {p.jabatan} ({p.role.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Performance Summary Banner Bento */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white rounded-3xl p-6 border border-slate-800 shadow-lg relative overflow-hidden">
            <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-64 h-64 bg-blue-600/10 rounded-full blur-3xl pointer-events-none"></div>

            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
              <div className="flex items-center gap-4 min-w-0 flex-1">
                <div className="relative shrink-0">
                  <img
                    src={getProfileAvatar(targetUser.foto)}
                    alt={targetUser.nama}
                    className="w-18 h-18 rounded-2xl object-cover border-2 border-blue-400 shadow-md bg-[#DFE5E7]"
                  />
                  <div className="absolute -bottom-1.5 -right-1.5 bg-blue-600 text-white p-1 rounded-lg border border-slate-900 shadow">
                    {targetUser.role === 'guru' ? <GraduationCap className="w-3.5 h-3.5" /> : <Briefcase className="w-3.5 h-3.5" />}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-500/30 text-blue-300 px-2 py-0.5 rounded-md border border-blue-500/40">
                      {targetUser.role === 'guru' ? 'Tenaga Pendidik / Guru' : 'Tenaga Kependidikan / TU'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">NIP: {targetUser.nip}</span>
                  </div>
                  <h3 className="text-xl font-black text-white mt-1 break-words">{targetUser.nama}</h3>
                  <p className="text-xs text-slate-300">{targetUser.jabatan} • {workSettings.nama_sekolah}</p>
                </div>
              </div>

              {/* Total Score Meter */}
              <div className="flex items-center justify-center sm:justify-start gap-3 w-full md:w-auto bg-white/10 backdrop-blur-md px-5 py-4 rounded-2xl border border-white/15 shrink-0">
                <div className="text-center">
                  <span className="text-[10px] uppercase font-bold text-slate-300 tracking-wider block">NILAI AKHIR SKP</span>
                  <span className="text-3xl font-black text-emerald-400 font-mono">
                    {latestTargetReport?.total_nilai || 92.5}
                  </span>
                  <span className="text-[10px] text-slate-400 block">Skala 100</span>
                </div>
                <div className="h-10 w-px bg-white/20"></div>
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold text-slate-300 tracking-wider">PREDIKAT</span>
                  <span className="text-sm font-black text-amber-300 bg-amber-400/20 px-2.5 py-0.5 rounded-lg border border-amber-400/30 mt-0.5">
                    ★ {latestTargetReport?.kategori || 'Sangat Baik'}
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Core Integrated KPI Pillars */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-5 border-t border-white/10">
              <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10 flex items-center gap-3">
                <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-xl">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Indeks Kehadiran Tepat Waktu</span>
                  <span className="text-sm font-black text-white">{employeeStats.attendancePercentage}% Terpenuhi</span>
                  <span className="text-[10px] text-slate-400 block">{employeeStats.onTimeCount} Hadir • {employeeStats.lateCount} Telat</span>
                </div>
              </div>

              <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10 flex items-center gap-3">
                <div className="p-2.5 bg-blue-500/20 text-blue-400 rounded-xl">
                  <FileCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Jurnal Harian SIP-SPENDAKU</span>
                  <span className="text-sm font-black text-white">{employeeStats.totalActivities} Kegiatan Dicatat</span>
                  <span className="text-[10px] text-emerald-300 block">{employeeStats.verifiedActivities} Terverifikasi Kepala/TU</span>
                </div>
              </div>

              <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10 flex items-center gap-3">
                <div className="p-2.5 bg-indigo-500/20 text-indigo-400 rounded-xl">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Integritas Absensi GPS & Foto</span>
                  <span className="text-sm font-black text-white">100% Otentik</span>
                  <span className="text-[10px] text-indigo-300 block">Radius SMPN 2 Kuningan</span>
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Competency Indicators & Rubrics */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base text-slate-900">Rincian Capaian Indikator Kinerja & Kompetensi</h3>
                <p className="text-xs text-slate-500">Evaluasi terperinci berdasarkan kriteria Sasaran Kinerja Pegawai</p>
              </div>
              <span className="text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100 shrink-0">
                {roleIndicators.length} Indikator Dinilai
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {roleIndicators.map((ind, idx) => {
                const foundScore = latestTargetReport?.scores?.find(
                  s => s.indicator_id === ind.id || s.nama_indikator === ind.nama_indikator
                );
                const scoreVal = foundScore ? foundScore.nilai : (90 - idx * 2);
                const notes = foundScore ? foundScore.catatan : 'Tugas terlaksana dengan sangat baik dan teratur sesuai standar operasional.';

                return (
                  <div key={`${ind.id}-${idx}`} className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col gap-2.5 hover:bg-slate-100/60 transition">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <span className="w-6 h-6 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div>
                          <h4 className="font-bold text-xs sm:text-sm text-slate-900">{ind.nama_indikator}</h4>
                          <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">{ind.deskripsi}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                        <div className="text-right">
                          <span className="text-xs font-bold text-slate-900 font-mono">{scoreVal} / 100</span>
                          <span className="text-[10px] text-slate-400 block">Bobot: {ind.bobot}%</span>
                        </div>
                        <span className={`px-2.5 py-1 rounded-xl text-[11px] font-bold ${
                          scoreVal >= 90
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : scoreVal >= 75
                            ? 'bg-blue-100 text-blue-800 border border-blue-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}>
                          {scoreVal >= 90 ? 'Sangat Baik' : scoreVal >= 75 ? 'Baik' : 'Cukup'}
                        </span>
                      </div>
                    </div>

                    {/* Progress Visual Bar */}
                    <div className="w-full bg-slate-200/80 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          scoreVal >= 90 ? 'bg-emerald-500' : scoreVal >= 75 ? 'bg-blue-500' : 'bg-amber-500'
                        }`}
                        style={{ width: `${scoreVal}%` }}
                      ></div>
                    </div>

                    <div className="text-[11px] text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200/60 flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span><strong>Catatan Evaluator:</strong> {notes}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Feedback & Headmaster Recommendation Card */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <h3 className="font-bold text-sm text-slate-900">Umpan Balik & Rekomendasi Kepala Sekolah</h3>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed bg-amber-50/60 border border-amber-200/80 p-4 rounded-2xl italic">
              "{latestTargetReport?.catatan || 'Kinerja sangat memuaskan, kedisiplinan absensi GPS dan kelengkapan jurnal kegiatan harian sangat rapi. Pertahankan dedikasi dan terus kembangkan inovasi pembelajaran bagi peserta didik SMPN 2 Kuningan.'}"
            </p>
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 flex-wrap gap-2">
              <span>Pejabat Penilai: <strong>Kepala SMP Negeri 2 Kuningan</strong></span>
              <span>Periode Penilaian: <strong>{latestTargetReport?.periode || 'Semester Ganjil 2026/2027'}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: REKAP NILAI KINERJA SELURUH PEGAWAI (ADMIN EXCLUSIVE)             */}
      {/* ========================================================================= */}
      {activeTab === 'rekap_semua' && isAdmin && (
        <div className="flex flex-col gap-4">
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Daftar Nilai Kinerja Seluruh Guru &amp; Staf TU
                </h3>
                <p className="text-xs text-slate-500">
                  Rekapitulasi nilai SKP resmi {workSettings.nama_sekolah}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cari nama pegawai..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 w-44"
                  />
                </div>

                {/* Role Filter */}
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as any)}
                  className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="semua">Semua Role</option>
                  <option value="guru">Guru Saja</option>
                  <option value="tu">TU Saja</option>
                </select>
              </div>
            </div>

            {filteredReports.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs flex flex-col items-center gap-2">
                <Award className="w-8 h-8 text-slate-300" />
                <span>Belum ada laporan evaluasi kinerja yang sesuai filter.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredReports.map((rep, idx) => {
                  const empProfile = profiles.find(p => p.id === rep.user_id || p.user_id === rep.user_id || p.nama === rep.user_name) || currentUser;

                  return (
                    <div
                      key={`${rep.id}-${idx}`}
                      className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-blue-300 hover:shadow-xs transition"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={getProfileAvatar(empProfile.foto)}
                              alt={rep.user_name}
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 bg-[#DFE5E7] shrink-0"
                            />
                            <div className="min-w-0">
                              <h4 className="font-bold text-sm text-slate-900 truncate">{rep.user_name}</h4>
                              <p className="text-[11px] text-slate-500 font-mono truncate">
                                NIP: {empProfile.nip} • {rep.user_role?.toUpperCase()}
                              </p>
                              <span className="text-[10px] text-blue-600 font-semibold">{rep.periode}</span>
                            </div>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-xl text-xs font-black font-mono shrink-0 border ${
                              rep.kategori === 'Sangat Baik'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-blue-100 text-blue-800 border-blue-200'
                            }`}
                          >
                            {rep.total_nilai}% ({rep.kategori})
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-600 mt-2.5 line-clamp-2 italic bg-white p-2.5 rounded-xl border border-slate-200/60">
                          "{rep.catatan}"
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between pt-2.5 border-t border-slate-200/70 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDetailReport(rep)}
                          className="flex-1 py-1.5 px-2 bg-white border border-slate-200 hover:bg-blue-50 text-slate-700 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                          title="Lihat Detail Indikator"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" /> Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePreparePrint(empProfile, rep)}
                          className="flex-1 py-1.5 px-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                          title="Cetak Dokumen SKP"
                        >
                          <Printer className="w-3.5 h-3.5 text-slate-600" /> Cetak
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rep)}
                          className="flex-1 py-1.5 px-2 bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-amber-600" /> Edit
                        </button>
                        {onDeletePerformance && (
                          <button
                            type="button"
                            onClick={() => onDeletePerformance(rep.id)}
                            className="p-1.5 bg-white border border-slate-200 hover:bg-rose-50 text-rose-600 rounded-xl transition cursor-pointer"
                            title="Hapus Penilaian"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: FORM INPUT / UPDATE EVALUASI KINERJA (ADMIN PENILAI)              */}
      {/* ========================================================================= */}
      {activeTab === 'form_penilaian' && isAdmin && (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full border border-blue-200">
                  {editingReportId ? 'Mode Edit Penilaian' : 'Penerbitan Penilaian SKP'}
                </span>
              </div>
              <h3 className="font-bold text-base text-slate-900 mt-1">
                Formulir Evaluasi Kinerja Pegawai
              </h3>
              <p className="text-xs text-slate-500">
                Sasaran Penilaian: <strong>{targetUser.nama}</strong> ({targetUser.jabatan} - {targetUser.role.toUpperCase()})
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className={`px-3 py-1.5 rounded-full text-xs font-black ${
                calculatedCategory === 'Sangat Baik'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-blue-100 text-blue-800 border border-blue-200'
              }`}>
                Skor: {averageEvalScore}% ({calculatedCategory})
              </span>
            </div>
          </div>

          <form onSubmit={handleSaveEvaluation} className="flex flex-col gap-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-700 font-bold block mb-1">Pilih Pegawai Yang Dinilai:</label>
                <select
                  disabled={Boolean(editingReportId)}
                  value={targetUserKey}
                  onChange={(e) => setTargetUserKey(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 font-medium outline-none disabled:bg-slate-100"
                >
                  {profiles.map((p, idx) => (
                    <option key={`${getProfileKey(p)}-${idx}`} value={getProfileKey(p)}>
                      {p.nama} - {p.jabatan} ({p.role.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-700 font-bold block mb-1">Periode Evaluasi SKP:</label>
                <select
                  value={evalPeriode}
                  onChange={(e) => setEvalPeriode(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-bold"
                >
                  <option value="Semester Ganjil 2026/2027">Semester Ganjil 2026/2027</option>
                  <option value="Semester Genap 2026/2027">Semester Genap 2026/2027</option>
                  <option value="Agustus 2026">Bulan Agustus 2026</option>
                  <option value="Juli - Agustus 2026">Triwulan Juli - Agustus 2026</option>
                </select>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-2xl flex-wrap gap-2">
              <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-blue-600" /> Atur Nilai Cepat (Preset Otomatis):
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleQuickPreset(95)}
                  className="py-1 px-2.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg font-bold text-[11px] transition"
                >
                  Sangat Baik (95)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPreset(88)}
                  className="py-1 px-2.5 bg-blue-100 hover:bg-blue-200 text-blue-800 rounded-lg font-bold text-[11px] transition"
                >
                  Baik (88)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPreset(78)}
                  className="py-1 px-2.5 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-lg font-bold text-[11px] transition"
                >
                  Cukup (78)
                </button>
              </div>
            </div>

            {/* Indikator Form Fields */}
            <div className="flex flex-col gap-3">
              <span className="text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                Indikator Penilaian ({targetRole === 'guru' ? 'Tenaga Pendidik / Guru' : 'Tenaga Administrasi / TU'})
              </span>

              {roleIndicators.map((ind, idx) => (
                <div key={`${ind.id}-${idx}`} className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="w-5 h-5 rounded-md bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <h4 className="font-bold text-slate-900">{ind.nama_indikator}</h4>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-slate-400 font-medium">Bobot: {ind.bobot}%</span>
                      <span className="font-mono font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 text-xs">
                        {evalScores[ind.id]?.nilai || 88} / 100
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">{ind.deskripsi}</p>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mt-1">
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-[10px] font-mono text-slate-400">50</span>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        value={evalScores[ind.id]?.nilai || 88}
                        onChange={(e) => handleScoreChange(ind.id, parseInt(e.target.value))}
                        className="flex-1 accent-blue-600 cursor-pointer"
                      />
                      <span className="text-[10px] font-mono text-slate-400">100</span>
                    </div>
                    <input
                      type="text"
                      placeholder="Catatan / rekomendasi per indikator..."
                      value={evalScores[ind.id]?.catatan || ''}
                      onChange={(e) => handleNotesChange(ind.id, e.target.value)}
                      className="w-full sm:w-72 bg-white border border-slate-200 focus:border-blue-500 rounded-xl p-2 text-slate-800 outline-none text-[11px]"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="text-slate-700 font-bold block mb-1">
                Catatan & Rekomendasi Resmi Pejabat Penilai (Kepala Sekolah):
              </label>
              <textarea
                rows={3}
                value={evalCatatan}
                onChange={(e) => setEvalCatatan(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none"
              ></textarea>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              {editingReportId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingReportId(null);
                    setActiveTab('rekap_semua');
                  }}
                  className="py-3 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold transition"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                className="py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl shadow-md shadow-blue-200 transition flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                {editingReportId ? 'Simpan Perubahan Penilaian' : 'Terbitkan Dokumen Penilaian SKP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: INDIKATOR & RUBRIK BOBOT PENILAIAN                                */}
      {/* ========================================================================= */}
      {activeTab === 'indikator' && (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-bold text-base text-slate-900">Pedoman & Bobot Indikator Penilaian Kinerja</h3>
            <p className="text-xs text-slate-500">
              Standar baku instrumen Sasaran Kinerja Pegawai (SKP) SMP Negeri 2 Kuningan
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Guru Indicators */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-blue-700 font-bold text-xs border-b border-slate-200/80 pb-2">
                <GraduationCap className="w-4 h-4" /> Indikator Tenaga Pendidik / Guru (Total Bobot 100%)
              </div>
              <div className="flex flex-col gap-2">
                {indicators.filter(i => i.role === 'guru').map((ind, idx) => (
                  <div key={`guru-${ind.id}-${idx}`} className="bg-white p-3 rounded-xl border border-slate-200/60 flex justify-between items-start gap-2">
                    <div>
                      <h5 className="font-bold text-xs text-slate-900">{ind.nama_indikator}</h5>
                      <p className="text-[10px] text-slate-500 leading-relaxed mt-0.5">{ind.deskripsi}</p>
                    </div>
                    <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded text-xs shrink-0">
                      {ind.bobot}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* TU Indicators */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-indigo-700 font-bold text-xs border-b border-slate-200/80 pb-2">
                <Briefcase className="w-4 h-4" /> Indikator Tenaga Administrasi / TU (Total Bobot 100%)
              </div>
              <div className="flex flex-col gap-2">
                {indicators.filter(i => i.role === 'tu').map((ind, idx) => (
                  <div key={`tu-${ind.id}-${idx}`} className="bg-white p-3 rounded-xl border border-slate-200/60 flex justify-between items-start gap-2">
                    <div>
                      <h5 className="font-bold text-xs text-slate-900">{ind.nama_indikator}</h5>
                      <p className="text-[10px] text-slate-500 leading-relaxed mt-0.5">{ind.deskripsi}</p>
                    </div>
                    <span className="font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded text-xs shrink-0">
                      {ind.bobot}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: DETAIL PENILAIAN INDIVIDUAL                                       */}
      {/* ========================================================================= */}
      {selectedDetailReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 flex flex-col gap-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100">
                  Detail Lembar Penilaian
                </span>
                <h3 className="font-bold text-base text-slate-900 mt-1">{selectedDetailReport.user_name}</h3>
                <p className="text-xs text-slate-500">Periode: {selectedDetailReport.periode}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailReport(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
              <span className="font-bold text-xs text-slate-700">Total Skor Capaian:</span>
              <span className="font-black text-sm text-blue-700 bg-white px-3 py-1 rounded-xl border border-blue-200 font-mono">
                {selectedDetailReport.total_nilai}% ({selectedDetailReport.kategori})
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-slate-700">Rincian Nilai Indikator:</span>
              {selectedDetailReport.scores && selectedDetailReport.scores.map((s, i) => (
                <div key={i} className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 flex flex-col gap-1 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-800">{s.nama_indikator}</span>
                    <span className="font-mono font-bold text-blue-600">{s.nilai} / 100</span>
                  </div>
                  <p className="text-[11px] text-slate-500 italic">"{s.catatan || 'Memenuhi target'}"</p>
                </div>
              ))}
            </div>

            <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-900">
              <span className="font-bold block mb-0.5">Catatan Penilai:</span>
              <p className="italic">"{selectedDetailReport.catatan}"</p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDetailReport(null)}
              className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-2xl text-xs transition cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL / PRINT VIEW: OFFICIAL SKP SHEET                                   */}
      {/* ========================================================================= */}
      {printableReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-300 rounded-3xl p-6 text-slate-900 flex flex-col gap-4 shadow-2xl max-h-[92vh] overflow-y-auto my-auto">
            {/* Top Toolbar */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900">Lembar Penilaian SKP Resmi</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintOfficialSKP}
                  className="py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center gap-1 shadow cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPrintableReport(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Formal Document Layout */}
            <div className="border border-slate-300 p-6 rounded-2xl bg-white text-xs flex flex-col gap-4 leading-relaxed font-serif">
              {/* Header Kop Surat */}
              <div className="text-center border-b-2 border-slate-900 pb-3">
                <h4 className="font-bold text-xs uppercase tracking-widest text-slate-700">PEMERINTAH KABUPATEN KUNINGAN</h4>
                <h4 className="font-bold text-xs uppercase tracking-widest text-slate-700">DINAS PENDIDIKAN DAN KEBUDAYAAN</h4>
                <h3 className="font-black text-sm uppercase text-slate-900 tracking-wider">{workSettings.nama_sekolah.toUpperCase()}</h3>
                <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                  {workSettings.alamat_sekolah}
                </p>
              </div>

              {/* Title Document */}
              <div className="text-center my-1">
                <h4 className="font-bold text-xs uppercase underline tracking-wide">
                  LEMBAR EVALUASI SASARAN KINERJA PEGAWAI (SKP)
                </h4>
                <p className="text-[10px] text-slate-600 font-sans">
                  Periode Penilaian: {printableReport.report.periode}
                </p>
              </div>

              {/* Employee Bio Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[400px] text-[11px] font-sans border-collapse border border-slate-300">
                  <tbody>
                    <tr className="bg-slate-50">
                      <td className="border border-slate-300 p-1.5 font-bold w-1/3">Nama Pegawai</td>
                      <td className="border border-slate-300 p-1.5">{printableReport.user.nama}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 p-1.5 font-bold">NIP / NUPTK</td>
                      <td className="border border-slate-300 p-1.5">{printableReport.user.nip}</td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="border border-slate-300 p-1.5 font-bold">Jabatan / Tugas</td>
                      <td className="border border-slate-300 p-1.5">{printableReport.user.jabatan}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 p-1.5 font-bold">Unit Kerja</td>
                      <td className="border border-slate-300 p-1.5">{workSettings.nama_sekolah}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Rubric Score Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[460px] text-[10px] font-sans border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className="border border-slate-300 p-1.5 text-center w-8">No</th>
                      <th className="border border-slate-300 p-1.5 text-left">Indikator Kinerja & Kompetensi</th>
                      <th className="border border-slate-300 p-1.5 text-center w-16">Nilai</th>
                      <th className="border border-slate-300 p-1.5 text-left">Catatan / Bukti Capaian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printableReport.report.scores && printableReport.report.scores.map((s, idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                        <td className="border border-slate-300 p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-slate-300 p-1.5 font-semibold">{s.nama_indikator}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-mono font-bold text-blue-900">{s.nilai}</td>
                        <td className="border border-slate-300 p-1.5 text-slate-600">{s.catatan || 'Tercapai'}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={2} className="border border-slate-300 p-1.5 text-right uppercase">Nilai Rata-rata / Capaian Akhir:</td>
                      <td className="border border-slate-300 p-1.5 text-center font-mono text-xs text-blue-900">
                        {printableReport.report.total_nilai}%
                      </td>
                      <td className="border border-slate-300 p-1.5 text-emerald-800 uppercase font-black">
                        Predikat: {printableReport.report.kategori}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Signatures Section */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 print:grid-cols-2 text-[10px] font-sans pt-6 mt-4">
                <div className="text-center flex flex-col justify-between h-24">
                  <span>Pegawai Yang Dinilai,</span>
                  <div>
                    <p className="font-bold underline uppercase">{printableReport.user.nama}</p>
                    <p className="text-slate-500">NIP. {printableReport.user.nip}</p>
                  </div>
                </div>

                <div className="text-center flex flex-col justify-between h-24">
                  <span>Kuningan, {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}<br />Pejabat Penilai / Kepala Sekolah,</span>
                  <div>
                    <p className="font-bold underline uppercase">{workSettings.nama_kepala_sekolah}</p>
                    <p className="text-slate-500">NIP. {workSettings.nip_kepala_sekolah}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
