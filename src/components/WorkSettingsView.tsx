import React, { useState } from 'react';
import {
  Settings,
  Database,
  Clock,
  MapPin,
  CheckCircle2,
  Copy,
  FileCode,
  Check,
  RefreshCw,
  Key,
  Globe,
  AlertTriangle,
  PlusCircle,
  Trash2,
  Calendar,
  CalendarOff,
  ChevronDown,
  ChevronUp,
  Navigation
} from 'lucide-react';
import {
  WorkSettings,
  SchoolHoliday,
  ActivityCategoryItem,
  Profile,
  AttendanceRecord,
  LeaveRequest,
  ActivityReport,
  PerformanceReport,
  NotificationItem,
  AuditLog
} from '../types';
import {
  DAY_OPTIONS,
  DEFAULT_ACTIVE_WORK_DAYS,
  DEFAULT_CHECKOUT_SCHEDULE,
  normalizeCheckoutSchedule
} from '../lib/scheduleUtils';
import { fetchIndonesianHolidays, mergeHolidays } from '../lib/holidaySync';
import { getSupabaseConfig, saveSupabaseConfig, testSupabaseConnection } from '../lib/supabase';
import { SupabaseService } from '../lib/supabaseService';
import { SUPABASE_SQL_SCHEMA } from '../lib/sqlSchema';
import { AnnualBackupPayload } from '../lib/backupUtils';
import { AnnualBackupCleanupCard, AnnualPurgeExecutionResult } from './AnnualBackupCleanupCard';
import { copyTextSafely } from '../lib/exportUtils';

import { computeStorageHealthReport } from '../lib/storageQuota';

interface WorkSettingsViewProps {
  currentUser?: Profile | null;
  profiles?: Profile[];
  workSettings: WorkSettings;
  onSaveSettings: (settings: WorkSettings) => void;
  activityCategories?: ActivityCategoryItem[];
  onUpdateCategories?: (categories: ActivityCategoryItem[]) => void;
  attendance?: AttendanceRecord[];
  leaveRequests?: LeaveRequest[];
  activityReports?: ActivityReport[];
  performanceReports?: PerformanceReport[];
  notifications?: NotificationItem[];
  auditLogs?: AuditLog[];
  onPurgeAnnualHistory?: (targetYear: string) => Promise<AnnualPurgeExecutionResult>;
  onRestoreBackup?: (payload: AnnualBackupPayload) => { restoredCount: number };
  defaultOpenAdvanced?: boolean;
  onConsumeDefaultOpenAdvanced?: () => void;
}

export const WorkSettingsView: React.FC<WorkSettingsViewProps> = ({
  currentUser,
  profiles = [],
  workSettings,
  onSaveSettings,
  attendance = [],
  leaveRequests = [],
  activityReports = [],
  performanceReports = [],
  notifications = [],
  auditLogs = [],
  onPurgeAnnualHistory,
  onRestoreBackup,
  defaultOpenAdvanced = false,
  onConsumeDefaultOpenAdvanced
}) => {
  const [jamMasuk, setJamMasuk] = useState<string>(workSettings.jam_masuk);
  const [dailyCheckouts, setDailyCheckouts] = useState<Record<string, string>>(() =>
    normalizeCheckoutSchedule(workSettings)
  );
  const [toleransi, setToleransi] = useState<number>(workSettings.toleransi_menit);
  const [lat, setLat] = useState<number>(workSettings.latitude_sekolah);
  const [lon, setLon] = useState<number>(workSettings.longitude_sekolah);
  const [radius, setRadius] = useState<number>(workSettings.radius_meter);
  const [namaSekolah, setNamaSekolah] = useState<string>(workSettings.nama_sekolah);
  const [alamat, setAlamat] = useState<string>(workSettings.alamat_sekolah);
  const [wajibGpsMasuk, setWajibGpsMasuk] = useState<boolean>(workSettings.wajib_gps_masuk !== false);
  const [activeWorkDays, setActiveWorkDays] = useState<number[]>(
    Array.isArray(workSettings.hari_kerja_aktif) && workSettings.hari_kerja_aktif.length > 0
      ? workSettings.hari_kerja_aktif
      : DEFAULT_ACTIVE_WORK_DAYS
  );
  const [holidays, setHolidays] = useState<SchoolHoliday[]>(
    Array.isArray(workSettings.hari_libur) ? workSettings.hari_libur : []
  );
  const [isSyncingCalendar, setIsSyncingCalendar] = useState<boolean>(false);
  const [calendarSyncMsg, setCalendarSyncMsg] = useState<string | null>(null);
  const [newHolidayDate, setNewHolidayDate] = useState<string>('');
  const [newHolidayDesc, setNewHolidayDesc] = useState<string>('');

  const storageHealth = React.useMemo(
    () =>
      computeStorageHealthReport({
        profiles,
        attendance,
        leaveRequests,
        activityReports,
        performanceReports,
        notifications,
        auditLogs
      }),
    [profiles, attendance, leaveRequests, activityReports, performanceReports, notifications, auditLogs]
  );

  // Collapsible Advanced Section (Backup & Database)
  const [showAdvanced, setShowAdvanced] = useState<boolean>(
    () => Boolean(defaultOpenAdvanced) || storageHealth.level !== 'aman'
  );

  React.useEffect(() => {
    if (defaultOpenAdvanced) {
      setShowAdvanced(true);
      const timer = window.setTimeout(() => {
        const el = document.getElementById('backup-database-section');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        onConsumeDefaultOpenAdvanced?.();
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [defaultOpenAdvanced, onConsumeDefaultOpenAdvanced]);

  // Supabase config state
  const initialDbConfig = getSupabaseConfig();
  const [supabaseUrl, setSupabaseUrl] = useState<string>(initialDbConfig.url);
  const [supabaseKey, setSupabaseKey] = useState<string>(initialDbConfig.key);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [isSeeding, setIsSeeding] = useState<boolean>(false);
  const [connectionStatus, setConnectionStatus] = useState<{ success?: boolean; message?: string } | null>(null);
  const [showSqlModal, setShowSqlModal] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [isLocatingSchool, setIsLocatingSchool] = useState<boolean>(false);
  const [schoolGpsMsg, setSchoolGpsMsg] = useState<string | null>(null);

  React.useEffect(() => {
    setJamMasuk(workSettings.jam_masuk);
    setDailyCheckouts(normalizeCheckoutSchedule(workSettings));
    setToleransi(workSettings.toleransi_menit);
    setLat(workSettings.latitude_sekolah);
    setLon(workSettings.longitude_sekolah);
    setRadius(workSettings.radius_meter);
    setNamaSekolah(workSettings.nama_sekolah);
    setAlamat(workSettings.alamat_sekolah);
    setWajibGpsMasuk(workSettings.wajib_gps_masuk !== false);
    if (Array.isArray(workSettings.hari_kerja_aktif) && workSettings.hari_kerja_aktif.length > 0) {
      setActiveWorkDays(workSettings.hari_kerja_aktif);
    }
    if (Array.isArray(workSettings.hari_libur)) {
      setHolidays(workSettings.hari_libur);
    }
  }, [
    workSettings.jam_masuk,
    workSettings.jam_pulang,
    workSettings.jam_pulang_per_hari,
    workSettings.toleransi_menit,
    workSettings.latitude_sekolah,
    workSettings.longitude_sekolah,
    workSettings.radius_meter,
    workSettings.nama_sekolah,
    workSettings.alamat_sekolah,
    workSettings.wajib_gps_masuk,
    workSettings.hari_kerja_aktif,
    workSettings.hari_libur
  ]);

  const handleToggleWorkDay = (dayNum: number) => {
    setActiveWorkDays(prev => {
      const exists = prev.includes(dayNum);
      if (exists && prev.length <= 1) return prev;
      return exists ? prev.filter(d => d !== dayNum) : [...prev, dayNum];
    });
  };

  const handleAddHoliday = () => {
    if (!newHolidayDate) return;
    const desc = newHolidayDesc.trim() || 'Hari Libur Sekolah';
    setHolidays(prev => {
      const filtered = prev.filter(h => h.tanggal !== newHolidayDate);
      return [...filtered, { tanggal: newHolidayDate, keterangan: desc }].sort((a, b) =>
        a.tanggal.localeCompare(b.tanggal)
      );
    });
    setNewHolidayDate('');
    setNewHolidayDesc('');
  };

  const handleRemoveHoliday = (tanggal: string) => {
    setHolidays(prev => prev.filter(h => h.tanggal !== tanggal));
  };

  const handleDailyCheckoutChange = (dayNum: number, val: string) => {
    setDailyCheckouts(prev => ({
      ...prev,
      [String(dayNum)]: val
    }));
  };

  const handleApplyDefaultCheckoutSchedule = () => {
    setDailyCheckouts({ ...DEFAULT_CHECKOUT_SCHEDULE });
  };

  const buildCurrentSettingsPayload = (overrides?: Partial<WorkSettings>): WorkSettings => {
    const normalizedDaily = {
      ...DEFAULT_CHECKOUT_SCHEDULE,
      ...dailyCheckouts
    };
    const scalarFallback = normalizedDaily['2'] || normalizedDaily['1'] || workSettings.jam_pulang || '14:20';
    const safeToleransi = Number.isFinite(toleransi) ? Math.max(0, toleransi) : 0;
    const safeRadius = Number.isFinite(radius) && radius >= 10 ? Math.round(radius) : 250;
    return {
      ...workSettings,
      jam_masuk: jamMasuk,
      jam_pulang: scalarFallback,
      jam_pulang_per_hari: normalizedDaily,
      toleransi_menit: safeToleransi,
      latitude_sekolah: lat,
      longitude_sekolah: lon,
      radius_meter: safeRadius,
      nama_sekolah: namaSekolah,
      alamat_sekolah: alamat,
      wajib_gps_masuk: wajibGpsMasuk,
      kepsek_wajib_absen: false,
      hari_kerja_aktif: activeWorkDays.length > 0 ? activeWorkDays : DEFAULT_ACTIVE_WORK_DAYS,
      hari_libur: holidays,
      ...overrides
    };
  };

  const handleSyncNationalCalendar = async () => {
    setIsSyncingCalendar(true);
    setCalendarSyncMsg(null);
    try {
      const currentYear = new Date().getFullYear();
      const res = await fetchIndonesianHolidays([currentYear, currentYear + 1]);
      const { merged, addedCount } = mergeHolidays(holidays, res.holidays);
      const syncTime = new Date().toISOString();
      setHolidays(merged);
      onSaveSettings(buildCurrentSettingsPayload({ hari_libur: merged, last_holiday_sync: syncTime }));
      setCalendarSyncMsg(`Berhasil sinkron ${res.holidays.length} tanggal merah (${addedCount} baru ditambahkan).`);
    } catch {
      setCalendarSyncMsg('Gagal mengambil kalender online. Periksa koneksi internet.');
    } finally {
      setIsSyncingCalendar(false);
    }
  };

  const handleToggleGpsRequirement = () => {
    const nextVal = !wajibGpsMasuk;
    setWajibGpsMasuk(nextVal);
    onSaveSettings(buildCurrentSettingsPayload({ wajib_gps_masuk: nextVal }));
    setSuccessMsg(
      nextVal
        ? 'Validasi GPS Absen Masuk DIAKTIFKAN.'
        : 'Validasi GPS Absen Masuk DINONAKTIFKAN (pegawai dapat absen bebas lokasi).'
    );
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(buildCurrentSettingsPayload());
    setSuccessMsg('Pengaturan jam kerja, hari aktif, kalender libur, dan lokasi berhasil disimpan.');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleCaptureCurrentSchoolCoords = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSchoolGpsMsg('Browser/perangkat tidak mendukung GPS.');
      return;
    }
    setIsLocatingSchool(true);
    setSchoolGpsMsg(null);

    const applyPosition = (pos: GeolocationPosition) => {
      const nextLat = Number(pos.coords.latitude.toFixed(6));
      const nextLon = Number(pos.coords.longitude.toFixed(6));
      const acc = Math.round(pos.coords.accuracy || 0);
      setLat(nextLat);
      setLon(nextLon);
      setIsLocatingSchool(false);
      setSchoolGpsMsg(
        `Koordinat perangkat diambil (${nextLat}, ${nextLon}, akurasi ±${acc}m). Klik "Simpan Pengaturan Sekolah" untuk menerapkan.`
      );
    };

    navigator.geolocation.getCurrentPosition(
      applyPosition,
      () => {
        navigator.geolocation.getCurrentPosition(
          applyPosition,
          () => {
            setIsLocatingSchool(false);
            setSchoolGpsMsg('Gagal mengambil koordinat perangkat. Pastikan izin lokasi GPS aplikasi aktif.');
          },
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 15000 }
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleTestAndSaveSupabase = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsTesting(true);
    setConnectionStatus(null);
    saveSupabaseConfig(supabaseUrl, supabaseKey);
    const result = await testSupabaseConnection(supabaseUrl, supabaseKey);
    setIsTesting(false);
    setConnectionStatus(result);
  };

  const handleSeedDatabase = async () => {
    setIsSeeding(true);
    const result = await SupabaseService.seedDatabase(buildCurrentSettingsPayload());
    setIsSeeding(false);
    setConnectionStatus(result);
  };

  const handleCopySql = async () => {
    const ok = await copyTextSafely(SUPABASE_SQL_SCHEMA);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const currentConfig = getSupabaseConfig();

  if (currentUser && currentUser.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto mt-6 bg-white border border-rose-200 rounded-3xl p-6 text-center shadow-xs">
        <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto mb-2" />
        <h3 className="font-bold text-slate-900 text-base">Akses Dibatasi</h3>
        <p className="text-xs text-slate-600 mt-1">
          Pengaturan sekolah, jadwal kerja, dan konfigurasi sistem hanya dapat diakses oleh Admin / Operator Sekolah.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 max-w-4xl mx-auto pb-10 text-slate-800">
      {/* Compact Header */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-3xl p-5 sm:p-6 text-white shadow-sm flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-amber-300 font-semibold">Pengaturan Sistem</p>
          <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
            Jam Kerja, Kalender &amp; Lokasi Sekolah
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">{namaSekolah}</p>
        </div>
        <div className="p-3 bg-white/10 border border-white/10 text-amber-300 rounded-2xl shrink-0">
          <Settings className="w-5 h-5" />
        </div>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {/* Main Essential Settings Form */}
      <form onSubmit={handleSaveSettings} className="flex flex-col gap-5">
        {/* Card 1: Jam Kerja & Hari Libur */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col gap-5">
          <h3 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            Jam Kerja &amp; Hari Aktif Sekolah
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="text-slate-700 font-semibold block mb-1">Jam Masuk (WIB):</label>
              <input
                type="time"
                value={jamMasuk}
                onChange={e => setJamMasuk(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none"
              />
            </div>
            <div>
              <label className="text-slate-700 font-semibold block mb-1">Toleransi Terlambat (Menit):</label>
              <input
                type="number"
                min={0}
                value={Number.isFinite(toleransi) ? toleransi : ''}
                onChange={e => {
                  if (e.target.value === '') {
                    setToleransi(NaN);
                  } else {
                    const v = parseInt(e.target.value, 10);
                    setToleransi(Number.isNaN(v) ? 0 : Math.max(0, v));
                  }
                }}
                onBlur={() => setToleransi(prev => (Number.isFinite(prev) ? Math.max(0, prev) : 0))}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-indigo-600" />
                  Jadwal Jam Pulang Per Hari (WIB)
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Presensi pulang sebelum jam jadwal hari tersebut otomatis tercatat sebagai <strong className="text-amber-700">Pulang Cepat</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleApplyDefaultCheckoutSchedule}
                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                Standar (Sen 12:20 · Sel–Kam 14:20 · Jum 11:00)
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
              {DAY_OPTIONS.filter(opt => activeWorkDays.includes(opt.day)).map(opt => {
                const key = String(opt.day);
                const val = dailyCheckouts[key] || DEFAULT_CHECKOUT_SCHEDULE[key] || '14:20';
                return (
                  <div
                    key={opt.day}
                    className="bg-slate-50/90 border border-slate-200 rounded-xl p-2.5 flex flex-col gap-1.5"
                  >
                    <label className="text-[11px] font-bold text-slate-700">{opt.label}</label>
                    <input
                      type="time"
                      value={val}
                      onChange={e => handleDailyCheckoutChange(opt.day, e.target.value)}
                      className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-lg px-2 py-1.5 font-mono text-xs font-semibold text-slate-900 outline-none"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-blue-600" />
                Hari Kerja Aktif
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveWorkDays([1, 2, 3, 4, 5])}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    activeWorkDays.length === 5 && !activeWorkDays.includes(6) && !activeWorkDays.includes(0)
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  5 Hari (Sen–Jum)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveWorkDays([1, 2, 3, 4, 5, 6])}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    activeWorkDays.length === 6 && activeWorkDays.includes(6) && !activeWorkDays.includes(0)
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  6 Hari (Sen–Sab)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DAY_OPTIONS.map(opt => {
                const isSelected = activeWorkDays.includes(opt.day);
                return (
                  <button
                    key={opt.day}
                    type="button"
                    onClick={() => handleToggleWorkDay(opt.day)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-500 border-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex flex-col gap-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                <CalendarOff className="w-4 h-4 text-rose-600" />
                Hari Libur / Tanggal Merah ({holidays.length})
              </span>
              <button
                type="button"
                onClick={handleSyncNationalCalendar}
                disabled={isSyncingCalendar}
                className="py-1.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`} />
                {isSyncingCalendar ? 'Menyinkronkan...' : 'Sinkronkan Libur Nasional'}
              </button>
            </div>

            {calendarSyncMsg && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-[11px] text-blue-900">
                {calendarSyncMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-4">
                <input
                  type="date"
                  value={newHolidayDate}
                  onChange={e => setNewHolidayDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 font-mono text-xs text-slate-800 outline-none"
                />
              </div>
              <div className="sm:col-span-5">
                <input
                  type="text"
                  placeholder="Keterangan libur (misal: Libur Semester)"
                  value={newHolidayDesc}
                  onChange={e => setNewHolidayDesc(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-800 outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={handleAddHoliday}
                  disabled={!newHolidayDate}
                  className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" /> Tambah
                </button>
              </div>
            </div>

            {holidays.length > 0 && (
              <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto pr-1">
                {holidays.map(hol => (
                  <div
                    key={hol.tanggal}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-rose-700 shrink-0 tabular-nums">{hol.tanggal}</span>
                      <span className="text-slate-700 truncate">{hol.keterangan}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveHoliday(hol.tanggal)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      title="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Lokasi Sekolah & Aturan Absensi */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-600" />
              Lokasi Geofence &amp; Aturan Absensi
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCaptureCurrentSchoolCoords}
                disabled={isLocatingSchool}
                className="py-1 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-[11px] rounded-lg border border-emerald-200 flex items-center gap-1 cursor-pointer"
              >
                <Navigation className={`w-3 h-3 ${isLocatingSchool ? 'animate-spin' : ''}`} />
                {isLocatingSchool ? 'Mengambil GPS...' : 'Gunakan Lokasi Saya Saat Ini'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLat(-6.9854);
                  setLon(108.4781);
                  setRadius(250);
                  setNamaSekolah('SMP Negeri 2 Kuningan');
                  setAlamat('Jl. Otto Iskandardinata No. 136, Kuningan, Jawa Barat 45511');
                  setSchoolGpsMsg(null);
                }}
                className="py-1 px-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] rounded-lg border border-blue-200 cursor-pointer"
              >
                Titik SMPN 2 Kuningan
              </button>
              <a
                href={`https://www.google.com/maps?q=${lat},${lon}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-1 px-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] rounded-lg border border-slate-200"
              >
                Buka Maps
              </a>
            </div>
          </div>

          {schoolGpsMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900">
              {schoolGpsMsg}
            </div>
          )}

          {/* Policy Toggle */}
          <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Wajib GPS Masuk
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {wajibGpsMasuk ? 'Pegawai wajib di radius sekolah' : 'Bebas lokasi (GPS tidak wajib)'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleGpsRequirement}
              className={`shrink-0 px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer ${
                wajibGpsMasuk ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-950'
              }`}
            >
              {wajibGpsMasuk ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="text-slate-700 font-semibold block mb-1">Nama Sekolah:</label>
              <input
                type="text"
                value={namaSekolah}
                onChange={e => setNamaSekolah(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl p-2.5 text-slate-800 outline-none"
              />
            </div>
            <div>
              <label className="text-slate-700 font-semibold block mb-1">Alamat Sekolah:</label>
              <input
                type="text"
                value={alamat}
                onChange={e => setAlamat(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl p-2.5 text-slate-800 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
            <div>
              <label className="text-slate-700 font-semibold block mb-1">Latitude:</label>
              <input
                type="number"
                step="any"
                value={Number.isFinite(lat) ? lat : ''}
                onChange={e => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) setLat(v);
                }}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none"
              />
            </div>
            <div>
              <label className="text-slate-700 font-semibold block mb-1">Longitude:</label>
              <input
                type="number"
                step="any"
                value={Number.isFinite(lon) ? lon : ''}
                onChange={e => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) setLon(v);
                }}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none"
              />
            </div>
            <div>
              <label className="text-slate-700 font-semibold block mb-1">Radius (Meter):</label>
              <input
                type="number"
                min={10}
                value={radius > 0 ? radius : ''}
                onChange={e => {
                  if (e.target.value === '') {
                    setRadius(0);
                  } else {
                    const v = parseInt(e.target.value, 10);
                    setRadius(Number.isNaN(v) ? 0 : Math.max(0, v));
                  }
                }}
                onBlur={() => setRadius(prev => (prev >= 10 ? prev : 250))}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
          >
            Simpan Pengaturan Sekolah
          </button>
        </div>
      </form>

      {/* Collapsible Advanced Settings (Backup & Database) */}
      <div
        id="backup-database-section"
        className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-xs"
      >
        <button
          type="button"
          onClick={() => setShowAdvanced(prev => !prev)}
          className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold text-sm text-slate-900">Pengaturan Lanjutan (Backup &amp; Database)</p>
              {storageHealth.level !== 'aman' && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    storageHealth.level === 'kritis'
                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                      : 'bg-amber-100 text-amber-900 border border-amber-200'
                  }`}
                >
                  Penyimpanan {storageHealth.highestPercent}% · Perlu Backup
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Backup arsip tahunan dan konfigurasi server Supabase ({currentConfig.configured ? 'Terhubung' : 'Mode Lokal'})
            </p>
          </div>
          {showAdvanced ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {showAdvanced && (
          <div className="px-4 sm:px-6 pb-6 pt-4 border-t border-slate-100 flex flex-col gap-5">
            <AnnualBackupCleanupCard
              currentUser={currentUser}
              profiles={profiles}
              workSettings={workSettings}
              attendance={attendance}
              leaveRequests={leaveRequests}
              activityReports={activityReports}
              performanceReports={performanceReports}
              notifications={notifications}
              auditLogs={auditLogs}
              onPurgeAnnualHistory={onPurgeAnnualHistory}
              onRestoreBackup={onRestoreBackup}
            />

            <div className="border border-slate-200 rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <Database className="w-5 h-5 text-blue-600" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-sm text-slate-900">Koneksi Database Supabase</h4>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          currentConfig.source === 'env'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : currentConfig.source === 'browser'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {currentConfig.source === 'env'
                          ? 'Otomatis Semua HP (Env)'
                          : currentConfig.source === 'browser'
                          ? 'Tersimpan di Browser Ini'
                          : 'Belum Terhubung (Lokal)'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {currentConfig.source === 'env'
                        ? 'Terhubung permanen lewat Environment Variables — langsung sinkron di seluruh perangkat.'
                        : currentConfig.source === 'browser'
                        ? 'Terhubung di perangkat ini. Untuk sinkron ke semua HP guru tanpa setting ulang, pasang VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY di Env.'
                        : 'Masukkan URL & Anon Key Supabase, jalankan Skrip SQL, lalu simpan untuk menghubungkan.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSqlModal(true)}
                  className="py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCode className="w-3.5 h-3.5 text-blue-400" />
                  Skrip SQL
                </button>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-[11px] text-slate-700 leading-relaxed">
                <p className="font-bold text-slate-900 mb-1">Langkah Menghubungkan Database ke Banyak Perangkat / HP:</p>
                <ol className="list-decimal pl-4 space-y-0.5">
                  <li>Salin <strong>Skrip SQL</strong> lalu jalankan di <em>SQL Editor</em> dashboard Supabase (sekali saja).</li>
                  <li>Isi <strong>Supabase URL</strong> &amp; <strong>Anon Key</strong> di bawah, klik <strong>Simpan &amp; Uji Koneksi</strong>, lalu klik <strong>Sinkronkan Data Sekolah</strong>.</li>
                  <li>Untuk dipakai di <strong>seluruh browser HP guru</strong> tanpa input manual, masukkan <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> pada Secrets/Environment hosting sebelum build.</li>
                </ol>
              </div>

              <form onSubmit={handleTestAndSaveSupabase} className="flex flex-col gap-3 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-700 font-semibold flex items-center gap-1 mb-1">
                      <Globe className="w-3.5 h-3.5 text-blue-600" /> Supabase URL:
                    </label>
                    <input
                      type="text"
                      placeholder="https://xyzproject.supabase.co"
                      value={supabaseUrl}
                      onChange={e => setSupabaseUrl(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono text-slate-800 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-slate-700 font-semibold flex items-center gap-1 mb-1">
                      <Key className="w-3.5 h-3.5 text-blue-600" /> Supabase Anon Key:
                    </label>
                    <input
                      type="password"
                      placeholder="eyJhY2..."
                      value={supabaseKey}
                      onChange={e => setSupabaseKey(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono text-slate-800 outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={isTesting}
                    className="py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    {isTesting ? 'Menguji...' : 'Simpan & Uji Koneksi'}
                  </button>

                  {currentConfig.configured && (
                    <button
                      type="button"
                      onClick={handleSeedDatabase}
                      disabled={isSeeding}
                      className="py-2 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isSeeding ? 'Mengunggah...' : 'Sinkronkan Data Sekolah'}
                    </button>
                  )}
                </div>
              </form>

              {connectionStatus && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                    connectionStatus.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {connectionStatus.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{connectionStatus.message}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SQL Migration Modal */}
      {showSqlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 text-slate-800 flex flex-col gap-4 shadow-2xl max-h-[88vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileCode className="w-5 h-5 text-blue-600 shrink-0" />
                <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">Skrip SQL Migration Supabase</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold shrink-0 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="relative flex-1 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 overflow-y-auto overflow-x-auto max-w-full font-mono text-[10px] sm:text-[11px] text-emerald-400 leading-relaxed">
              <pre className="whitespace-pre">{SUPABASE_SQL_SCHEMA}</pre>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleCopySql}
                className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl flex items-center gap-2 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-white" /> : <Copy className="w-4 h-4 text-white" />}
                {copied ? 'Tersalin!' : 'Salin Kode SQL'}
              </button>
              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-2xl cursor-pointer"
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
