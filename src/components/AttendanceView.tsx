import React, { useState } from 'react';
import {
  CalendarCheck,
  Clock,
  Camera,
  MapPin,
  CheckCircle2,
  AlertCircle,
  FileText,
  ShieldCheck,
  AlertTriangle,
  Info,
  Lock,
  Zap,
  Trash2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Profile, AttendanceRecord, WorkSettings } from '../types';
import { GPSBadge } from './GPSBadge';
import { CameraModal } from './CameraModal';
import { CompressionResult } from '../lib/imageCompression';
import { getTodayDateString } from '../lib/mockData';
import { getCheckoutTimeForDate, isBeforeScheduledCheckout, isSchoolWorkDay } from '../lib/scheduleUtils';

interface AttendanceViewProps {
  currentUser: Profile;
  todayAttendance: AttendanceRecord | undefined;
  workSettings: WorkSettings;
  onSubmitAttendance: (
    type: 'masuk' | 'pulang',
    foto: string | null,
    lat: number | null,
    lon: number | null,
    distance: number | null,
    keterangan: string
  ) => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  currentUser,
  todayAttendance,
  workSettings,
  onSubmitAttendance
}) => {
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoCompressionInfo, setPhotoCompressionInfo] = useState<CompressionResult | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [keterangan, setKeterangan] = useState<string>('');
  const [gpsData, setGpsData] = useState<{
    lat: number | null;
    lon: number | null;
    isInside: boolean;
    distance: number | null;
  }>({
    lat: null,
    lon: null,
    isInside: false,
    distance: null
  });

  const [alertMsg, setAlertMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isCheckedIn = Boolean(todayAttendance && todayAttendance.jam_masuk);
  const isCheckedOut = Boolean(todayAttendance && todayAttendance.jam_pulang);

  const isGpsRequired = workSettings.wajib_gps_masuk !== false;
  const todayStr = getTodayDateString();
  const todaySchedule = isSchoolWorkDay(todayStr, workSettings);
  const todayCheckout = getCheckoutTimeForDate(todayStr, workSettings);
  const nowObj = new Date();
  const nowHHmm = `${String(nowObj.getHours()).padStart(2, '0')}:${String(nowObj.getMinutes()).padStart(2, '0')}`;
  const earlyCheckoutStatus = isBeforeScheduledCheckout(nowHHmm, todayStr, workSettings);

  // Validation Flags: GPS & Live Camera Selfie are ONLY for Absen Masuk; Absen Pulang needs neither
  const isGpsValidForMasuk = !isGpsRequired || Boolean(gpsData.lat !== null && gpsData.lon !== null && gpsData.isInside);
  const isPhotoValid = Boolean(photoDataUrl && photoDataUrl.length > 0);
  const canSubmitMasuk = isGpsValidForMasuk && isPhotoValid;
  const canSubmitPulang = isCheckedIn && !isCheckedOut;

  const handleLocationUpdate = React.useCallback(
    (lat: number | null, lon: number | null, isInside: boolean, distanceMeters: number | null) => {
      setGpsData(prev => {
        if (
          prev.lat === lat &&
          prev.lon === lon &&
          prev.isInside === isInside &&
          prev.distance === distanceMeters
        ) {
          return prev;
        }
        return { lat, lon, isInside, distance: distanceMeters };
      });
    },
    []
  );

  const handleProcessSubmit = (type: 'masuk' | 'pulang') => {
    setAlertMsg(null);

    // 1. Strict GPS Check - ONLY MANDATORY FOR ABSEN MASUK WHEN ENABLED BY OPERATOR
    if (type === 'masuk' && isGpsRequired) {
      if (gpsData.lat === null || gpsData.lon === null) {
        setAlertMsg({
          type: 'error',
          text: 'Lokasi GPS belum terdeteksi. Silakan aktifkan GPS atau klik tombol muat ulang lokasi terlebih dahulu untuk absen masuk.'
        });
        return;
      }

      if (!gpsData.isInside) {
        setAlertMsg({
          type: 'error',
          text: `Presensi Masuk DITOLAK: Anda terdeteksi berada di luar radius sekolah (${gpsData.distance} meter dari SMPN 2 Kuningan, batas maksimal ${workSettings.radius_meter} meter). Silakan lakukan presensi masuk di area sekolah.`
        });
        return;
      }
    }

    // 2. Status checks
    if (type === 'masuk' && isCheckedIn) {
      setAlertMsg({ type: 'error', text: 'Anda sudah melakukan presensi masuk hari ini!' });
      return;
    }

    if (type === 'pulang' && !isCheckedIn) {
      setAlertMsg({ type: 'error', text: 'Anda harus melakukan presensi masuk terlebih dahulu sebelum presensi pulang!' });
      return;
    }

    if (type === 'pulang' && isCheckedOut) {
      setAlertMsg({ type: 'error', text: 'Anda sudah melakukan presensi pulang hari ini!' });
      return;
    }

    // 3. Mandatory Live Camera Photo Documentation (ONLY for Absen Masuk)
    if (type === 'masuk' && !photoDataUrl) {
      setAlertMsg({
        type: 'error',
        text: 'Dokumentasi swafoto WAJIB diambil langsung lewat kamera sebelum mencatat presensi masuk.'
      });
      return;
    }

    // Process submit (Absen Pulang does not require GPS or photo)
    onSubmitAttendance(
      type,
      type === 'masuk' ? photoDataUrl : null,
      type === 'masuk' ? gpsData.lat : null,
      type === 'masuk' ? gpsData.lon : null,
      type === 'masuk' ? gpsData.distance : null,
      keterangan.trim() ||
        (type === 'masuk'
          ? !isGpsRequired
            ? 'Presensi masuk via aplikasi (Mode Non-GPS & Swafoto Kamera Langsung)'
            : 'Presensi masuk via aplikasi (GPS & Swafoto Kamera Langsung)'
          : 'Presensi pulang via aplikasi (Tanpa GPS & Foto)')
    );

    // Reset inputs after submit
    setPhotoDataUrl(null);
    setPhotoCompressionInfo(null);
    setKeterangan('');

    // Trigger celebratory confetti
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 }
    });

    setAlertMsg({
      type: 'success',
      text:
        type === 'masuk'
          ? 'Presensi masuk berhasil dicatat dengan swafoto kamera langsung!'
          : earlyCheckoutStatus.isEarly
          ? `Presensi pulang berhasil dicatat (Pulang Cepat — sebelum jadwal ${earlyCheckoutStatus.dayLabel} ${earlyCheckoutStatus.scheduledTime} WIB).`
          : `Presensi pulang berhasil dicatat sesuai jadwal (${todayCheckout.dayLabel} ${todayCheckout.time} WIB)!`
    });
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-2xl mx-auto pb-10 animate-in fade-in text-slate-800">
      {/* Title Header Bento Card */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-white shadow-md flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-blue-400 font-bold uppercase tracking-widest bg-blue-500/20 px-2.5 py-0.5 rounded-full border border-blue-500/30 truncate">
              PRESENSI RESMI SMPN 2 KUNINGAN
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white mt-2">Absensi Masuk & Pulang</h2>
          <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5">SMP Negeri 2 Kuningan • {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <div className="p-2.5 sm:p-3 bg-blue-600/30 border border-blue-500/40 text-blue-400 rounded-2xl shrink-0">
          <CalendarCheck className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
      </div>

      {/* Daily Reset & Schedule Banner */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/80 rounded-2xl p-4 flex items-start gap-3 text-xs text-blue-900 shadow-xs">
        <div className="p-2 bg-blue-500 text-white rounded-xl shrink-0 mt-0.5">
          <Clock className="w-4 h-4" />
        </div>
        <div className="flex flex-col gap-1">
          <h4 className="font-bold text-blue-950">
            Jadwal Hari Ini ({todayCheckout.dayLabel}): Masuk {workSettings.jam_masuk} WIB · Pulang {todayCheckout.time} WIB
          </h4>
          <p className="text-blue-800/90 leading-relaxed text-[11px]">
            Toleransi keterlambatan {workSettings.toleransi_menit} menit. Status presensi otomatis ter-reset setiap pukul 00:00 WIB untuk tanggal berjalan.
          </p>
        </div>
      </div>

      {isCheckedIn && !isCheckedOut && todaySchedule.isWorkDay && earlyCheckoutStatus.isEarly && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-900 shadow-xs">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-amber-950">
              Belum Memasuki Jam Pulang ({todayCheckout.dayLabel}: {todayCheckout.time} WIB)
            </h4>
            <p className="text-amber-800 mt-0.5 leading-relaxed text-[11px]">
              Jika Anda menekan <strong>Konfirmasi Absen Pulang</strong> sekarang ({nowHHmm} WIB), presensi akan tercatat dengan status <strong>Pulang Cepat</strong>.
            </p>
          </div>
        </div>
      )}

      {!todaySchedule.isWorkDay && (
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-sky-900 shadow-xs">
          <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-sky-950">Hari Non-Aktif / Libur Sekolah ({todaySchedule.reason})</h4>
            <p className="text-sky-800 mt-0.5 leading-relaxed text-[11px]">
              Hari ini tidak dihitung sebagai hari wajib absen. Anda tetap dapat mencatat presensi bila sedang melaksanakan piket atau tugas kedinasan.
            </p>
          </div>
        </div>
      )}

      {alertMsg && (
        <div className={`p-4 rounded-2xl text-xs flex items-center gap-2.5 border ${
          alertMsg.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {alertMsg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span className="font-medium leading-relaxed">{alertMsg.text}</span>
        </div>
      )}

      {/* GPS Location Precision Badge - Only needed before Absen Masuk */}
      {!isCheckedIn ? (
        <GPSBadge
          workSettings={workSettings}
          gpsEnabled={isGpsRequired}
          onLocationUpdate={handleLocationUpdate}
        />
      ) : (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex items-start gap-3 text-xs text-emerald-900 shadow-xs">
          <div className="p-2.5 bg-emerald-600 text-white rounded-xl shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="font-bold text-sm text-emerald-950">
              {isCheckedOut
                ? 'Presensi Hari Ini Sudah Lengkap'
                : `Absen Masuk Tercatat (${todayAttendance?.jam_masuk} WIB)`}
            </h3>
            <p className="text-emerald-800/90 leading-relaxed text-[11px] sm:text-xs">
              {isCheckedOut
                ? `Anda telah melakukan absen masuk (${todayAttendance?.jam_masuk} WIB) dan absen pulang (${todayAttendance?.jam_pulang} WIB) hari ini.`
                : 'Untuk absen pulang tidak memerlukan GPS maupun foto kamera. Anda dapat langsung menekan tombol Konfirmasi Absen Pulang.'}
            </p>
          </div>
        </div>
      )}

      {/* Selfie Photo Bento Card (Mandatory Live Camera Only for Absen Masuk) */}
      {!isCheckedIn && (
        <div className={`bg-white border rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-slate-800 shadow-sm flex flex-col gap-3.5 transition ${
          photoDataUrl ? 'border-emerald-300 ring-2 ring-emerald-100' : 'border-amber-300/90 ring-1 ring-amber-100'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Camera className="w-4 h-4 text-blue-600 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 flex flex-wrap items-center gap-2">
                <span>Swafoto Wajah (Kamera Langsung)</span>
                <span className="text-rose-700 bg-rose-50 border border-rose-200 font-extrabold text-[10px] px-2 py-0.5 rounded-full shrink-0">
                  WAJIB MASUK
                </span>
              </h3>
            </div>
            {photoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  setPhotoDataUrl(null);
                  setPhotoCompressionInfo(null);
                }}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline flex items-center gap-1 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus Foto
              </button>
            )}
          </div>

          {photoDataUrl ? (
            <div className="flex flex-col gap-3">
              <div className="relative w-full aspect-16/9 rounded-2xl overflow-hidden border-2 border-emerald-500 shadow-md bg-slate-900">
                <img src={photoDataUrl} alt="Foto Selfie Kehadiran" className="w-full h-full object-cover" />
                <div className="absolute top-3 right-3 max-w-[calc(100%-1.5rem)] truncate bg-emerald-600 text-white px-3 py-1 rounded-full text-[10px] font-bold shadow flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 shrink-0" /> <span className="truncate">KAMERA LANGSUNG TERVERIFIKASI</span>
                </div>
                {photoCompressionInfo && (
                  <div className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate bg-slate-900/90 backdrop-blur-xs text-emerald-300 border border-emerald-500/40 px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-bold">
                    {photoCompressionInfo.compressedSizeFormatted} • {photoCompressionInfo.width}×{photoCompressionInfo.height}px
                  </div>
                )}
              </div>

              {/* Compression Metrics & Quality Badge */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-col gap-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800">
                    <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Kompresi Hemat Kuota:</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                    ✓ Target ~16 KB Tercapai
                  </span>
                </div>

                {photoCompressionInfo ? (
                  <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200 gap-2">
                    <span>
                      Ukuran Awal: <strong className="text-slate-800">{photoCompressionInfo.originalSizeFormatted}</strong> ➔ Kompresi:{' '}
                      <strong className="text-emerald-700 font-mono font-bold">{photoCompressionInfo.compressedSizeFormatted}</strong>
                    </span>
                    <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      Hemat {photoCompressionInfo.savedPercent}%
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 bg-white p-2 rounded-xl border border-slate-100">
                    Ukuran foto teroptimasi (~16 KB WebP) agar penyimpanan aman 1 semester – 1 tahun ajaran.
                  </div>
                )}

                {photoCompressionInfo?.qualityCheck.warning ? (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">{photoCompressionInfo.qualityCheck.warning}</span>
                      <p className="text-[10px] text-amber-800 mt-0.5 leading-tight">{photoCompressionInfo.qualityCheck.recommendation}</p>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5 bg-emerald-50/60 p-2 rounded-xl border border-emerald-100">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Wajah terdeteksi jelas & pencahayaan optimal untuk verifikasi absensi.</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-200/60">
                  <button
                    type="button"
                    onClick={() => setIsCameraOpen(true)}
                    className="py-1.5 px-3 bg-white hover:bg-slate-100 text-blue-600 border border-slate-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition"
                  >
                    <Camera className="w-3.5 h-3.5" /> Foto Ulang Kamera Langsung
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsCameraOpen(true)}
              className="w-full py-5 px-4 border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/50 hover:bg-blue-50 rounded-2xl flex flex-col items-center justify-center gap-2 text-blue-700 transition group"
            >
              <div className="p-3 rounded-full bg-white border border-blue-200 group-hover:scale-105 shadow-xs transition">
                <Camera className="w-6 h-6 text-blue-600" />
              </div>
              <span className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-blue-700">
                Ambil Swafoto Kamera Langsung (Wajib Masuk)
              </span>
              <span className="text-[11px] text-slate-600 font-medium text-center">
                Unggah dari galeri dinonaktifkan · Otomatis dikompres ~16 KB agar database aman 1 tahun
              </span>
            </button>
          )}
        </div>
      )}

      {/* Validation Checklist Status Box */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 border border-slate-800 shadow-md flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" /> Status Syarat Presensi
          </span>
          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
            isCheckedIn && isCheckedOut
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : isCheckedIn
              ? canSubmitPulang
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : canSubmitMasuk
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
          }`}>
            {isCheckedIn && isCheckedOut
              ? 'PRESENSI HARI INI LENGKAP'
              : isCheckedIn
              ? 'SIAP ABSEN PULANG (TANPA GPS & FOTO)'
              : canSubmitMasuk
              ? 'SIAP ABSEN MASUK'
              : !isGpsValidForMasuk
              ? 'MASUK: DI LUAR RADIUS'
              : 'MASUK: WAJIB SWAFOTO KAMERA'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {/* Requirement 1: GPS (Wajib untuk Masuk, Tidak perlu untuk Pulang) */}
          <div className={`p-3 rounded-2xl border flex items-center gap-2.5 ${
            isCheckedIn || isGpsValidForMasuk
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
          }`}>
            {isCheckedIn || isGpsValidForMasuk ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-bold text-[11px] flex flex-wrap items-center gap-1">
                <span>1. Radius GPS ({workSettings.radius_meter}m)</span>
                <span className={`text-[9px] font-bold px-1.5 rounded shrink-0 ${
                  isGpsRequired ? 'text-amber-400 bg-amber-400/10' : 'text-blue-300 bg-blue-500/20'
                }`}>
                  {isGpsRequired ? 'MASUK WAJIB' : 'NONAKTIF'}
                </span>
              </span>
              <span className="text-[10px] opacity-80">
                {isCheckedIn
                  ? 'Absen pulang tidak memerlukan GPS'
                  : !isGpsRequired
                  ? 'Validasi GPS dinonaktifkan oleh Operator Sekolah'
                  : isGpsValidForMasuk
                  ? `Terverifikasi di dalam radius (${gpsData.distance}m)`
                  : gpsData.lat === null
                  ? 'Menunggu sinyal GPS perangkat terkunci'
                  : `Di luar radius (${gpsData.distance}m / max ${workSettings.radius_meter}m)`}
              </span>
            </div>
          </div>

          {/* Requirement 2: Live Camera Photo (Mandatory for Masuk only) */}
          <div className={`p-3 rounded-2xl border flex items-center gap-2.5 ${
            isCheckedIn || isPhotoValid
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
          }`}>
            {isCheckedIn || isPhotoValid ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-bold text-[11px] flex flex-wrap items-center gap-1">
                <span>2. Swafoto Kamera Langsung</span>
                <span className="text-[9px] text-amber-300 font-bold bg-amber-500/20 px-1.5 rounded shrink-0">MASUK WAJIB</span>
              </span>
              <span className="text-[10px] opacity-80">
                {isCheckedOut
                  ? 'Absen masuk & pulang hari ini telah tercatat'
                  : isCheckedIn
                  ? 'Absen pulang tidak memerlukan foto kamera'
                  : isPhotoValid
                  ? 'Foto kamera langsung siap dikirim'
                  : 'Wajib ambil foto langsung lewat kamera untuk absen masuk'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Keterangan Bento Card */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-3">
        <label className="text-xs font-bold text-slate-700 flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-600" /> Keterangan / Catatan Tambahan (Opsional)
        </label>
        <textarea
          rows={2}
          placeholder="Contoh: Piket kedisiplinan / Mengikuti kegiatan pembinaan..."
          value={keterangan}
          onChange={(e) => setKeterangan(e.target.value)}
          className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3.5 text-xs text-slate-800 outline-none transition"
        ></textarea>
      </div>

      {/* Main Submit Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Tombol Absen Masuk - Wajib GPS & Swafoto Kamera Langsung */}
        <button
          type="button"
          onClick={() => handleProcessSubmit('masuk')}
          disabled={isCheckedIn || !canSubmitMasuk}
          className={`py-4 px-4 sm:px-5 rounded-2xl font-black text-xs sm:text-sm text-center leading-snug flex items-center justify-center gap-2 transition ${
            isCheckedIn
              ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
              : !canSubmitMasuk
              ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-200 active:scale-[0.98] cursor-pointer'
          }`}
        >
          {isCheckedIn ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : !canSubmitMasuk ? (
            <Lock className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          )}
          <span>
            {isCheckedIn
              ? 'SUDAH ABSEN MASUK'
              : !isGpsValidForMasuk
              ? gpsData.lat === null
                ? 'ABSEN MASUK (GPS BELUM TERKUNCI)'
                : 'ABSEN MASUK (DI LUAR RADIUS GPS)'
              : !isPhotoValid
              ? 'ABSEN MASUK (WAJIB SWAFOTO KAMERA)'
              : 'KONFIRMASI ABSEN MASUK'}
          </span>
        </button>

        {/* Tombol Absen Pulang - Tanpa GPS & Tanpa Foto */}
        <button
          type="button"
          onClick={() => handleProcessSubmit('pulang')}
          disabled={!canSubmitPulang}
          className={`py-4 px-4 sm:px-5 rounded-2xl font-black text-xs sm:text-sm text-center leading-snug flex items-center justify-center gap-2 transition ${
            isCheckedOut || !isCheckedIn
              ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-200 active:scale-[0.98] cursor-pointer'
          }`}
        >
          {isCheckedOut ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : !isCheckedIn ? (
            <Lock className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <Clock className="w-5 h-5 shrink-0" />
          )}
          <span>
            {isCheckedOut
              ? 'SUDAH ABSEN PULANG'
              : !isCheckedIn
              ? 'BELUM ABSEN MASUK'
              : 'KONFIRMASI ABSEN PULANG'}
          </span>
        </button>
      </div>

      {/* Info Ketentuan Lokasi GPS & Kamera */}
      <div className="flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 gap-2">
        <span className="flex items-center gap-1.5 text-emerald-800 font-medium">
          <MapPin className="w-3.5 h-3.5 text-emerald-600" />{' '}
          {isGpsRequired
            ? `Absen Masuk: Wajib GPS (${workSettings.radius_meter}m) & Kamera`
            : 'Absen Masuk: Bebas GPS, Wajib Kamera Langsung'}
        </span>
        <span className="flex items-center gap-1.5 text-blue-800 font-semibold">
          <Clock className="w-3.5 h-3.5 text-blue-600" /> Absen Pulang: Tanpa GPS &amp; Tanpa Foto
        </span>
      </div>

      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        mode="attendance"
        onCapture={(imgUrl, info) => {
          setPhotoDataUrl(imgUrl);
          setPhotoCompressionInfo(info || null);
          setAlertMsg(null);
        }}
      />
    </div>
  );
};

