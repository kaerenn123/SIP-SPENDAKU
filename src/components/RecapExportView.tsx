import React, { useMemo, useState } from 'react';
import {
  FileText,
  Download,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Camera,
  X,
  ExternalLink,
  FileDown,
  CheckCircle2,
  AlertCircle,
  ClipboardList,
  Search
} from 'lucide-react';
import { Profile, AttendanceRecord, WorkSettings, ActivityReport } from '../types';
import {
  exportToCSV,
  exportOfficialRecapPDF,
  exportActivityRecapPDF,
  printOfficialReport,
  escapeHtml
} from '../lib/exportUtils';
import { getProfileAvatar } from '../lib/defaultAvatar';
import { getOperationalStaff, isRecordOwnedByUser } from '../lib/userMatch';
import { isAttendedStatus } from '../lib/scheduleUtils';

interface RecapExportViewProps {
  currentUser?: Profile;
  profiles: Profile[];
  attendance: AttendanceRecord[];
  activityReports?: ActivityReport[];
  workSettings: WorkSettings;
}

const calcActivityHours = (mulai?: string, selesai?: string): number => {
  if (!mulai || !selesai) return 0;
  const [h1, m1] = mulai.split(':').map(Number);
  const [h2, m2] = selesai.split(':').map(Number);
  if (!Number.isFinite(h1) || !Number.isFinite(m1) || !Number.isFinite(h2) || !Number.isFinite(m2)) return 0;
  const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
  return diff > 0 ? diff / 60 : 0;
};

export const RecapExportView: React.FC<RecapExportViewProps> = ({
  currentUser,
  profiles,
  attendance,
  activityReports = [],
  workSettings
}) => {
  const now = new Date();
  const currentMonthStr = String(now.getMonth() + 1).padStart(2, '0');
  const currentYearStr = String(now.getFullYear());

  const [recapType, setRecapType] = useState<'presensi' | 'kegiatan'>('presensi');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthStr);
  const [selectedYear, setSelectedYear] = useState<string>(currentYearStr);
  const [selectedRole, setSelectedRole] = useState<'semua' | 'guru' | 'tu'>('semua');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStaffForPhotos, setSelectedStaffForPhotos] = useState<any | null>(null);
  const [selectedStaffForActivities, setSelectedStaffForActivities] = useState<{
    profile: Profile;
    reports: ActivityReport[];
    totalHours: number;
  } | null>(null);
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const [exportFeedback, setExportFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const availableYears = useMemo(() => {
    const yearSet = new Set<string>([currentYearStr, '2026', '2025']);
    attendance.forEach(a => {
      if (a.tanggal && a.tanggal.length >= 4) {
        const y = a.tanggal.slice(0, 4);
        if (/^\d{4}$/.test(y)) yearSet.add(y);
      }
    });
    activityReports.forEach(a => {
      if (a.tanggal && a.tanggal.length >= 4) {
        const y = a.tanggal.slice(0, 4);
        if (/^\d{4}$/.test(y)) yearSet.add(y);
      }
    });
    return Array.from(yearSet).sort((a, b) => Number(b) - Number(a));
  }, [attendance, activityReports, currentYearStr]);

  const isAdmin = !currentUser || currentUser.role === 'admin';

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center p-8 sm:p-12 bg-white border border-slate-200 rounded-3xl shadow-sm max-w-lg mx-auto text-center animate-in fade-in my-8">
        <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4 shadow-sm">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-3 py-1 rounded-full border border-rose-200 mb-2">
          Akses Khusus Admin
        </span>
        <h3 className="text-lg font-bold text-slate-900">Akses Ditolak</h3>
        <p className="text-xs text-slate-500 mt-2 leading-relaxed max-w-xs">
          Menu Rekapitulasi &amp; Ekspor Laporan hanya dapat diakses oleh Admin Sekolah.
        </p>
      </div>
    );
  }

  const monthNames = [
    { value: '01', name: 'Januari' },
    { value: '02', name: 'Februari' },
    { value: '03', name: 'Maret' },
    { value: '04', name: 'April' },
    { value: '05', name: 'Mei' },
    { value: '06', name: 'Juni' },
    { value: '07', name: 'Juli' },
    { value: '08', name: 'Agustus' },
    { value: '09', name: 'September' },
    { value: '10', name: 'Oktober' },
    { value: '11', name: 'November' },
    { value: '12', name: 'Desember' }
  ];

  // Unified operational staff list matching Operator Dashboard & Kepala Sekolah
  const operationalStaff = useMemo(
    () => getOperationalStaff(profiles, workSettings),
    [profiles, workSettings]
  );

  const targetStaff = useMemo(() => {
    return operationalStaff.filter(p => {
      if (selectedRole === 'guru' && p.role !== 'guru') return false;
      if (selectedRole === 'tu' && p.role !== 'tu' && p.role !== 'admin') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!p.nama.toLowerCase().includes(q) && !(p.nip || '').toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [operationalStaff, selectedRole, searchQuery]);

  // Compute attendance stats per staff member for selected month/year
  const staffSummary = useMemo(() => {
    const activeMonth = selectedMonth === 'ALL' ? currentMonthStr : selectedMonth;
    return targetStaff.map(p => {
      const userAtt = attendance.filter(a => {
        if (!isRecordOwnedByUser(a, p)) return false;
        if (!a.tanggal) return false;
        const [y, m] = a.tanggal.split('-');
        return y === selectedYear && (selectedMonth === 'ALL' ? true : m === activeMonth);
      });

      const totalHadir = userAtt.filter(a => a.status === 'Hadir' || a.status === 'Pulang Cepat').length;
      const totalTerlambat = userAtt.filter(a => a.status === 'Terlambat').length;
      const totalIzin = userAtt.filter(a => a.status === 'Izin').length;
      const totalSakit = userAtt.filter(a => a.status === 'Sakit').length;
      const totalDinas = userAtt.filter(a => a.status === 'Dinas').length;
      const totalAlpa = userAtt.filter(a => a.status === 'Alpa').length;
      const totalBerfoto = userAtt.filter(a => a.foto_masuk || a.foto_pulang).length;
      const totalAttended = userAtt.filter(a => isAttendedStatus(a.status)).length;

      return {
        profile: p,
        hadir: totalHadir,
        terlambat: totalTerlambat,
        izin: totalIzin,
        sakit: totalSakit,
        dinas: totalDinas,
        alpa: totalAlpa,
        totalBerfoto,
        totalAttended,
        totalRecord: userAtt.length,
        records: userAtt
      };
    });
  }, [targetStaff, attendance, selectedYear, selectedMonth, currentMonthStr]);

  // Compute activity report stats per staff member
  const activitySummary = useMemo(() => {
    return targetStaff.map(p => {
      const userActs = activityReports
        .filter(act => {
          if (!isRecordOwnedByUser(act, p, { allowNameFallback: true })) return false;
          if (!act.tanggal) return false;
          const [y, m] = act.tanggal.split('-');
          if (y !== selectedYear) return false;
          if (selectedMonth !== 'ALL' && m !== selectedMonth) return false;
          return true;
        })
        .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));

      const totalJurnal = userActs.length;
      const diverifikasi = userActs.filter(a => a.status === 'Diverifikasi').length;
      const menunggu = userActs.filter(a => a.status !== 'Diverifikasi').length;
      const totalJam = userActs.reduce((sum, a) => sum + calcActivityHours(a.waktu_mulai, a.waktu_selesai), 0);
      const terakhirLapor = userActs[0]?.tanggal || '-';

      return {
        profile: p,
        totalJurnal,
        diverifikasi,
        menunggu,
        totalJam,
        terakhirLapor,
        reports: userActs
      };
    });
  }, [targetStaff, activityReports, selectedYear, selectedMonth]);

  const monthLabel =
    selectedMonth === 'ALL'
      ? 'Semua Bulan'
      : monthNames.find(m => m.value === selectedMonth)?.name || 'Bulan Ini';

  const roleLabel =
    selectedRole === 'semua'
      ? 'Semua Pegawai (Guru & TU)'
      : selectedRole === 'guru'
      ? 'Dewan Guru'
      : 'Tenaga Administrasi (TU)';

  const summaryTotals = staffSummary.reduce(
    (acc, item) => {
      acc.hadir += item.hadir;
      acc.terlambat += item.terlambat;
      acc.izin += item.izin;
      acc.sakit += item.sakit;
      acc.dinas += item.dinas;
      acc.alpa += item.alpa;
      return acc;
    },
    { hadir: 0, terlambat: 0, izin: 0, sakit: 0, dinas: 0, alpa: 0 }
  );

  const activityTotals = activitySummary.reduce(
    (acc, item) => {
      acc.totalJurnal += item.totalJurnal;
      acc.diverifikasi += item.diverifikasi;
      acc.menunggu += item.menunggu;
      acc.totalJam += item.totalJam;
      return acc;
    },
    { totalJurnal: 0, diverifikasi: 0, menunggu: 0, totalJam: 0 }
  );

  const handleExportCSV = () => {
    try {
      if (recapType === 'presensi') {
        const headers = ['No', 'NIP', 'Nama Pegawai', 'Jabatan', 'Role', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Dinas', 'Alpa'];
        const rows = staffSummary.map((item, idx) => [
          idx + 1,
          item.profile.nip || '-',
          item.profile.nama,
          item.profile.jabatan,
          item.profile.role.toUpperCase(),
          item.hadir,
          item.terlambat,
          item.izin,
          item.sakit,
          item.dinas,
          item.alpa
        ]);

        exportToCSV(`REKAP_ABSENSI_SMPN2KUNINGAN_${monthLabel}_${selectedYear}`, headers, rows);
        setExportFeedback({
          type: 'success',
          text: `File Excel (CSV) rekap presensi ${monthLabel} ${selectedYear} berhasil diunduh.`
        });
      } else {
        const headers = [
          'No',
          'NIP',
          'Nama Pegawai',
          'Jabatan',
          'Total Jurnal',
          'Diverifikasi',
          'Menunggu Verifikasi',
          'Total Durasi (Jam)',
          'Terakhir Lapor'
        ];
        const rows = activitySummary.map((item, idx) => [
          idx + 1,
          item.profile.nip || '-',
          item.profile.nama,
          item.profile.jabatan,
          item.totalJurnal,
          item.diverifikasi,
          item.menunggu,
          item.totalJam.toFixed(1),
          item.terakhirLapor
        ]);
        exportToCSV(`REKAP_KEGIATAN_SMPN2KUNINGAN_${monthLabel}_${selectedYear}`, headers, rows);
        setExportFeedback({
          type: 'success',
          text: `File Excel (CSV) rekap laporan kegiatan ${monthLabel} ${selectedYear} berhasil diunduh.`
        });
      }
    } catch (err) {
      console.error('CSV export error:', err);
      setExportFeedback({
        type: 'error',
        text: 'Gagal mengekspor file CSV. Silakan coba lagi.'
      });
    }
  };

  const handleExportPDF = () => {
    if (targetStaff.length === 0) {
      setExportFeedback({
        type: 'error',
        text: 'Tidak ada data pegawai yang dapat diekspor untuk filter yang dipilih.'
      });
      return;
    }

    setIsExportingPDF(true);
    try {
      if (recapType === 'presensi') {
        const filename = `REKAP_ABSENSI_${workSettings.nama_sekolah.replace(/\s+/g, '_').toUpperCase()}_${monthLabel.toUpperCase()}_${selectedYear}`;
        exportOfficialRecapPDF({
          filename,
          title: 'LAPORAN REKAPITULASI PRESENSI GURU DAN TENAGA ADMINISTRASI',
          periode: `${monthLabel} ${selectedYear}`,
          kategoriLabel: roleLabel,
          settings: workSettings,
          operatorName: currentUser?.nama || 'Operator Sekolah',
          operatorNip: currentUser?.nip || '-',
          rows: staffSummary.map((item, idx) => ({
            no: idx + 1,
            nip: item.profile.nip || '-',
            nama: item.profile.nama,
            jabatan: item.profile.jabatan,
            hadir: item.hadir,
            terlambat: item.terlambat,
            izin: item.izin,
            sakit: item.sakit,
            dinas: item.dinas,
            alpa: item.alpa
          }))
        });

        setExportFeedback({
          type: 'success',
          text: `Laporan PDF resmi presensi (${monthLabel} ${selectedYear}) berhasil dibuat dan diunduh.`
        });
      } else {
        const filename = `REKAP_KEGIATAN_${workSettings.nama_sekolah.replace(/\s+/g, '_').toUpperCase()}_${monthLabel.toUpperCase()}_${selectedYear}`;
        exportActivityRecapPDF({
          filename,
          title: 'LAPORAN REKAPITULASI JURNAL KEGIATAN PEGAWAI',
          periode: `${monthLabel} ${selectedYear}`,
          kategoriLabel: roleLabel,
          settings: workSettings,
          operatorName: currentUser?.nama || 'Operator Sekolah',
          operatorNip: currentUser?.nip || '-',
          rows: activitySummary.map((item, idx) => ({
            no: idx + 1,
            nip: item.profile.nip || '-',
            nama: item.profile.nama,
            jabatan: item.profile.jabatan,
            totalJurnal: item.totalJurnal,
            diverifikasi: item.diverifikasi,
            menunggu: item.menunggu,
            totalJam: item.totalJam,
            terakhirLapor: item.terakhirLapor
          }))
        });

        setExportFeedback({
          type: 'success',
          text: `Laporan PDF resmi kegiatan (${monthLabel} ${selectedYear}) berhasil dibuat dan diunduh.`
        });
      }
    } catch (err) {
      console.error('PDF export error:', err);
      setExportFeedback({
        type: 'error',
        text: 'Gagal membuat file PDF. Pastikan browser mengizinkan pengunduhan berkas.'
      });
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handlePrintPDF = () => {
    if (recapType === 'presensi') {
      let rowsHtml = '';
      staffSummary.forEach((item, idx) => {
        rowsHtml += `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${escapeHtml(item.profile.nip || '-')}</td>
            <td><strong>${escapeHtml(item.profile.nama)}</strong></td>
            <td>${escapeHtml(item.profile.jabatan)}</td>
            <td style="text-align:center;">${item.hadir}</td>
            <td style="text-align:center;">${item.terlambat}</td>
            <td style="text-align:center;">${item.izin}</td>
            <td style="text-align:center;">${item.sakit}</td>
            <td style="text-align:center;">${item.dinas}</td>
            <td style="text-align:center;">${item.alpa}</td>
          </tr>
        `;
      });

      const tableHtml = `
        <table>
          <thead>
            <tr>
              <th width="5%">No</th>
              <th width="18%">NIP</th>
              <th width="25%">Nama Pegawai</th>
              <th width="18%">Jabatan</th>
              <th width="6%">Hadir</th>
              <th width="6%">Telat</th>
              <th width="6%">Izin</th>
              <th width="6%">Sakit</th>
              <th width="6%">Dinas</th>
              <th width="6%">Alpa</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      `;

      printOfficialReport(
        'REKAPITULASI PRESENSI GURU DAN TENAGA ADMINISTRASI',
        `${monthLabel} ${selectedYear}`,
        workSettings,
        tableHtml,
        currentUser?.nama || 'Operator Sekolah',
        currentUser?.nip || '-'
      );
    } else {
      let rowsHtml = '';
      activitySummary.forEach((item, idx) => {
        rowsHtml += `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${escapeHtml(item.profile.nip || '-')}</td>
            <td><strong>${escapeHtml(item.profile.nama)}</strong></td>
            <td>${escapeHtml(item.profile.jabatan)}</td>
            <td style="text-align:center;">${item.totalJurnal}</td>
            <td style="text-align:center;">${item.diverifikasi}</td>
            <td style="text-align:center;">${item.menunggu}</td>
            <td style="text-align:center;">${item.totalJam.toFixed(1)} Jam</td>
            <td style="text-align:center;">${escapeHtml(item.terakhirLapor)}</td>
          </tr>
        `;
      });

      const tableHtml = `
        <table>
          <thead>
            <tr>
              <th width="5%">No</th>
              <th width="18%">NIP</th>
              <th width="24%">Nama Pegawai</th>
              <th width="19%">Jabatan</th>
              <th width="8%">Jurnal</th>
              <th width="8%">Verif</th>
              <th width="8%">Menunggu</th>
              <th width="10%">Durasi</th>
              <th width="10%">Terakhir</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      `;

      printOfficialReport(
        'REKAPITULASI LAPORAN KEGIATAN PEGAWAI',
        `${monthLabel} ${selectedYear}`,
        workSettings,
        tableHtml,
        currentUser?.nama || 'Operator Sekolah',
        currentUser?.nip || '-'
      );
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-6xl mx-auto pb-10 animate-in fade-in text-slate-800">
      {/* Title Header Bento Card */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] text-blue-400 font-bold uppercase tracking-widest bg-blue-500/20 px-2.5 py-0.5 rounded-full border border-blue-500/30">
              REKAPITULASI LAPORAN
            </span>
            <span className="text-[10px] text-emerald-300 font-bold bg-emerald-500/20 px-2.5 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-400" /> {operationalStaff.length} Pegawai Aktif
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white mt-2">
            Rekapitulasi &amp; Ekspor Laporan Sekolah
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {workSettings.nama_sekolah} • Rekap Presensi &amp; Laporan Kegiatan Pegawai
          </p>
        </div>

        {/* Clean 2-Mode Switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-800/90 border border-slate-700 rounded-2xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setRecapType('presensi')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              recapType === 'presensi'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Rekap Presensi
          </button>
          <button
            type="button"
            onClick={() => setRecapType('kegiatan')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              recapType === 'kegiatan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Rekap Laporan Kegiatan
          </button>
        </div>
      </div>

      {/* Filter Controls Bento Card */}
      <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-slate-800 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-end gap-2.5 sm:gap-3 w-full lg:w-auto min-w-0 flex-1">
            <div className="min-w-[130px]">
              <label className="text-slate-500 block text-[10px] font-bold mb-1">Bulan:</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl px-3 py-2 text-slate-800 outline-none font-medium"
              >
                <option value="ALL">Semua Bulan (1 Tahun)</option>
                {monthNames.map(m => (
                  <option key={m.value} value={m.value}>{m.name}</option>
                ))}
              </select>
            </div>

            <div className="min-w-[95px]">
              <label className="text-slate-500 block text-[10px] font-bold mb-1">Tahun:</label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl px-3 py-2 text-slate-800 outline-none font-mono font-medium"
              >
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <div className="min-w-[170px]">
              <label className="text-slate-500 block text-[10px] font-bold mb-1">Unit Pegawai:</label>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as 'semua' | 'guru' | 'tu')}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl px-3 py-2 text-slate-800 outline-none font-medium"
              >
                <option value="semua">Semua Pegawai ({operationalStaff.length})</option>
                <option value="guru">Dewan Guru</option>
                <option value="tu">Tenaga Administrasi (TU)</option>
              </select>
            </div>

            <div className="flex-1 min-w-[160px]">
              <label className="text-slate-500 block text-[10px] font-bold mb-1">Cari Pegawai:</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Nama atau NIP..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl pl-8 pr-3 py-2 text-slate-800 outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex-1 sm:flex-initial justify-center py-2.5 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              Export Excel (CSV)
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isExportingPDF}
              className="flex-1 sm:flex-initial justify-center py-2.5 px-3.5 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              {isExportingPDF ? 'Membuat PDF...' : 'Export PDF Resmi'}
            </button>
            <button
              type="button"
              onClick={handlePrintPDF}
              className="flex-1 sm:flex-initial justify-center py-2.5 px-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              Cetak Langsung
            </button>
          </div>
        </div>
      </div>

      {exportFeedback && (
        <div
          className={`p-3.5 rounded-2xl text-xs flex items-center justify-between gap-2.5 border ${
            exportFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {exportFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{exportFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportFeedback(null)}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Report Table Preview with Kop Surat header styling Bento Card */}
      <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-slate-800 shadow-sm flex flex-col gap-5">
        {/* Official Kop Surat Header Simulation */}
        <div className="border-b-2 border-slate-200 pb-4 sm:pb-5 text-center flex flex-col items-center">
          <h3 className="text-[11px] sm:text-xs font-bold text-slate-600 tracking-wider">PEMERINTAH KABUPATEN KUNINGAN</h3>
          <h3 className="text-[11px] sm:text-xs font-bold text-slate-600 tracking-wider">DINAS PENDIDIKAN DAN KEBUDAYAAN</h3>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-wide mt-0.5">{workSettings.nama_sekolah.toUpperCase()}</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">{workSettings.alamat_sekolah}</p>
          <div className="mt-3 py-1.5 px-3 sm:px-5 max-w-full bg-blue-50 border border-blue-200 rounded-full text-[11px] sm:text-xs font-bold text-blue-800 inline-block">
            {recapType === 'presensi'
              ? `LAPORAN REKAPITULASI PRESENSI • ${monthLabel.toUpperCase()} ${selectedYear}`
              : `LAPORAN REKAPITULASI KEGIATAN PEGAWAI • ${monthLabel.toUpperCase()} ${selectedYear}`}
          </div>
        </div>

        {/* Table */}
        {recapType === 'presensi' ? (
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-xs text-left text-slate-700">
              <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[10px] border-b border-slate-200">
                <tr>
                  <th className="p-3.5">No</th>
                  <th className="p-3.5">NIP</th>
                  <th className="p-3.5">Nama Pegawai</th>
                  <th className="p-3.5">Jabatan</th>
                  <th className="p-3.5 text-center text-emerald-600">Hadir</th>
                  <th className="p-3.5 text-center text-amber-600">Telat</th>
                  <th className="p-3.5 text-center text-purple-600">Izin</th>
                  <th className="p-3.5 text-center text-rose-600">Sakit</th>
                  <th className="p-3.5 text-center text-blue-600">Dinas</th>
                  <th className="p-3.5 text-center text-slate-400">Alpa</th>
                  <th className="p-3.5 text-center text-blue-600">Foto Absen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffSummary.map((item, idx) => (
                  <tr key={`${item.profile.id || item.profile.user_id}-${idx}`} className="hover:bg-slate-50/80 transition">
                    <td className="p-3.5 font-mono text-slate-500">{idx + 1}</td>
                    <td className="p-3.5 font-mono text-slate-500">{item.profile.nip || '-'}</td>
                    <td className="p-3.5 font-bold text-slate-900">{item.profile.nama}</td>
                    <td className="p-3.5 text-slate-600">{item.profile.jabatan}</td>
                    <td className="p-3.5 text-center font-bold text-emerald-600 bg-emerald-50/30">{item.hadir}</td>
                    <td className="p-3.5 text-center font-bold text-amber-600 bg-amber-50/30">{item.terlambat}</td>
                    <td className="p-3.5 text-center font-bold text-purple-600">{item.izin}</td>
                    <td className="p-3.5 text-center font-bold text-rose-600">{item.sakit}</td>
                    <td className="p-3.5 text-center font-bold text-blue-600">{item.dinas}</td>
                    <td className="p-3.5 text-center font-bold text-slate-400">{item.alpa}</td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      {item.totalBerfoto > 0 ? (
                        <button
                          onClick={() => setSelectedStaffForPhotos(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-xl border border-blue-200 transition text-[10px] shadow-2xs cursor-pointer"
                          title="Lihat foto presensi pegawai ini"
                        >
                          <Camera className="w-3 h-3 text-blue-600" />
                          <span>{item.totalBerfoto} Foto</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-medium">Tanpa Foto</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-800 tabular-nums">
                <tr>
                  <td colSpan={4} className="p-3.5 text-right uppercase text-[11px] tracking-wide text-slate-600">
                    Total Keseluruhan ({staffSummary.length} Pegawai)
                  </td>
                  <td className="p-3.5 text-center text-emerald-700">{summaryTotals.hadir}</td>
                  <td className="p-3.5 text-center text-amber-700">{summaryTotals.terlambat}</td>
                  <td className="p-3.5 text-center text-purple-700">{summaryTotals.izin}</td>
                  <td className="p-3.5 text-center text-rose-700">{summaryTotals.sakit}</td>
                  <td className="p-3.5 text-center text-blue-700">{summaryTotals.dinas}</td>
                  <td className="p-3.5 text-center text-slate-500">{summaryTotals.alpa}</td>
                  <td className="p-3.5 text-center text-slate-400">—</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] font-semibold text-slate-500">Total Laporan Kegiatan</p>
                <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">{activityTotals.totalJurnal}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                <p className="text-[11px] font-semibold text-emerald-700">Sudah Diverifikasi</p>
                <p className="text-2xl font-bold font-mono text-emerald-800 mt-1 tabular-nums">{activityTotals.diverifikasi}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
                <p className="text-[11px] font-semibold text-amber-700">Menunggu Verifikasi</p>
                <p className="text-2xl font-bold font-mono text-amber-800 mt-1 tabular-nums">{activityTotals.menunggu}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200">
                <p className="text-[11px] font-semibold text-indigo-700">Total Durasi Kegiatan</p>
                <p className="text-2xl font-bold font-mono text-indigo-800 mt-1 tabular-nums">{activityTotals.totalJam.toFixed(1)} Jam</p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-left text-slate-700">
                <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">No</th>
                    <th className="p-3.5">NIP</th>
                    <th className="p-3.5">Nama Pegawai</th>
                    <th className="p-3.5">Jabatan</th>
                    <th className="p-3.5 text-center text-slate-700">Jurnal</th>
                    <th className="p-3.5 text-center text-emerald-600">Terverifikasi</th>
                    <th className="p-3.5 text-center text-amber-600">Menunggu</th>
                    <th className="p-3.5 text-center text-indigo-600">Durasi</th>
                    <th className="p-3.5 text-center">Terakhir Lapor</th>
                    <th className="p-3.5 text-center">Rincian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activitySummary.map((item, idx) => (
                    <tr key={`${item.profile.id || item.profile.user_id}-act-${idx}`} className="hover:bg-slate-50/80 transition">
                      <td className="p-3.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="p-3.5 font-mono text-slate-500">{item.profile.nip || '-'}</td>
                      <td className="p-3.5 font-bold text-slate-900">{item.profile.nama}</td>
                      <td className="p-3.5 text-slate-600">{item.profile.jabatan}</td>
                      <td className="p-3.5 text-center font-mono font-bold text-slate-900 tabular-nums">{item.totalJurnal}</td>
                      <td className="p-3.5 text-center font-mono font-bold text-emerald-700 bg-emerald-50/30 tabular-nums">{item.diverifikasi}</td>
                      <td className="p-3.5 text-center font-mono font-bold text-amber-700 bg-amber-50/30 tabular-nums">{item.menunggu}</td>
                      <td className="p-3.5 text-center font-mono font-semibold text-indigo-700 tabular-nums">{item.totalJam.toFixed(1)} Jam</td>
                      <td className="p-3.5 text-center font-mono text-slate-500 tabular-nums">{item.terakhirLapor}</td>
                      <td className="p-3.5 text-center whitespace-nowrap">
                        {item.totalJurnal > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedStaffForActivities({
                                profile: item.profile,
                                reports: item.reports,
                                totalHours: item.totalJam
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-xl border border-indigo-200 text-[10px] cursor-pointer"
                          >
                            Lihat ({item.totalJurnal})
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">Belum ada</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-800 tabular-nums">
                  <tr>
                    <td colSpan={4} className="p-3.5 text-right uppercase text-[11px] tracking-wide text-slate-600">
                      Total Keseluruhan ({activitySummary.length} Pegawai)
                    </td>
                    <td className="p-3.5 text-center font-mono">{activityTotals.totalJurnal}</td>
                    <td className="p-3.5 text-center font-mono text-emerald-700">{activityTotals.diverifikasi}</td>
                    <td className="p-3.5 text-center font-mono text-amber-700">{activityTotals.menunggu}</td>
                    <td className="p-3.5 text-center font-mono text-indigo-700">{activityTotals.totalJam.toFixed(1)} Jam</td>
                    <td colSpan={2} className="p-3.5 text-center text-slate-400">—</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: RINCIAN LAPORAN KEGIATAN PEGAWAI */}
      {selectedStaffForActivities && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">{selectedStaffForActivities.profile.nama}</h3>
                <p className="text-xs text-slate-500">
                  {selectedStaffForActivities.profile.jabatan} · {selectedStaffForActivities.reports.length} Laporan ({selectedStaffForActivities.totalHours.toFixed(1)} Jam)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStaffForActivities(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {selectedStaffForActivities.reports.map((rep, i) => (
                <div key={rep.id || i} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-700">
                      {rep.tanggal} · {rep.waktu_mulai?.slice(0, 5)}–{rep.waktu_selesai?.slice(0, 5)}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        rep.status === 'Diverifikasi' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900">{rep.judul}</p>
                  <p className="text-slate-600">{rep.deskripsi}</p>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedStaffForActivities(null)}
                className="py-2 px-5 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BUKTI FOTO ABSEN PEGAWAI BULAN INI */}
      {selectedStaffForPhotos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <img
                  src={getProfileAvatar(selectedStaffForPhotos.profile.foto)}
                  alt=""
                  className="w-12 h-12 rounded-2xl object-cover border-2 border-blue-600 shadow-sm bg-[#DFE5E7]"
                />
                <div>
                  <h3 className="font-bold text-base text-slate-900">{selectedStaffForPhotos.profile.nama}</h3>
                  <p className="text-xs text-slate-500 font-mono">
                    NIP: {selectedStaffForPhotos.profile.nip || '-'} • {selectedStaffForPhotos.profile.jabatan}
                  </p>
                  <p className="text-[11px] text-blue-600 font-bold mt-0.5">
                    Periode Rekap: {monthLabel} {selectedYear} ({selectedStaffForPhotos.totalBerfoto} Presensi Berfoto)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedStaffForPhotos(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              {selectedStaffForPhotos.records.filter((r: AttendanceRecord) => r.foto_masuk || r.foto_pulang).length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Tidak ada rekaman foto presensi untuk pegawai ini pada bulan {monthLabel} {selectedYear}.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto p-1">
                  {selectedStaffForPhotos.records
                    .filter((r: AttendanceRecord) => r.foto_masuk || r.foto_pulang)
                    .map((rec: AttendanceRecord, idx: number) => (
                      <div key={`${rec.id}-${idx}`} className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-col gap-2.5 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-xs text-slate-800">📅 {rec.tanggal}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            rec.status === 'Hadir' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {rec.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {rec.foto_masuk ? (
                            <div className="flex flex-col gap-1">
                              <span className="text-[10px] font-bold text-emerald-700">Masuk ({rec.jam_masuk || '--:--'})</span>
                              <div
                                onClick={() => setZoomPhotoUrl(rec.foto_masuk)}
                                className="relative aspect-4/3 rounded-xl overflow-hidden border border-emerald-300 bg-slate-900 cursor-pointer group shadow-2xs"
                              >
                                <img src={rec.foto_masuk} alt="Masuk" className="w-full h-full object-cover group-hover:scale-105 transition" />
                                <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[8px] px-1 rounded">Zoom</span>
                              </div>
                            </div>
                          ) : (
                            <div className="p-2 border border-dashed border-slate-200 rounded-xl flex items-center justify-center text-[10px] text-slate-400 text-center">
                              Tanpa Foto Masuk
                            </div>
                          )}

                          {rec.foto_pulang ? (
                            <div className="flex flex-col gap-1">
                              <span className="text-[10px] font-bold text-blue-700">Pulang ({rec.jam_pulang || '--:--'})</span>
                              <div
                                onClick={() => setZoomPhotoUrl(rec.foto_pulang)}
                                className="relative aspect-4/3 rounded-xl overflow-hidden border border-blue-300 bg-slate-900 cursor-pointer group shadow-2xs"
                              >
                                <img src={rec.foto_pulang} alt="Pulang" className="w-full h-full object-cover group-hover:scale-105 transition" />
                                <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[8px] px-1 rounded">Zoom</span>
                              </div>
                            </div>
                          ) : (
                            <div className="p-2 border border-dashed border-slate-200 rounded-xl flex items-center justify-center text-[10px] text-slate-400 text-center">
                              Tanpa Foto Pulang
                            </div>
                          )}
                        </div>

                        <div className="text-[10px] text-slate-500 border-t border-slate-200/60 pt-1 flex items-center justify-between">
                          <span>📍 {rec.jarak_meter ?? 0}m dari sekolah</span>
                          <span className="italic truncate max-w-[120px]">{rec.keterangan || '-'}</span>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedStaffForPhotos(null)}
                className="py-2.5 px-6 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIGHTBOX FULLSCREEN ZOOM */}
      {zoomPhotoUrl && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/95 p-4 animate-in fade-in overflow-y-auto"
          onClick={() => setZoomPhotoUrl(null)}
        >
          <div className="relative w-full max-w-3xl max-h-[92vh] flex flex-col items-center my-auto" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomPhotoUrl(null)}
              className="self-end mb-2 text-white hover:text-slate-300 font-bold p-1.5 bg-slate-800 rounded-full border border-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={zoomPhotoUrl}
              alt="Perbesaran Foto"
              className="max-w-full max-h-[76vh] rounded-2xl object-contain border border-slate-700 shadow-2xl"
            />
            <div className="mt-3 flex items-center gap-3">
              <a
                href={zoomPhotoUrl}
                target="_blank"
                rel="noreferrer"
                className="py-1.5 px-3 bg-blue-600 text-white text-xs font-semibold rounded-xl flex items-center gap-1 shadow"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Buka Tab Baru
              </a>
              <button
                type="button"
                onClick={() => setZoomPhotoUrl(null)}
                className="py-1.5 px-3 bg-slate-800 text-slate-200 text-xs font-semibold rounded-xl cursor-pointer"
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
