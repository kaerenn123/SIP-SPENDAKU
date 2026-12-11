import React, { useState } from 'react';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  Key,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Send,
  Phone,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';
import { Profile, PasswordResetRequest } from '../types';
import { getProfileAvatar } from '../lib/defaultAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  profiles: Profile[];
  onLoginSuccess: (user: Profile) => void;
  onRequestTUReset?: (req: Omit<PasswordResetRequest, 'id' | 'created_at'>) => void;
  pendingResetRequests?: PasswordResetRequest[];
}

type ForgotStep = 'tu_form' | 'tu_success';

export const LoginScreen: React.FC<LoginScreenProps> = ({
  profiles,
  onLoginSuccess,
  onRequestTUReset,
  pendingResetRequests = []
}) => {
  const [emailOrNip, setEmailOrNip] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Forgot Password Modal State (Official Admin/TU Verification Only)
  const [showForgotModal, setShowForgotModal] = useState<boolean>(false);
  const [forgotStep, setForgotStep] = useState<ForgotStep>('tu_form');
  const [targetUser, setTargetUser] = useState<Profile | null>(null);

  const [nipInput, setNipInput] = useState<string>('');
  const [tuReason, setTuReason] = useState<string>('Lupa kata sandi akun presensi');
  const [tuPhone, setTuPhone] = useState<string>('');
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [createdTicketId, setCreatedTicketId] = useState<string>('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const query = emailOrNip.trim().toLowerCase();
    if (!query) {
      setErrorMsg('Masukkan NIP atau Email Guru / Tenaga Kependidikan terlebih dahulu.');
      return;
    }

    if (!password) {
      setErrorMsg('Masukkan kata sandi akun Anda.');
      return;
    }

    const cleanQuery = query.replace(/\s+/g, '');
    const foundUser = profiles.find(
      (p) =>
        (p.email && p.email.toLowerCase() === query) ||
        (p.email_pribadi && p.email_pribadi.toLowerCase() === query) ||
        (p.nip && p.nip.replace(/\s+/g, '').toLowerCase() === cleanQuery) ||
        (p.user_id && p.user_id.toLowerCase() === query) ||
        p.nama.trim().toLowerCase() === query
    );

    if (!foundUser) {
      setErrorMsg('Akun tidak ditemukan. Pastikan NIP, Email, atau Nama Pegawai yang Anda masukkan sudah terdaftar.');
      return;
    }

    if (foundUser.status_aktif === false) {
      setErrorMsg(`Akun ${foundUser.nama} sedang dinonaktifkan. Hubungi Admin atau Petugas TU sekolah.`);
      return;
    }

    if (!foundUser.password) {
      setErrorMsg(`Akun ${foundUser.nama} baru berupa data profil dan belum memiliki kredensial login. Hubungi Admin untuk mengaktifkan kata sandi.`);
      return;
    }

    if (password !== foundUser.password) {
      setErrorMsg(`Kata sandi untuk ${foundUser.nama} tidak sesuai. Silakan gunakan menu 'Lupa sandi?'.`);
      return;
    }

    onLoginSuccess(foundUser);
  };

  const findProfileByQuery = (val: string): Profile | undefined => {
    const raw = val.trim().toLowerCase();
    if (!raw) return undefined;
    const clean = raw.replace(/\s+/g, '');
    return profiles.find(
      (p) =>
        (p.nip && p.nip.replace(/\s+/g, '').toLowerCase() === clean) ||
        (p.email && p.email.toLowerCase() === raw) ||
        (p.email_pribadi && p.email_pribadi.toLowerCase() === raw) ||
        p.nama.trim().toLowerCase() === raw
    );
  };

  const findExistingPendingTicket = (user: Profile | null): PasswordResetRequest | undefined => {
    if (!user) return undefined;
    const cleanNip = (user.nip || '').replace(/\s+/g, '').toLowerCase();
    return pendingResetRequests.find(
      (r) =>
        r.status === 'Menunggu Konfirmasi TU' &&
        (r.user_id === user.user_id ||
          r.user_id === user.id ||
          (cleanNip && (r.user_nip || '').replace(/\s+/g, '').toLowerCase() === cleanNip))
    );
  };

  const openForgotModal = () => {
    setShowForgotModal(true);
    setForgotStep('tu_form');
    setForgotError(null);
    setNipInput(emailOrNip);
    const matched = emailOrNip ? findProfileByQuery(emailOrNip) : undefined;
    setTargetUser(matched || null);
    setTuPhone(matched?.nomor_telepon || '');
    setTuReason('Lupa kata sandi akun presensi');
  };

  const handleSubmitTURequest = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);

    const found = findProfileByQuery(nipInput);
    if (!found) {
      setForgotError('NIP, Email, atau Nama Pegawai tidak ditemukan di data kepegawaian SMP Negeri 2 Kuningan.');
      return;
    }

    if (found.status_aktif === false) {
      setForgotError(`Akun ${found.nama} berstatus nonaktif. Silakan hubungi Admin / Operator Sekolah secara langsung.`);
      return;
    }

    const existingPending = findExistingPendingTicket(found);
    if (existingPending) {
      setCreatedTicketId(existingPending.id.toUpperCase());
      setTargetUser(found);
      setForgotStep('tu_success');
      return;
    }

    const ticketId = `RST-${Date.now().toString().slice(-5)}`;
    setCreatedTicketId(ticketId);
    setTargetUser(found);

    if (onRequestTUReset) {
      onRequestTUReset({
        user_id: found.user_id,
        user_nip: found.nip,
        user_nama: found.nama,
        user_email: found.email_pribadi || found.email,
        user_role: found.role,
        user_jabatan: found.jabatan,
        user_phone: tuPhone || found.nomor_telepon || '',
        metode: 'konfirmasi_tu',
        status: 'Menunggu Konfirmasi TU',
        alasan: tuReason || 'Lupa kata sandi akun presensi'
      });
    }

    setForgotStep('tu_success');
  };

  const existingPendingForTarget = findExistingPendingTicket(targetUser);

  const tuWhatsAppNumber = '6281344556677';
  const generateWaLink = () => {
    if (!targetUser) return '#';
    const text = encodeURIComponent(
      `Halo Admin / Operator SMPN 2 Kuningan,\n\nSaya ingin mengajukan konfirmasi reset kata sandi akun presensi SIP-SPENDAKU.\n\n*Data Pegawai:*\n- Nama: ${targetUser.nama}\n- NIP: ${targetUser.nip || '-'}\n- Jabatan: ${targetUser.jabatan}\n- No. Tiket: #${createdTicketId}\n- Alasan: ${tuReason}\n\nMohon bantuannya untuk memverifikasi dan menyetujui reset sandi akun saya. Terima kasih.`
    );
    return `https://wa.me/${tuWhatsAppNumber}?text=${text}`;
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 flex flex-col justify-center items-center p-3.5 sm:p-4 relative overflow-hidden">
      <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-8 shadow-sm z-10 flex flex-col gap-5">
        {/* School Logo & Title */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-2xl bg-white p-1.5 shadow-md flex items-center justify-center border border-slate-200 overflow-hidden">
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-11-20_at_09.59.44_4ce769d9.jpeg"
              alt="Logo SMP Negeri 2 Kuningan"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-wide">SIP-SPENDAKU</h1>
            <p className="text-xs sm:text-sm text-blue-600 font-bold tracking-wide mt-0.5">Sistem Informasi Presensi SMPN 2 Kuningan</p>
            <p className="text-xs text-slate-500 mt-1">Aplikasi Presensi &amp; Kinerja Guru &amp; Tenaga Kependidikan</p>
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm p-3.5 rounded-2xl flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <label className="text-xs sm:text-sm font-bold text-slate-700">NIP, Email, atau Nama Pegawai</label>
              <span className="text-[11px] text-slate-400 font-mono">Contoh: 19780516...</span>
            </div>
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                required
                placeholder="Masukkan NIP, Email, atau Nama Lengkap"
                value={emailOrNip}
                onChange={(e) => setEmailOrNip(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl pl-10 pr-4 py-3.5 text-sm text-slate-800 placeholder-slate-400 outline-none transition font-medium"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <label className="text-xs sm:text-sm font-bold text-slate-700">Kata Sandi (Password)</label>
              <button
                type="button"
                onClick={openForgotModal}
                className="text-xs text-blue-600 hover:text-blue-700 transition font-bold underline decoration-blue-300 underline-offset-2 cursor-pointer"
              >
                Lupa sandi?
              </button>
            </div>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="Masukkan kata sandi Anda"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl pl-10 pr-11 py-3.5 text-sm text-slate-800 placeholder-slate-400 outline-none transition font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 p-1 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                title={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full mt-1 py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 shadow-md shadow-blue-200 transition active:scale-[0.99] cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            MASUK KE SISTEM PRESENSI
          </button>
          <PWAInstallButton variant="login" />
        </form>

        <div className="text-center text-xs text-slate-400 border-t border-slate-100 pt-3">
          &copy; 2026 SMP Negeri 2 Kuningan • Presensi Berbasis GPS &amp; Kamera
        </div>
      </div>

      {/* ========================================================================= */}
      {/* OFFICIAL FORGOT PASSWORD MODAL (ADMIN / TU VERIFICATION ONLY)             */}
      {/* ========================================================================= */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 text-slate-800 shadow-2xl flex flex-col gap-4 my-auto max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5 text-purple-700">
                <div className="p-2 bg-purple-50 border border-purple-200 rounded-xl">
                  <Key className="w-5 h-5 text-purple-700" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Permohonan Reset Kata Sandi</h3>
                  <p className="text-[11px] text-slate-500">Verifikasi Resmi Admin / Operator Sekolah</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-sm px-2 py-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {forgotError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs p-3 rounded-2xl flex items-center gap-2 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{forgotError}</span>
              </div>
            )}

            {forgotStep === 'tu_form' && (
              <form onSubmit={handleSubmitTURequest} className="flex flex-col gap-3.5 text-xs">
                <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-3 text-[11px] text-blue-900 flex items-start gap-2 leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    Demi keamanan akun resmi sekolah, pemulihan kata sandi hanya diproses melalui verifikasi <strong>Admin / Operator SMPN 2 Kuningan</strong>.
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-bold text-slate-700">NIP, Email, atau Nama Pegawai:</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: 19820320 200801 2 015"
                    value={nipInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNipInput(val);
                      const matched = findProfileByQuery(val);
                      setTargetUser(matched || null);
                      if (matched?.nomor_telepon && !tuPhone) {
                        setTuPhone(matched.nomor_telepon);
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-purple-500 rounded-2xl px-3.5 py-2.5 text-xs text-slate-800 outline-none font-mono"
                  />
                </div>

                {targetUser && (
                  <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-2xl flex items-center gap-3 animate-in fade-in">
                    <img
                      src={getProfileAvatar(targetUser.foto)}
                      alt={targetUser.nama}
                      className="w-10 h-10 rounded-xl object-cover border border-purple-300 shrink-0 bg-[#DFE5E7]"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-slate-900 truncate">{targetUser.nama}</p>
                      <p className="text-[11px] text-slate-500 font-mono truncate">NIP: {targetUser.nip || '-'}</p>
                      <p className="text-[10px] text-purple-700 font-semibold">{targetUser.jabatan}</p>
                    </div>
                  </div>
                )}

                {existingPendingForTarget && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-[11px] text-amber-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Akun ini sudah memiliki pengajuan reset aktif (<strong className="font-mono">#{existingPendingForTarget.id.toUpperCase()}</strong>) yang sedang menunggu persetujuan Admin Sekolah.
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <label className="font-bold text-slate-700">Nomor WhatsApp Anda (Untuk Konfirmasi):</label>
                  <input
                    type="text"
                    placeholder="Contoh: 081234567890"
                    value={tuPhone}
                    onChange={(e) => setTuPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-purple-500 rounded-2xl px-3.5 py-2.5 text-xs text-slate-800 outline-none font-mono"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-bold text-slate-700">Alasan Permohonan Reset:</label>
                  <textarea
                    rows={2}
                    required
                    placeholder="Contoh: Lupa kata sandi setelah ganti HP / tidak bisa login"
                    value={tuReason}
                    onChange={(e) => setTuReason(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-purple-500 rounded-2xl px-3.5 py-2 text-xs text-slate-800 outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="py-2.5 px-4 bg-slate-100 text-slate-700 rounded-2xl text-xs font-bold hover:bg-slate-200 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl text-xs font-bold shadow-md shadow-purple-200 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Kirim Pengajuan ke Admin Sekolah
                  </button>
                </div>
              </form>
            )}

            {forgotStep === 'tu_success' && (
              <div className="flex flex-col gap-3.5 text-xs animate-in zoom-in-95">
                <div className="bg-purple-50 border border-purple-200 text-purple-900 p-4 rounded-2xl flex flex-col gap-2">
                  <div className="flex items-center gap-2 font-bold text-sm text-purple-950">
                    <CheckCircle2 className="w-5 h-5 text-purple-600" /> Pengajuan Tiket Berhasil Dibuat
                  </div>
                  <p className="text-purple-800 leading-relaxed">
                    Tiket permohonan reset sandi untuk <strong>{targetUser?.nama}</strong> telah terkirim ke dashboard Admin / Operator Sekolah.
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-purple-200 p-2.5 rounded-xl font-mono text-[11px] text-slate-800 mt-1">
                    <span>Nomor Tiket:</span>
                    <span className="font-bold text-purple-700">#{createdTicketId}</span>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl flex flex-col gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-600" /> Konfirmasi Cepat ke WhatsApp Admin:
                  </span>
                  <p className="text-[11px] text-slate-600">
                    Anda juga dapat langsung menghubungi Admin / Operator Sekolah via WhatsApp dengan pesan otomatis yang telah disiapkan:
                  </p>
                  <a
                    href={generateWaLink()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-xs transition"
                  >
                    <MessageCircle className="w-4 h-4" /> Hubungi WhatsApp Admin / Operator
                    <ExternalLink className="w-3 h-3 ml-1 opacity-80" />
                  </a>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="w-full py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-2xl font-bold transition cursor-pointer"
                  >
                    Tutup &amp; Kembali ke Login
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
