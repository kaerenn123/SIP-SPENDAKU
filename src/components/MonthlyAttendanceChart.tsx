import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { BarChart3, Calendar, ArrowRight } from 'lucide-react';
import { AttendanceRecord, LeaveRequest, Profile, WorkSettings } from '../types';
import { TabType } from './BottomNav';
import { isSchoolWorkDay } from '../lib/scheduleUtils';
import { isRecordOwnedByUser } from '../lib/userMatch';

interface MonthlyAttendanceChartProps {
  currentUser: Profile;
  attendance: AttendanceRecord[];
  leaveRequests?: LeaveRequest[];
  workSettings?: WorkSettings;
  allowScopeToggle?: boolean;
  defaultScope?: 'personal' | 'all';
  onNavigate?: (tab: TabType) => void;
}

interface MonthlyChartDatum {
  monthIndex: number;
  shortName: string;
  fullName: string;
  hadir: number;
  terlambat: number;
  izinSakitDinas: number;
  alpa: number;
  totalHadir: number;
  totalTercatat: number;
}

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const MONTH_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: MonthlyChartDatum;
  }>;
}

const CustomMonthlyTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;

  return (
    <div className="bg-slate-900 text-white rounded-xl px-3.5 py-2.5 shadow-lg border border-slate-700/80 text-xs min-w-[180px]">
      <div className="font-bold text-slate-100 border-b border-slate-700/80 pb-1.5 mb-2">
        {datum.fullName}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-xs bg-emerald-500 inline-block" />
            Hadir Tepat Waktu
          </span>
          <span className="font-mono font-bold tabular-nums text-emerald-400">{datum.hadir} hari</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-xs bg-amber-500 inline-block" />
            Terlambat
          </span>
          <span className="font-mono font-bold tabular-nums text-amber-400">{datum.terlambat} hari</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-xs bg-blue-500 inline-block" />
            Izin / Sakit / Dinas
          </span>
          <span className="font-mono font-bold tabular-nums text-blue-400">{datum.izinSakitDinas} hari</span>
        </div>
        {datum.alpa > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="w-2 h-2 rounded-xs bg-rose-500 inline-block" />
              Tanpa Keterangan
            </span>
            <span className="font-mono font-bold tabular-nums text-rose-400">{datum.alpa} hari</span>
          </div>
        )}
        <div className="border-t border-slate-700/80 pt-1.5 mt-0.5 flex items-center justify-between gap-4 text-slate-200 font-semibold">
          <span>Total Tercatat</span>
          <span className="font-mono font-bold tabular-nums">{datum.totalTercatat} hari</span>
        </div>
      </div>
    </div>
  );
};

export const MonthlyAttendanceChart: React.FC<MonthlyAttendanceChartProps> = ({
  currentUser,
  attendance,
  leaveRequests = [],
  workSettings,
  allowScopeToggle = false,
  defaultScope = 'personal',
  onNavigate
}) => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([currentYear]);
    attendance.forEach(a => {
      if (a.tanggal && a.tanggal.length >= 4) {
        const y = Number(a.tanggal.slice(0, 4));
        if (!Number.isNaN(y) && y > 2020 && y < 2100) yearSet.add(y);
      }
    });
    leaveRequests.forEach(l => {
      if (l.tanggal_mulai && l.tanggal_mulai.length >= 4) {
        const y = Number(l.tanggal_mulai.slice(0, 4));
        if (!Number.isNaN(y) && y > 2020 && y < 2100) yearSet.add(y);
      }
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [attendance, leaveRequests, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [periodRange, setPeriodRange] = useState<'6m' | '12m'>('12m');
  const [barLayout, setBarLayout] = useState<'grouped' | 'stacked'>('grouped');
  const [scope, setScope] = useState<'personal' | 'all'>(allowScopeToggle ? defaultScope : 'personal');
  const effectiveScope = allowScopeToggle ? scope : 'personal';

  const isUserMatch = (userId?: string, userNip?: string) => {
    if (effectiveScope === 'all') return true;
    return isRecordOwnedByUser({ user_id: userId, user_nip: userNip }, currentUser);
  };

  const fullYearData = useMemo<MonthlyChartDatum[]>(() => {
    const buckets: MonthlyChartDatum[] = MONTH_SHORT.map((shortName, idx) => ({
      monthIndex: idx,
      shortName,
      fullName: `${MONTH_FULL[idx]} ${selectedYear}`,
      hadir: 0,
      terlambat: 0,
      izinSakitDinas: 0,
      alpa: 0,
      totalHadir: 0,
      totalTercatat: 0
    }));

    const recordedUserDateKeys = new Set<string>();

    attendance.forEach(rec => {
      if (!rec.tanggal || !rec.tanggal.startsWith(`${selectedYear}-`)) return;
      if (!isUserMatch(rec.user_id, rec.user_nip)) return;

      const monthPart = Number(rec.tanggal.slice(5, 7)) - 1;
      if (monthPart < 0 || monthPart > 11) return;

      const key = `${rec.user_id || rec.user_nip || 'user'}_${rec.tanggal}`;
      recordedUserDateKeys.add(key);

      const bucket = buckets[monthPart];
      if (rec.status === 'Hadir' || rec.status === 'Pulang Cepat') {
        bucket.hadir += 1;
      } else if (rec.status === 'Terlambat') {
        bucket.terlambat += 1;
      } else if (rec.status === 'Izin' || rec.status === 'Sakit' || rec.status === 'Dinas') {
        bucket.izinSakitDinas += 1;
      } else if (rec.status === 'Alpa') {
        bucket.alpa += 1;
      }
    });

    // Include approved leave days if not already logged in attendance for that date
    leaveRequests.forEach(leave => {
      if (leave.status !== 'Disetujui') return;
      if (!isUserMatch(leave.user_id, leave.user_nip)) return;
      if (!leave.tanggal_mulai || !leave.tanggal_selesai) return;

      const yearStart = `${selectedYear}-01-01`;
      const yearEnd = `${selectedYear}-12-31`;
      if (leave.tanggal_selesai < yearStart || leave.tanggal_mulai > yearEnd) return;

      const startStr = leave.tanggal_mulai < yearStart ? yearStart : leave.tanggal_mulai;
      const endStr = leave.tanggal_selesai > yearEnd ? yearEnd : leave.tanggal_selesai;

      const cur = new Date(`${startStr}T00:00:00`);
      const end = new Date(`${endStr}T00:00:00`);
      let safety = 0;
      while (!Number.isNaN(cur.getTime()) && !Number.isNaN(end.getTime()) && cur <= end && safety < 366) {
        safety += 1;
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const d = String(cur.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${d}`;
        if (isSchoolWorkDay(dateStr, workSettings).isWorkDay) {
          const key = `${leave.user_id || leave.user_nip || 'user'}_${dateStr}`;
          if (!recordedUserDateKeys.has(key)) {
            recordedUserDateKeys.add(key);
            buckets[cur.getMonth()].izinSakitDinas += 1;
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
    });

    buckets.forEach(b => {
      b.totalHadir = b.hadir + b.terlambat;
      b.totalTercatat = b.hadir + b.terlambat + b.izinSakitDinas + b.alpa;
    });

    return buckets;
  }, [attendance, leaveRequests, workSettings, selectedYear, scope, currentUser.id, currentUser.user_id, currentUser.nip]);

  const visibleChartData = useMemo(() => {
    if (periodRange === '12m') return fullYearData;

    if (selectedYear === currentYear) {
      const startIdx = Math.max(0, currentMonthIdx - 5);
      return fullYearData.slice(startIdx, startIdx + 6);
    }
    return fullYearData.slice(6, 12);
  }, [fullYearData, periodRange, selectedYear, currentYear, currentMonthIdx]);

  const totals = useMemo(() => {
    return visibleChartData.reduce(
      (acc, item) => {
        acc.hadir += item.hadir;
        acc.terlambat += item.terlambat;
        acc.izinSakitDinas += item.izinSakitDinas;
        acc.alpa += item.alpa;
        acc.totalHadir += item.totalHadir;
        acc.totalTercatat += item.totalTercatat;
        return acc;
      },
      { hadir: 0, terlambat: 0, izinSakitDinas: 0, alpa: 0, totalHadir: 0, totalTercatat: 0 }
    );
  }, [visibleChartData]);

  const onTimePercentage = totals.totalHadir > 0
    ? Math.round((totals.hadir / totals.totalHadir) * 100)
    : 0;

  return (
    <section
      aria-label="Grafik Ringkasan Kehadiran Bulanan"
      className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-slate-800 shadow-sm flex flex-col gap-4 sm:gap-5 overflow-hidden min-w-0"
    >
      {/* Header & Interactive Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 font-medium">
              <span className="truncate">{scope === 'personal' ? currentUser.nama : 'Seluruh Pegawai SMPN 2 Kuningan'}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">Tahun {selectedYear}</span>
            </div>
            <h3 className="font-bold text-base text-slate-900 mt-0.5">
              Ringkasan Kehadiran Bulanan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Visualisasi jumlah hari hadir tepat waktu, keterlambatan, dan izin/sakit/dinas per bulan
            </p>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
          {allowScopeToggle && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full overflow-x-auto" role="group" aria-label="Cakupan data">
              <button
                type="button"
                onClick={() => setScope('personal')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'personal'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kehadiran Saya
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Seluruh Pegawai
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Rentang bulan">
            <button
              type="button"
              onClick={() => setPeriodRange('6m')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                periodRange === '6m'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              6 Bulan
            </button>
            <button
              type="button"
              onClick={() => setPeriodRange('12m')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                periodRange === '12m'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              12 Bulan
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Tipe grafik">
            <button
              type="button"
              onClick={() => setBarLayout('grouped')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                barLayout === 'grouped'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Terpisah
            </button>
            <button
              type="button"
              onClick={() => setBarLayout('stacked')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                barLayout === 'stacked'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tumpuk
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              aria-label="Pilih tahun"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-xs font-semibold text-slate-800 outline-none cursor-pointer tabular-nums"
            >
              {availableYears.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Numeric Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-0.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 truncate">Hadir Tepat Waktu</span>
          <span className="text-lg sm:text-xl font-mono font-bold text-emerald-700 tabular-nums">
            {totals.hadir} <span className="text-xs font-sans font-medium text-slate-500">hari</span>
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-0.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 truncate">Terlambat</span>
          <span className="text-lg sm:text-xl font-mono font-bold text-amber-700 tabular-nums">
            {totals.terlambat} <span className="text-xs font-sans font-medium text-slate-500">hari</span>
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-0.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 truncate">Izin / Sakit / Dinas</span>
          <span className="text-lg sm:text-xl font-mono font-bold text-blue-700 tabular-nums">
            {totals.izinSakitDinas} <span className="text-xs font-sans font-medium text-slate-500">hari</span>
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-0.5 min-w-0">
          <span className="text-[11px] font-medium text-slate-500 truncate">Rasio Tepat Waktu</span>
          <span className="text-lg sm:text-xl font-mono font-bold text-slate-900 tabular-nums">
            {onTimePercentage}%
          </span>
        </div>
      </div>

      {/* Recharts BarChart Area or Empty State */}
      {totals.totalTercatat === 0 ? (
        <div className="border border-dashed border-slate-200 bg-slate-50/60 rounded-2xl py-10 px-4 text-center flex flex-col items-center justify-center gap-2.5">
          <BarChart3 className="w-8 h-8 text-slate-300" />
          <div>
            <p className="text-sm font-semibold text-slate-700">
              Belum ada data kehadiran pada periode {selectedYear}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 max-w-md mx-auto">
              Grafik batang ringkasan bulanan akan terisi otomatis setelah presensi masuk, absen manual, atau pengajuan izin dicatat.
            </p>
          </div>
          {onNavigate && scope === 'personal' && (
            <button
              type="button"
              onClick={() => onNavigate('absensi')}
              className="mt-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
            >
              Catat Presensi Sekarang
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="w-full h-[260px] sm:h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={visibleChartData}
                margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                barGap={3}
                barCategoryGap="22%"
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="shortName"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 11, fontWeight: 500 }}
                  dy={6}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9', radius: 6 }}
                  content={<CustomMonthlyTooltip />}
                />
                <Bar
                  dataKey="hadir"
                  name="Hadir Tepat Waktu"
                  stackId={barLayout === 'stacked' ? 'kehadiran' : undefined}
                  fill="#16A34A"
                  radius={barLayout === 'stacked' ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="terlambat"
                  name="Terlambat"
                  stackId={barLayout === 'stacked' ? 'kehadiran' : undefined}
                  fill="#D97706"
                  radius={barLayout === 'stacked' ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="izinSakitDinas"
                  name="Izin / Sakit / Dinas"
                  stackId={barLayout === 'stacked' ? 'kehadiran' : undefined}
                  fill="#2563EB"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Explicit Accessible Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#16A34A] inline-block" />
                Hadir Tepat Waktu
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#D97706] inline-block" />
                Terlambat
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#2563EB] inline-block" />
                Izin / Sakit / Dinas
              </span>
            </div>
            <span className="text-[11px] text-slate-400 tabular-nums">
              Satuan: Jumlah hari tercatat
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
