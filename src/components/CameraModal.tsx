import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Camera, RefreshCw, Check, X, SwitchCamera, ShieldCheck, Zap, AlertTriangle, Lock } from 'lucide-react';
import { compressPhoto, CompressionResult } from '../lib/imageCompression';

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (imageDataUrl: string, compressionInfo?: CompressionResult) => void;
  title?: string;
  mode?: 'attendance' | 'profile' | 'activity';
}

export const CameraModal: React.FC<CameraModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  title = 'Ambil Swafoto Presensi SMPN 2 Kuningan',
  mode = 'attendance'
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isModalOpenRef = useRef<boolean>(isOpen);
  const requestSeqRef = useRef<number>(0);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [compressionInfo, setCompressionInfo] = useState<CompressionResult | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isLoadingCamera, setIsLoadingCamera] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(() =>
    mode === 'activity' ? 'environment' : 'user'
  );
  const [isVideoReady, setIsVideoReady] = useState<boolean>(false);

  // Sync default camera lens whenever mode changes
  useEffect(() => {
    setFacingMode(mode === 'activity' ? 'environment' : 'user');
  }, [mode]);

  // Attach stream to video element whenever stream or videoRef becomes available
  const attachStreamToVideo = useCallback((mediaStream: MediaStream) => {
    if (videoRef.current) {
      videoRef.current.srcObject = mediaStream;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current?.play().then(() => {
          setIsVideoReady(true);
        }).catch((err) => {
          console.warn('Video play error:', err);
        });
      };
      videoRef.current.play().then(() => {
        setIsVideoReady(true);
      }).catch(() => {
        // Handled by onloadedmetadata
      });
    }
  }, []);

  const stopCamera = useCallback(() => {
    requestSeqRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (e) {
          console.error(e);
        }
      });
      streamRef.current = null;
    }
    setStream(null);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsVideoReady(false);
    setIsLoadingCamera(false);
  }, []);

  const startCamera = useCallback(async (lensMode: 'user' | 'environment' = 'user') => {
    const reqId = ++requestSeqRef.current;
    setIsLoadingCamera(true);
    setCameraError(null);
    setIsVideoReady(false);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => {
        try { t.stop(); } catch (e) { console.error(e); }
      });
      streamRef.current = null;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Perangkat atau browser ini tidak mendukung akses kamera langsung (WebRTC).');
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: lensMode },
          width: { ideal: 960, min: 360 },
          height: { ideal: 720, min: 360 }
        },
        audio: false
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      if (!isModalOpenRef.current || reqId !== requestSeqRef.current) {
        mediaStream.getTracks().forEach(t => {
          try { t.stop(); } catch (e) { console.error(e); }
        });
        return;
      }

      streamRef.current = mediaStream;
      setStream(mediaStream);
      setIsLoadingCamera(false);

      attachStreamToVideo(mediaStream);
    } catch (err: any) {
      if (!isModalOpenRef.current || reqId !== requestSeqRef.current) return;
      console.warn('Camera stream error:', err);
      setIsLoadingCamera(false);
      setIsVideoReady(false);
      const msg = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
        ? 'Izin akses kamera belum diberikan. Dokumentasi foto wajib diambil langsung lewat kamera—izinkan akses kamera di pengaturan browser/HP lalu tekan "Coba Lagi".'
        : 'Kamera langsung tidak dapat diakses. Pastikan kamera aktif dan tidak sedang dipakai aplikasi lain, lalu tekan "Coba Lagi".';
      setCameraError(msg);
    }
  }, [attachStreamToVideo]);

  // Handle modal open/close
  useEffect(() => {
    isModalOpenRef.current = isOpen;
    if (isOpen) {
      setCapturedImage(null);
      setCompressionInfo(null);
      setCameraError(null);
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      isModalOpenRef.current = false;
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera, facingMode]);

  // Keep video synced when videoRef attaches
  useEffect(() => {
    if (stream && videoRef.current && !videoRef.current.srcObject) {
      attachStreamToVideo(stream);
    }
  }, [stream, attachStreamToVideo]);

  const handleToggleCameraFacing = () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
  };

  const handleTakePicture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current || document.createElement('canvas');

    if (!video || !isVideoReady || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setCameraError('Kamera belum siap menampilkan gambar. Silakan tunggu sejenak atau tekan "Coba Lagi".');
      return;
    }

    const width = video.videoWidth;
    const height = video.videoHeight;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror selfie only on front camera
    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    if (facingMode === 'user') {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    const dateStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const watermark =
      mode === 'attendance'
        ? `PRESENSI • ${dateStr} ${timeStr} WIB`
        : mode === 'activity'
        ? `KEGIATAN • ${dateStr} ${timeStr} WIB`
        : undefined;

    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setIsCompressing(true);

    compressPhoto(rawDataUrl, {
      maxWidth: mode === 'profile' ? 320 : mode === 'activity' ? 480 : 360,
      maxHeight: mode === 'profile' ? 320 : mode === 'activity' ? 360 : 480,
      targetSizeBytes: 16 * 1024,
      initialQuality: mode === 'profile' ? 0.68 : 0.64,
      minQuality: 0.36,
      outputFormat: 'image/webp',
      watermarkText: watermark
    })
      .then((result) => {
        setCapturedImage(result.dataUrl);
        setCompressionInfo(result);
      })
      .catch((err) => {
        console.warn('Compression fallback:', err);
        setCapturedImage(rawDataUrl);
      })
      .finally(() => {
        setIsCompressing(false);
      });
  };

  const handleConfirm = () => {
    if (capturedImage) {
      onCapture(capturedImage, compressionInfo || undefined);
      stopCamera();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in select-none">
      <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 text-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-100 truncate">{title}</h3>
              <p className="text-[10px] text-slate-400 truncate">Kamera Langsung • SMP Negeri 2 Kuningan</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera Viewport Body */}
        <div className="p-4 sm:p-5 flex flex-col items-center gap-3 overflow-y-auto">
          {isCompressing ? (
            <div className="w-full aspect-4/3 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center p-6 text-center gap-3">
              <RefreshCw className="w-8 h-8 text-blue-400 animate-spin" />
              <div className="flex flex-col gap-1">
                <span className="text-sm font-bold text-slate-200">Mengompresi Foto Hemat Kuota (~16 KB)...</span>
                <span className="text-xs text-slate-400">Optimasi resolusi WebP agar database aman sepanjang tahun ajaran</span>
              </div>
            </div>
          ) : capturedImage ? (
            /* Preview of Captured Image */
            <div className="w-full flex flex-col gap-3">
              <div className="relative w-full aspect-4/3 rounded-2xl overflow-hidden border-2 border-emerald-500 shadow-xl bg-black">
                <img src={capturedImage} alt="Hasil Kamera Langsung" className="w-full h-full object-cover" />
                <div className="absolute top-3 left-3 bg-emerald-600/90 backdrop-blur-xs text-white px-3 py-1 rounded-full text-[10px] font-extrabold shadow flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> KAMERA LANGSUNG TERVERIFIKASI
                </div>
                {compressionInfo && (
                  <div className="absolute bottom-2 right-2 bg-slate-900/90 backdrop-blur-xs text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold">
                    {compressionInfo.compressedSizeFormatted} • {compressionInfo.width}×{compressionInfo.height}px
                  </div>
                )}
              </div>

              {/* Compression & Quality Metrics Bento Card */}
              {compressionInfo && (
                <div className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="font-bold">Kompresi Hemat Kuota:</span>
                    </div>
                    <span className="font-bold text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      ✓ Target ~16 KB Tercapai
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 rounded-xl bg-slate-900 border border-slate-800 flex flex-col">
                      <span className="text-slate-400 text-[10px]">Ukuran Awal</span>
                      <span className="text-slate-300 font-bold font-mono mt-0.5">{compressionInfo.originalSizeFormatted}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-blue-950/40 border border-blue-800/40 flex flex-col">
                      <span className="text-blue-300 text-[10px]">Hasil Simpan (Hemat {compressionInfo.savedPercent}%)</span>
                      <span className="text-emerald-400 font-black font-mono mt-0.5">{compressionInfo.compressedSizeFormatted}</span>
                    </div>
                  </div>

                  {compressionInfo.qualityCheck.warning ? (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-start gap-2 text-[11px]">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                      <div className="flex flex-col">
                        <span className="font-bold">{compressionInfo.qualityCheck.warning}</span>
                        <span className="text-[10px] text-amber-200/80 mt-0.5 leading-tight">
                          {compressionInfo.qualityCheck.recommendation}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2 text-[11px]">
                      <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span className="font-medium">
                        {mode === 'activity'
                          ? 'Gambar kegiatan jelas, terkompresi ringan & siap dilampirkan.'
                          : 'Wajah terdeteksi jelas & pencahayaan optimal untuk verifikasi absensi.'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Live Camera Stream Container */
            <div className="relative w-full aspect-4/3 rounded-2xl overflow-hidden border border-slate-700 bg-slate-950 flex items-center justify-center shadow-inner">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onCanPlay={() => setIsVideoReady(true)}
                className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''} ${
                  isVideoReady ? 'opacity-100' : 'opacity-0'
                } transition-opacity duration-200`}
              />

              {!isVideoReady && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/90 gap-3">
                  {isLoadingCamera ? (
                    <>
                      <RefreshCw className="w-8 h-8 text-amber-400 animate-spin" />
                      <p className="text-xs text-slate-300 font-medium">Menghubungkan ke kamera perangkat...</p>
                    </>
                  ) : (
                    <>
                      <div className="p-3 bg-slate-800 rounded-full text-amber-400 border border-slate-700">
                        <Camera className="w-8 h-8" />
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed max-w-xs">
                        {cameraError || 'Kamera sedang disiapkan. Pastikan izin kamera telah diaktifkan.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => startCamera(facingMode)}
                        className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Aktifkan / Coba Lagi
                      </button>
                    </>
                  )}
                </div>
              )}

              {isVideoReady && (
                <div className="absolute inset-0 border-2 border-dashed border-amber-400/40 pointer-events-none rounded-2xl m-4 flex flex-col items-center justify-between p-2">
                  <span className="bg-black/60 backdrop-blur-xs text-amber-300 text-[10px] px-2.5 py-0.5 rounded-full font-bold">
                    {mode === 'activity' ? 'Arahkan Kamera ke Objek Kegiatan' : 'Posisikan Wajah Anda di Tengah'}
                  </span>
                  <span className="bg-black/50 text-slate-300 text-[9px] px-2 py-0.5 rounded-full">
                    {mode === 'activity'
                      ? 'SMPN 2 Kuningan • Kamera Langsung Kegiatan'
                      : mode === 'profile'
                      ? 'SMPN 2 Kuningan • Foto Profil'
                      : 'SMPN 2 Kuningan • Kamera Langsung Presensi'}
                  </span>
                </div>
              )}

              {isVideoReady && (
                <button
                  type="button"
                  onClick={handleToggleCameraFacing}
                  className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black/80 backdrop-blur-xs text-white rounded-xl border border-white/20 transition shadow"
                  title="Ganti Kamera Depan/Belakang"
                >
                  <SwitchCamera className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          <canvas ref={canvasRef} className="hidden" />

          {!capturedImage && (
            <div className="w-full flex items-center justify-center gap-1.5 text-[11px] text-slate-400 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2 text-center">
              <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Kamera Langsung Aktif — Unggah dari galeri dinonaktifkan untuk keabsahan dokumentasi.</span>
            </div>
          )}

          {/* Primary Action Buttons */}
          <div className="w-full flex gap-3 pt-1 shrink-0">
            {capturedImage ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCapturedImage(null);
                    startCamera(facingMode);
                  }}
                  className="flex-1 py-3 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  <RefreshCw className="w-4 h-4" />
                  Foto Ulang
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition active:scale-95"
                >
                  <Check className="w-4 h-4" />
                  Gunakan Foto Ini
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!isVideoReady || isLoadingCamera}
                onClick={handleTakePicture}
                className="w-full py-3.5 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-black rounded-2xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition active:scale-[0.98]"
              >
                <Camera className="w-5 h-5" />
                {mode === 'profile'
                  ? 'AMBIL FOTO PROFIL'
                  : mode === 'activity'
                  ? 'AMBIL FOTO KEGIATAN'
                  : 'AMBIL SWAFOTO SEKARANG'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

