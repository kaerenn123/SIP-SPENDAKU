import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  MapPin,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Globe,
  AlertCircle,
  Navigation
} from 'lucide-react';
import { WorkSettings } from '../types';
import { isWithinGeofence } from '../lib/geofence';

interface GPSBadgeProps {
  workSettings: WorkSettings;
  gpsEnabled?: boolean;
  onLocationUpdate?: (
    lat: number | null,
    lon: number | null,
    isInside: boolean,
    distanceMeters: number | null
  ) => void;
}

interface BestFix {
  lat: number;
  lon: number;
  accuracy: number;
  timestamp: number;
}

export const GPSBadge: React.FC<GPSBadgeProps> = ({
  workSettings,
  gpsEnabled = true,
  onLocationUpdate
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefining, setIsRefining] = useState<boolean>(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [isInside, setIsInside] = useState<boolean>(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<number | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const bestFixRef = useRef<BestFix | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const onLocationUpdateRef = useRef(onLocationUpdate);

  useEffect(() => {
    onLocationUpdateRef.current = onLocationUpdate;
  }, [onLocationUpdate]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const stopWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const clearInvalidLocation = useCallback((message: string, code: number | null = null) => {
    if (!isMountedRef.current) return;
    bestFixRef.current = null;
    setUserCoords(null);
    setDistance(null);
    setIsInside(false);
    setAccuracy(null);
    setLoading(false);
    setIsRefining(false);
    setErrorMsg(message);
    setErrorCode(code);
    if (onLocationUpdateRef.current) {
      onLocationUpdateRef.current(null, null, false, null);
    }
  }, []);

  const evaluatePosition = useCallback(
    (lat: number, lon: number, rawAccuracy: number = 15, fromWatch: boolean = false) => {
      if (!isMountedRef.current) return;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

      const accuracyMeters = Number.isFinite(rawAccuracy) && rawAccuracy > 0 ? rawAccuracy : 25;
      const now = Date.now();
      const prevBest = bestFixRef.current;

      // Prevent noisy cell-tower/network jumps from overwriting an accurate GPS lock
      if (fromWatch && prevBest) {
        const ageMs = now - prevBest.timestamp;
        const isCurrentLockSharp = prevBest.accuracy <= 35 && ageMs < 90000;
        const isNewSampleTooCoarse = accuracyMeters > 80 && accuracyMeters > prevBest.accuracy * 2;
        if (isCurrentLockSharp && isNewSampleTooCoarse) {
          return;
        }
        if (ageMs < 20000 && accuracyMeters > prevBest.accuracy * 1.4 && accuracyMeters > 40) {
          return;
        }
      }

      bestFixRef.current = {
        lat,
        lon,
        accuracy: accuracyMeters,
        timestamp: now
      };

      const geoCheck = isWithinGeofence(
        lat,
        lon,
        workSettings.latitude_sekolah,
        workSettings.longitude_sekolah,
        workSettings.radius_meter,
        accuracyMeters
      );

      setUserCoords(prev => (prev && prev.lat === lat && prev.lon === lon ? prev : { lat, lon }));
      setDistance(prev => (prev === geoCheck.distance ? prev : geoCheck.distance));
      setIsInside(prev => (prev === geoCheck.isInside ? prev : geoCheck.isInside));
      const roundedAcc = Math.round(accuracyMeters);
      setAccuracy(prev => (prev === roundedAcc ? prev : roundedAcc));
      setLoading(false);
      setIsRefining(roundedAcc > 70);
      setErrorMsg(null);
      setErrorCode(null);

      if (onLocationUpdateRef.current) {
        onLocationUpdateRef.current(lat, lon, geoCheck.isInside, geoCheck.distance);
      }
    },
    [workSettings.latitude_sekolah, workSettings.longitude_sekolah, workSettings.radius_meter]
  );

  // Start continuous watch only after initial geolocation resolution to avoid double-prompt race in mobile browsers/WebViews
  const ensureWatchStarted = useCallback(() => {
    if (!gpsEnabled || !isMountedRef.current) return;
    if (watchIdRef.current !== null) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    try {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          evaluatePosition(
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.accuracy || 15,
            true
          );
        },
        (err) => {
          console.warn('Watch position warning:', err.message);
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
      );
    } catch (e) {
      console.warn('watchPosition error:', e);
    }
  }, [gpsEnabled, evaluatePosition]);

  // Synchronous geolocation call so browser/WebView honors user tap gestures when triggered manually
  const fetchLocation = useCallback(
    (forceFresh: boolean = false) => {
      if (!gpsEnabled) {
        stopWatch();
        setLoading(false);
        setIsRefining(false);
        setErrorMsg(null);
        setErrorCode(null);
        return;
      }

      if (forceFresh) {
        bestFixRef.current = null;
        stopWatch();
      }

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        clearInvalidLocation(
          'Akses GPS diblokir karena aplikasi tidak dibuka melalui koneksi HTTPS yang aman.',
          1
        );
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        clearInvalidLocation(
          'Perangkat atau aplikasi WebView ini tidak mendukung fitur GPS. Pastikan izin lokasi aplikasi aktif atau hubungi Operator Sekolah.',
          2
        );
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      setErrorCode(null);

      const handleFallbackNetwork = () => {
        navigator.geolocation.getCurrentPosition(
          (fallbackPos) => {
            evaluatePosition(
              fallbackPos.coords.latitude,
              fallbackPos.coords.longitude,
              fallbackPos.coords.accuracy || 65,
              false
            );
            ensureWatchStarted();
          },
          (fallbackErr) => {
            if (fallbackErr.code === 1) {
              clearInvalidLocation(
                'Izin akses lokasi ditolak oleh HP/aplikasi. Buka Pengaturan HP -> Aplikasi -> Izin -> Lokasi, pilih "Izinkan saat aplikasi digunakan" & aktifkan Lokasi Akurat.',
                1
              );
            } else {
              clearInvalidLocation(
                'Lokasi GPS belum terbaca di HP/aplikasi. Pastikan ikon GPS/Lokasi HP sudah menyala (Mode Akurasi Tinggi), lalu tekan "Kunci Lokasi GPS".',
                fallbackErr.code || 2
              );
            }
          },
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 15000 }
        );
      };

      navigator.geolocation.getCurrentPosition(
        (position) => {
          evaluatePosition(
            position.coords.latitude,
            position.coords.longitude,
            position.coords.accuracy || 12,
            false
          );
          ensureWatchStarted();
        },
        (err) => {
          if (err.code === 1) {
            clearInvalidLocation(
              'Izin akses lokasi ditolak oleh HP/aplikasi. Buka Pengaturan HP -> Aplikasi -> Izin -> Lokasi, lalu pilih "Izinkan".',
              1
            );
            return;
          }
          // Fallback to network/Wi-Fi positioning (important inside buildings & Android WebViews)
          handleFallbackNetwork();
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    },
    [gpsEnabled, stopWatch, clearInvalidLocation, evaluatePosition, ensureWatchStarted]
  );

  useEffect(() => {
    if (!gpsEnabled) {
      stopWatch();
      setLoading(false);
      setIsRefining(false);
      setErrorMsg(null);
      setErrorCode(null);
      return;
    }

    fetchLocation(false);

    // Auto-retry when user returns from HP Settings / quick toggle to enable GPS
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const prev = bestFixRef.current;
      const isStale = !prev || Date.now() - prev.timestamp > 25000;
      if (isStale) {
        fetchLocation(false);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      stopWatch();
    };
  }, [gpsEnabled, fetchLocation, stopWatch]);

  if (!gpsEnabled) {
    return (
      <div className="w-full bg-blue-50/90 border border-blue-200 rounded-3xl p-5 text-slate-800 flex flex-col gap-2.5 shadow-sm select-none">
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-2xl bg-blue-100 text-blue-700 border border-blue-200 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                Validasi Radius GPS Dinonaktifkan
              </h4>
              <span className="text-[10px] font-bold bg-blue-600 text-white px-2 py-0.5 rounded-full">
                KEBIJAKAN OPERATOR
              </span>
            </div>
            <p className="text-xs text-blue-900/90 mt-1 leading-relaxed">
              Admin / Operator Sekolah sedang menonaktifkan kewajiban absen GPS. Pegawai dapat langsung melakukan presensi masuk tanpa mengunci radius lokasi sekolah.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-white border border-slate-200/90 rounded-3xl p-5 text-slate-800 flex flex-col gap-3 shadow-sm select-none">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className={`p-3 rounded-2xl shrink-0 ${
              errorMsg
                ? 'bg-rose-50 text-rose-600 border border-rose-200/60'
                : isInside
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/60'
                : 'bg-rose-50 text-rose-600 border border-rose-200/60'
            }`}
          >
            <MapPin className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Lokasi Presisi GPS Resmi
              </h4>
              {accuracy !== null && !errorMsg && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    accuracy <= 25
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : accuracy <= 75
                      ? 'bg-slate-100 text-slate-600'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {accuracy <= 25
                    ? `Presisi ±${accuracy}m`
                    : accuracy <= 75
                    ? `Akurasi ±${accuracy}m`
                    : `Sinyal Kasar ±${accuracy}m`}
                </span>
              )}
            </div>
            <p className="text-sm font-black flex items-start gap-1.5 mt-0.5 break-words">
              {loading && !userCoords ? (
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-semibold">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" /> Mengunci Koordinat Perangkat...
                </span>
              ) : errorMsg ? (
                <span className="text-rose-700 flex items-start gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>GPS Belum Terdeteksi</span>
                </span>
              ) : isInside ? (
                <span className="text-emerald-700 flex items-start gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Area Sekolah SMPN 2 ({distance !== null ? `${distance}m dari pusat` : 'Terverifikasi'})
                  </span>
                </span>
              ) : (
                <span className="text-rose-700 flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    Di Luar Radius ({distance !== null ? `${distance}m` : 'Jauh'} / Max {workSettings.radius_meter}m)
                  </span>
                </span>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchLocation(true)}
          className="p-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition shrink-0 cursor-pointer"
          title="Perbarui & Kalibrasi Ulang Sinyal GPS"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {isRefining && !errorMsg && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-3 py-2 text-[11px] text-amber-900 flex items-center justify-between gap-2">
          <span>
            Sinyal masih menggunakan jaringan/Wi-Fi (±{accuracy}m). Pindah ke area lebih terbuka atau tunggu sebentar agar GPS mengunci presisi.
          </span>
          <button
            type="button"
            onClick={() => fetchLocation(true)}
            className="shrink-0 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg cursor-pointer"
          >
            Kalibrasi
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 text-xs text-rose-900 flex flex-col gap-2.5">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold leading-relaxed">{errorMsg}</span>
              <span className="text-[11px] text-rose-700 leading-relaxed">
                {errorCode === 1
                  ? 'Jika menggunakan aplikasi di HP: buka Setelan HP → Aplikasi → SIP-SPENDAKU → Izin → Lokasi → pilih "Izinkan saat aplikasi digunakan" dan aktifkan "Gunakan lokasi yang tepat / Precise".'
                  : 'Tips HP/Aplikasi: nyalakan Lokasi (GPS) di panel cepat HP, tunggu 3–5 detik di area terbuka/dekat jendela, lalu tekan tombol di bawah.'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchLocation(true)}
            className="w-full sm:w-auto self-start px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5" />
            Aktifkan &amp; Kunci Lokasi GPS
          </button>
        </div>
      )}

      {/* Detail Koordinat & Status */}
      <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5 flex-wrap gap-2">
        <span className="text-[11px]">
          Radius Max: <strong className="text-slate-800">{workSettings.radius_meter}m</strong> ({workSettings.nama_sekolah})
        </span>
        <div className="flex items-center gap-2">
          {userCoords && (
            <span className="font-mono text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md font-semibold">
              {userCoords.lat.toFixed(5)}, {userCoords.lon.toFixed(5)}
            </span>
          )}
          <a
            href={`https://www.google.com/maps?q=${workSettings.latitude_sekolah},${workSettings.longitude_sekolah}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-blue-600 hover:underline font-bold flex items-center gap-0.5"
          >
            <Globe className="w-3 h-3" /> Peta SMPN 2
          </a>
        </div>
      </div>
    </div>
  );
};
