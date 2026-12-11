/**
 * SIP-SPENDAKU — Sistem Informasi Presensi SMPN 2 Kuningan
 * Client-Side Image Compression & Quality Assessment Engine
 * 
 * Objectives:
 * - Target compressed size: ~16 KB (approx 12 KB - 20 KB) for full semester / 1-year Supabase capacity.
 * - Max dimension: 360 x 480 px (portrait) or 480 x 360 px (landscape), aspect-ratio preserved, no upscaling.
 * - WebP encoding (JPEG fallback) with adaptive multi-step quality + resolution scaling.
 * - Image quality checks: brightness and contrast analysis to alert users if a photo is too dark or blurry.
 * - Supabase Storage integration with private buckets and 1-year signed URLs (avoiding DB base64 bloat).
 */

import { getSupabaseClient } from './supabase';

export interface CompressionOptions {
  maxWidth?: number; // default 360 (portrait) or 480 (landscape)
  maxHeight?: number; // default 480 (portrait) or 360 (landscape)
  targetSizeBytes?: number; // default 16 * 1024 (~16 KB)
  initialQuality?: number; // default 0.64 (64%)
  minQuality?: number; // default 0.36 (to protect face & activity details)
  outputFormat?: 'image/jpeg' | 'image/webp';
  watermarkText?: string;
}

export interface QualityCheckResult {
  brightness: number; // 0 (pitch black) to 255 (pure white)
  contrast: number; // standard deviation of luminance
  status: 'good' | 'dark' | 'bright' | 'blurry';
  warning: string | null;
  recommendation: string | null;
}

export interface CompressionResult {
  dataUrl: string;
  blob: Blob;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  originalSizeFormatted: string;
  compressedSizeFormatted: string;
  savedPercent: number;
  width: number;
  height: number;
  qualityUsed: number;
  qualityCheck: QualityCheckResult;
}

export interface StorageUploadResult {
  success: boolean;
  storagePath: string | null;
  fileUrl: string | null;
  fileSize: number;
  message: string;
}

/**
 * Format raw bytes into human readable string (e.g. 16.4 KB, 1.8 MB)
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Loads an image from File, Blob, or base64 DataURL
 */
function loadImage(source: File | Blob | string): Promise<{ img: HTMLImageElement; originalSizeBytes: number }> {
  return new Promise((resolve, reject) => {
    let originalSizeBytes = 0;

    if (typeof source === 'string') {
      if (source.startsWith('data:')) {
        const base64Part = source.split(',')[1] || '';
        originalSizeBytes = Math.round((base64Part.length * 3) / 4);
      } else {
        originalSizeBytes = 20 * 1024;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve({ img, originalSizeBytes });
      img.onerror = () => reject(new Error('Gagal memuat berkas gambar.'));
      img.src = source;
    } else {
      originalSizeBytes = source.size;
      const url = URL.createObjectURL(source);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ img, originalSizeBytes });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Gagal membaca gambar dari perangkat.'));
      };
      img.src = url;
    }
  });
}

/**
 * Analyzes brightness and contrast of the canvas image to verify clarity
 */
function assessImageQuality(ctx: CanvasRenderingContext2D, width: number, height: number): QualityCheckResult {
  try {
    const startX = Math.floor(width * 0.2);
    const startY = Math.floor(height * 0.15);
    const sampleW = Math.max(1, Math.floor(width * 0.6));
    const sampleH = Math.max(1, Math.floor(height * 0.7));

    const imgData = ctx.getImageData(startX, startY, sampleW, sampleH);
    const data = imgData.data;
    let totalLuminance = 0;
    const luminances: number[] = [];

    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      totalLuminance += lum;
      luminances.push(lum);
    }

    const sampleCount = luminances.length || 1;
    const avgBrightness = Math.round(totalLuminance / sampleCount);

    let varianceSum = 0;
    for (let i = 0; i < luminances.length; i++) {
      varianceSum += Math.pow(luminances[i] - avgBrightness, 2);
    }
    const contrast = Math.round(Math.sqrt(varianceSum / sampleCount));

    if (avgBrightness < 45) {
      return {
        brightness: avgBrightness,
        contrast,
        status: 'dark',
        warning: 'Pencahayaan terdeteksi terlalu gelap.',
        recommendation: 'Disarankan mengambil foto ulang di tempat yang lebih terang agar tetap jelas setelah kompresi.'
      };
    }

    if (avgBrightness > 235) {
      return {
        brightness: avgBrightness,
        contrast,
        status: 'bright',
        warning: 'Pencahayaan foto terdeteksi terlalu silau / terang.',
        recommendation: 'Hindari cahaya langsung yang menutupi detail gambar.'
      };
    }

    if (contrast < 16) {
      return {
        brightness: avgBrightness,
        contrast,
        status: 'blurry',
        warning: 'Kontras gambar terdeteksi rendah atau buram.',
        recommendation: 'Pastikan lensa kamera bersih dan pegang perangkat dengan stabil saat memotret.'
      };
    }

    return {
      brightness: avgBrightness,
      contrast,
      status: 'good',
      warning: null,
      recommendation: null
    };
  } catch {
    return {
      brightness: 128,
      contrast: 50,
      status: 'good',
      warning: null,
      recommendation: null
    };
  }
}

function drawFrameToCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  watermarkText?: string
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    throw new Error('Gagal menginisialisasi modul Canvas 2D untuk kompresi foto.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  if (watermarkText) {
    const barH = targetW < 420 ? 28 : 32;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(0, targetH - barH, targetW, barH);
    ctx.fillStyle = '#f59e0b';
    ctx.font = targetW < 420 ? 'bold 10px sans-serif' : 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SMPN 2 KUNINGAN', 10, targetH - barH + 11);
    ctx.fillStyle = '#ffffff';
    ctx.font = targetW < 420 ? '9px sans-serif' : '10px sans-serif';
    ctx.fillText(watermarkText, 10, targetH - 5);
  }

  return { canvas, ctx };
}

function renderCanvasBlob(
  canvas: HTMLCanvasElement,
  preferredFormat: 'image/jpeg' | 'image/webp',
  quality: number
): Promise<Blob> {
  const encode = (mime: 'image/jpeg' | 'image/webp'): Promise<Blob> =>
    new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            const dataUrl = canvas.toDataURL(mime, quality);
            const actualMime = dataUrl.slice(5, dataUrl.indexOf(';')) || mime;
            const byteString = atob(dataUrl.split(',')[1]);
            const ab = new ArrayBuffer(byteString.length);
            const ia = new Uint8Array(ab);
            for (let i = 0; i < byteString.length; i++) {
              ia[i] = byteString.charCodeAt(i);
            }
            resolve(new Blob([ab], { type: actualMime }));
          }
        },
        mime,
        quality
      );
    });

  return encode(preferredFormat).then((blob) => {
    // Some legacy engines return PNG when WebP encoding is unavailable
    if (preferredFormat === 'image/webp' && blob.type !== 'image/webp') {
      return encode('image/jpeg');
    }
    return blob;
  });
}

/**
 * Main high-efficiency compression engine:
 * Downscales image within 360x480 (portrait) or 480x360 (landscape)
 * Encodes to WebP (with JPEG fallback) and adapts quality + scale to target ~15–18 KB.
 */
export async function compressPhoto(
  source: File | Blob | string,
  options: CompressionOptions = {}
): Promise<CompressionResult> {
  const {
    maxWidth = 360,
    maxHeight = 480,
    targetSizeBytes = 16 * 1024, // ~16 KB target (safe for 1 semester - 1 year)
    initialQuality = 0.64,
    minQuality = 0.36,
    outputFormat = 'image/webp',
    watermarkText
  } = options;

  const { img, originalSizeBytes } = await loadImage(source);

  const origWidth = img.naturalWidth || img.width;
  const origHeight = img.naturalHeight || img.height;

  const isPortrait = origHeight >= origWidth;
  const maxW = isPortrait ? maxWidth : maxHeight;
  const maxH = isPortrait ? maxHeight : maxWidth;

  let targetW = origWidth;
  let targetH = origHeight;

  if (origWidth > maxW || origHeight > maxH) {
    const ratio = Math.min(maxW / origWidth, maxH / origHeight);
    targetW = Math.max(1, Math.round(origWidth * ratio));
    targetH = Math.max(1, Math.round(origHeight * ratio));
  }

  let { canvas, ctx } = drawFrameToCanvas(img, targetW, targetH, watermarkText);
  const qualityCheck = assessImageQuality(ctx, targetW, targetH);

  let currentQuality = initialQuality;
  let currentBlob = await renderCanvasBlob(canvas, outputFormat, currentQuality);

  const maxAcceptableBytes = Math.round(targetSizeBytes * 1.18); // ~18.9 KB
  let iteration = 0;

  while (currentBlob.size > maxAcceptableBytes && currentQuality > minQuality && iteration < 5) {
    iteration++;
    const overshootRatio = currentBlob.size / targetSizeBytes;
    const step = overshootRatio > 1.8 ? 0.1 : overshootRatio > 1.3 ? 0.07 : 0.05;
    currentQuality = Math.max(minQuality, parseFloat((currentQuality - step).toFixed(2)));
    currentBlob = await renderCanvasBlob(canvas, outputFormat, currentQuality);
  }

  // Secondary gentle resolution scale-down if noisy scene still exceeds ~21.6 KB
  const hardCeilingBytes = Math.round(targetSizeBytes * 1.35);
  if (currentBlob.size > hardCeilingBytes && targetW > 260 && targetH > 260) {
    const downW = Math.max(240, Math.round(targetW * 0.8));
    const downH = Math.max(240, Math.round(targetH * 0.8));
    const scaled = drawFrameToCanvas(img, downW, downH, watermarkText);
    const scaledBlob = await renderCanvasBlob(scaled.canvas, outputFormat, Math.max(minQuality, 0.48));
    if (scaledBlob.size < currentBlob.size) {
      canvas = scaled.canvas;
      ctx = scaled.ctx;
      targetW = downW;
      targetH = downH;
      currentQuality = Math.max(minQuality, 0.48);
      currentBlob = scaledBlob;
    }
  }

  const finalDataUrl = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.readAsDataURL(currentBlob);
  });

  const compressedSizeBytes = currentBlob.size;
  const originalSizeCalc = originalSizeBytes > 0 ? originalSizeBytes : compressedSizeBytes;
  const savedPercent =
    originalSizeCalc > compressedSizeBytes
      ? Math.round(((originalSizeCalc - compressedSizeBytes) / originalSizeCalc) * 100)
      : 0;

  return {
    dataUrl: finalDataUrl,
    blob: currentBlob,
    originalSizeBytes: originalSizeCalc,
    compressedSizeBytes,
    originalSizeFormatted: formatBytes(originalSizeCalc),
    compressedSizeFormatted: formatBytes(compressedSizeBytes),
    savedPercent,
    width: targetW,
    height: targetH,
    qualityUsed: Math.round(currentQuality * 100),
    qualityCheck
  };
}

/**
 * Uploads compressed photo Blob to Supabase Storage private bucket
 * Buckets: 'attendance-photos' (absensi) or 'activity-photos' (laporan kegiatan)
 */
export async function uploadToSupabaseStorage(
  blobOrDataUrl: Blob | string,
  bucketName: 'attendance-photos' | 'activity-photos',
  fileName: string
): Promise<StorageUploadResult> {
  const client = getSupabaseClient();

  if (!client) {
    return {
      success: false,
      storagePath: null,
      fileUrl: null,
      fileSize: typeof blobOrDataUrl === 'string' ? blobOrDataUrl.length : blobOrDataUrl.size,
      message: 'Supabase Storage belum terkonfigurasi. Menggunakan penyimpanan terkompresi lokal.'
    };
  }

  try {
    let uploadBlob: Blob;
    if (typeof blobOrDataUrl === 'string') {
      const response = await fetch(blobOrDataUrl);
      uploadBlob = await response.blob();
    } else {
      uploadBlob = blobOrDataUrl;
    }

    const mime = uploadBlob.type || 'image/webp';
    const ext = mime === 'image/webp' ? 'webp' : 'jpg';
    const baseName = fileName.replace(/\.(jpg|jpeg|png|webp)$/i, '');
    const normalizedFileName = `${baseName}.${ext}`.replace(/[^a-zA-Z0-9._-]/g, '_');

    const datePrefix = new Date().toISOString().slice(0, 7); // YYYY-MM
    const safePath = `${datePrefix}/${normalizedFileName}`;

    const { data, error } = await client.storage
      .from(bucketName)
      .upload(safePath, uploadBlob, {
        contentType: mime,
        upsert: true
      });

    if (error) {
      console.warn(`Supabase storage upload error (${bucketName}):`, error.message);
      return {
        success: false,
        storagePath: null,
        fileUrl: null,
        fileSize: uploadBlob.size,
        message: `Gagal upload ke Supabase Storage (${error.message}). Menggunakan penyimpanan cadangan.`
      };
    }

    // 1-year signed URL so archived photos stay viewable across the full academic year
    let fileUrl: string | null = null;
    try {
      const { data: signedData, error: signError } = await client.storage
        .from(bucketName)
        .createSignedUrl(safePath, 86400 * 365);

      if (!signError && signedData?.signedUrl) {
        fileUrl = signedData.signedUrl;
      }
    } catch (signEx) {
      console.warn('Signed URL generation notice:', signEx);
    }

    return {
      success: true,
      storagePath: data?.path || safePath,
      fileUrl,
      fileSize: uploadBlob.size,
      message: `Berhasil diunggah ke Supabase Storage (${formatBytes(uploadBlob.size)})`
    };
  } catch (err: any) {
    console.warn('Storage upload exception:', err);
    return {
      success: false,
      storagePath: null,
      fileUrl: null,
      fileSize: 0,
      message: err?.message || 'Terjadi kendala saat mengunggah foto ke Supabase.'
    };
  }
}
