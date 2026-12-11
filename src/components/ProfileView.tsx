import React, { useState, useRef, useEffect } from 'react';
import {
  User,
  Key,
  CheckCircle2,
  Save,
  Eye,
  EyeOff,
  AlertCircle,
  Lock,
  Camera,
  Image as ImageIcon,
  RotateCcw,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { Profile, WorkSettings } from '../types';
import { getProfileAvatar, hasCustomProfilePhoto, normalizeProfilePhoto } from '../lib/defaultAvatar';
import { compressPhoto, CompressionResult } from '../lib/imageCompression';
import { CameraModal } from './CameraModal';

interface ProfileViewProps {
  currentUser: Profile;
  workSettings: WorkSettings;
  onUpdateProfile: (updated: Profile) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  onUpdateProfile
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [phone, setPhone] = useState<string>(currentUser.nomor_telepon || '');
  const [emailPribadi, setEmailPribadi] = useState<string>(currentUser.email_pribadi || '');
  const [fotoUrl, setFotoUrl] = useState<string>(normalizeProfilePhoto(currentUser.foto));

  // Photo Upload / Camera State
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState<boolean>(false);
  const [photoCompressionInfo, setPhotoCompressionInfo] = useState<CompressionResult | null>(null);
  const [photoErrorMsg, setPhotoErrorMsg] = useState<string | null>(null);

  // Password State
  const [oldPassword, setOldPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showOldPass, setShowOldPass] = useState<boolean>(false);
  const [showNewPass, setShowNewPass] = useState<boolean>(false);

  const [profileSuccessMsg, setProfileSuccessMsg] = useState<string | null>(null);
  const [passSuccessMsg, setPassSuccessMsg] = useState<string | null>(null);
  const [passErrorMsg, setPassErrorMsg] = useState<string | null>(null);

  // Keep local form state synced if currentUser updates from external sync
  useEffect(() => {
    setPhone(currentUser.nomor_telepon || '');
    setEmailPribadi(currentUser.email_pribadi || '');
    setFotoUrl(normalizeProfilePhoto(currentUser.foto));
  }, [currentUser.id, currentUser.user_id, currentUser.foto, currentUser.nomor_telepon, currentUser.email_pribadi]);

  const applyAndSaveProfilePhoto = (newPhotoDataUrl: string, info?: CompressionResult) => {
    const cleanFoto = normalizeProfilePhoto(newPhotoDataUrl);
    setFotoUrl(cleanFoto);
    setPhotoCompressionInfo(info || null);
    setPhotoErrorMsg(null);

    onUpdateProfile({
      ...currentUser,
      nomor_telepon: phone,
      email_pribadi: emailPribadi.trim(),
      foto: cleanFoto
    });

    setProfileSuccessMsg(
      cleanFoto
        ? 'Foto profil berhasil diperbarui dan tersimpan permanen di sistem!'
        : 'Foto profil dikembalikan ke tampilan default bawaan sistem.'
    );
    setTimeout(() => setProfileSuccessMsg(null), 4000);
  };

  const handleGalleryOrNativeFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setPhotoErrorMsg('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }

    setIsProcessingPhoto(true);
    setPhotoErrorMsg(null);
    try {
      const result = await compressPhoto(file, {
        maxWidth: 320,
        maxHeight: 320,
        targetSizeBytes: 16 * 1024,
        initialQuality: 0.68,
        outputFormat: 'image/webp'
      });
      applyAndSaveProfilePhoto(result.dataUrl, result);
    } catch (err: any) {
      setPhotoErrorMsg(err?.message || 'Gagal memproses foto profil dari perangkat. Silakan coba foto lain.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleCameraCaptured = (imageDataUrl: string, compressionInfo?: CompressionResult) => {
    applyAndSaveProfilePhoto(imageDataUrl, compressionInfo);
  };

  const handleResetToDefaultPhoto = () => {
    applyAndSaveProfilePhoto('');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      ...currentUser,
      nomor_telepon: phone,
      email_pribadi: emailPribadi.trim(),
      foto: normalizeProfilePhoto(fotoUrl)
    });
    setProfileSuccessMsg('Data profil dan email pemulihan berhasil disimpan!');
    setTimeout(() => setProfileSuccessMsg(null), 3500);
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPassErrorMsg(null);
    setPassSuccessMsg(null);

    const currentActualPass = currentUser.password || '123456';

    if (oldPassword !== currentActualPass) {
      setPassErrorMsg('Kata sandi lama yang Anda masukkan tidak sesuai.');
      return;
    }

    if (newPassword.length < 4) {
      setPassErrorMsg('Kata sandi baru minimal harus memiliki 4 karakter.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPassErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    onUpdateProfile({
      ...currentUser,
      password: newPassword
    });

    setPassSuccessMsg('Kata sandi Anda berhasil diperbarui! Gunakan sandi baru ini saat masuk berikutnya.');
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setTimeout(() => setPassSuccessMsg(null), 5000);
  };

  const isCustomPhoto = hasCustomProfilePhoto(fotoUrl);

  return (
    <div className="flex flex-col gap-5 max-w-3xl mx-auto pb-10 animate-in fade-in text-slate-800">
      {/* Title Header Bento Card */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-3xl p-6 text-white shadow-md flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <span className="text-[10px] text-blue-400 font-bold uppercase tracking-widest bg-blue-500/20 px-2.5 py-0.5 rounded-full border border-blue-500/30">
            PROFIL & KEAMANAN
          </span>
          <h2 className="text-xl font-black text-white mt-2">Profil Pegawai & Pengaturan Sandi</h2>
          <p className="text-xs text-slate-300 mt-0.5">SMP Negeri 2 Kuningan</p>
        </div>
        <div className="p-3 bg-blue-600/30 border border-blue-500/40 text-blue-400 rounded-2xl shrink-0">
          <User className="w-6 h-6" />
        </div>
      </div>

      {profileSuccessMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-semibold">{profileSuccessMsg}</span>
        </div>
      )}

      {photoErrorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-2xl flex items-center gap-2.5 animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span className="font-semibold">{photoErrorMsg}</span>
        </div>
      )}

      {/* User Hero Bento Card + Interactive Profile Photo Controls */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative shrink-0">
            <img
              src={getProfileAvatar(fotoUrl)}
              alt={currentUser.nama}
              className="w-24 h-24 rounded-full object-cover border-2 border-blue-500 shadow-sm ring-4 ring-slate-100 bg-[#DFE5E7]"
            />
            <button
              type="button"
              onClick={() => setIsCameraOpen(true)}
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white border-2 border-white shadow flex items-center justify-center transition"
              title="Ubah Foto Profil"
            >
              <Camera className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-1 flex-1 min-w-0 w-full">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
              <span
                className={`text-[10px] font-bold px-3 py-0.5 rounded-full uppercase tracking-wide border ${
                  currentUser.role === 'admin'
                    ? 'bg-blue-100 text-blue-800 border-blue-200'
                    : currentUser.role === 'guru'
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : currentUser.role === 'kepala_sekolah'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                }`}
              >
                {currentUser.role === 'admin'
                  ? 'Admin'
                  : currentUser.role === 'guru'
                  ? 'Guru (Pendidik)'
                  : currentUser.role === 'kepala_sekolah'
                  ? 'Kepala Sekolah'
                  : 'Tenaga Administrasi (TU)'}
              </span>
              <span className="text-[10px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                {isCustomPhoto ? 'Foto Profil Kustom' : 'Foto Profil Default'}
              </span>
            </div>
            <h3 className="text-xl font-black text-slate-900 mt-1 break-words w-full">{currentUser.nama}</h3>
            <p className="text-xs text-slate-500 font-mono break-all">NIP / NUPTK: {currentUser.nip || 'Belum diisi'}</p>
            <p className="text-xs text-slate-700 font-bold">{currentUser.jabatan}</p>
          </div>
        </div>

        {/* Photo Picker Actions (Gallery + Camera + Reset Default) */}
        <div className="pt-4 border-t border-slate-100 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">Ganti Foto Profil (Tersimpan Permanen):</span>
            {isProcessingPhoto && (
              <span className="text-[11px] text-blue-600 font-semibold flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Memproses foto...
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isProcessingPhoto}
              onClick={() => galleryInputRef.current?.click()}
              className="flex-1 min-w-[130px] py-2.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              Pilih dari Galeri HP
            </button>

            <button
              type="button"
              disabled={isProcessingPhoto}
              onClick={() => setIsCameraOpen(true)}
              className="flex-1 min-w-[130px] py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <Camera className="w-4 h-4 shrink-0 text-blue-400" />
              Ambil Foto Kamera
            </button>

            {isCustomPhoto && (
              <button
                type="button"
                disabled={isProcessingPhoto}
                onClick={handleResetToDefaultPhoto}
                className="py-2.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                title="Kembalikan ke siluet default bawaan sistem"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                Gunakan Default
              </button>
            )}
          </div>

          {/* Hidden File Inputs */}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleGalleryOrNativeFileChange}
            className="hidden"
          />
          <input
            ref={nativeCameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleGalleryOrNativeFileChange}
            className="hidden"
          />

          {photoCompressionInfo && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-[11px] flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                <span>
                  Ukuran asli: <strong className="font-mono text-slate-800">{photoCompressionInfo.originalSizeFormatted}</strong> •
                  Setelah optimasi: <strong className="font-mono text-emerald-700">{photoCompressionInfo.compressedSizeFormatted}</strong>
                </span>
                <span className="text-emerald-700 font-bold">✓ Siap & Tersimpan</span>
              </div>
              {photoCompressionInfo.qualityCheck.warning && (
                <div className="flex items-start gap-1.5 text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {photoCompressionInfo.qualityCheck.warning} {photoCompressionInfo.qualityCheck.recommendation}
                  </span>
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            Foto yang dipilih akan otomatis disimpan dan langsung diperbarui pada seluruh halaman sistem, serta tetap tersimpan saat Anda keluar dan masuk kembali.
          </p>
        </div>
      </div>

      {/* Edit Profile Form Bento Card */}
      <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-3.5 text-xs">
        <h3 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
          <User className="w-4 h-4 text-blue-600" /> Informasi Akun & Kontak
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-slate-700 font-bold block mb-1">Email Sekolah (Kedinasan):</label>
            <input
              type="text"
              disabled
              value={currentUser.email || '-'}
              className="w-full bg-slate-100 border border-slate-200 rounded-2xl p-3 text-slate-500 cursor-not-allowed font-mono"
            />
          </div>

          <div>
            <label className="text-slate-700 font-bold block mb-1">
              Email Pribadi (Opsional):
            </label>
            <input
              type="email"
              placeholder="contoh: nama.anda@gmail.com"
              value={emailPribadi}
              onChange={(e) => setEmailPribadi(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-medium"
            />
            <span className="text-[10px] text-slate-400 mt-1 block">
              *Kontak email pribadi pegawai. Jika lupa sandi, ajukan permohonan reset untuk disetujui Admin / Operator Sekolah.
            </span>
          </div>
        </div>

        <div>
          <label className="text-slate-700 font-bold block mb-1">Nomor WhatsApp / Telepon:</label>
          <input
            type="text"
            placeholder="contoh: 081234567890"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-mono font-medium"
          />
        </div>

        <button
          type="submit"
          className="mt-2 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-md shadow-blue-200 transition"
        >
          <Save className="w-4 h-4" /> Simpan Perubahan Profil
        </button>
      </form>

      {/* Password Change Form Bento Card */}
      <form onSubmit={handleChangePassword} className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-blue-600" /> Ganti Kata Sandi (Password)
          </h3>
          <span className="text-[10px] text-slate-400 font-mono">Keamanan Akun Guru & Staf</span>
        </div>

        {passSuccessMsg && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{passSuccessMsg}</span>
          </div>
        )}

        {passErrorMsg && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl flex items-center gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{passErrorMsg}</span>
          </div>
        )}

        <div>
          <label className="text-slate-700 font-bold block mb-1">Kata Sandi Saat Ini:</label>
          <div className="relative flex items-center">
            <input
              type={showOldPass ? 'text' : 'password'}
              required
              placeholder="Masukkan sandi lama atau sandi bawaan"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 pr-10 text-slate-800 outline-none font-mono"
            />
            <button
              type="button"
              onClick={() => setShowOldPass(!showOldPass)}
              className="absolute right-3 text-slate-400 hover:text-slate-600"
            >
              {showOldPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-slate-700 font-bold block mb-1">Kata Sandi Baru:</label>
            <div className="relative flex items-center">
              <input
                type={showNewPass ? 'text' : 'password'}
                required
                placeholder="Minimal 4 karakter"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 pr-10 text-slate-800 outline-none font-mono"
              />
              <button
                type="button"
                onClick={() => setShowNewPass(!showNewPass)}
                className="absolute right-3 text-slate-400 hover:text-slate-600"
              >
                {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="text-slate-700 font-bold block mb-1">Ulangi Sandi Baru:</label>
            <input
              type="password"
              required
              placeholder="Ketik ulang kata sandi baru"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-mono"
            />
          </div>
        </div>

        <button
          type="submit"
          className="mt-1 py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-2xl flex items-center justify-center gap-2 transition"
        >
          <Key className="w-4 h-4 text-blue-400" /> Perbarui Kata Sandi Saya
        </button>
      </form>

      {/* Camera Modal for Profile Photo */}
      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={handleCameraCaptured}
        title="Ambil Foto Profil Pegawai"
        mode="profile"
      />
    </div>
  );
};
