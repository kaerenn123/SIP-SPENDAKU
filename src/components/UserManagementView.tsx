import React, { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Edit2,
  CheckCircle2,
  ShieldCheck,
  Trash2,
  X,
  Check,
  AlertTriangle,
  Key,
  Lock,
  Eye,
  EyeOff,
  MessageCircle,
  Clock,
  Phone,
  Send,
  ExternalLink,
  Filter,
  Mail,
  Upload
} from 'lucide-react';
import { Profile, UserRole, UserPosition, PasswordResetRequest } from '../types';
import { getProfileAvatar } from '../lib/defaultAvatar';
import { BulkImportUsersModal } from './BulkImportUsersModal';
import { dedupeProfiles, getOperationalStaffStats } from '../lib/userMatch';

interface UserManagementViewProps {
  currentUser?: Profile;
  profiles: Profile[];
  passwordResetRequests?: PasswordResetRequest[];
  initialSubTab?: 'pegawai' | 'reset_requests';
  onAddProfile: (profile: Omit<Profile, 'id' | 'created_at'>) => void;
  onBulkImportProfiles?: (importedProfiles: Profile[]) => void;
  onUpdateProfile: (profile: Profile) => void;
  onDeleteProfile?: (profileId: string) => void;
  onApprovePasswordReset?: (requestId: string, newPassword: string) => void;
  onRejectPasswordReset?: (requestId: string) => void;
  onDeletePasswordReset?: (requestId: string) => void;
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  currentUser,
  profiles = [],
  passwordResetRequests = [],
  initialSubTab,
  onAddProfile,
  onBulkImportProfiles,
  onUpdateProfile,
  onDeleteProfile,
  onApprovePasswordReset,
  onRejectPasswordReset,
  onDeletePasswordReset
}) => {
  const isAdminRole = !currentUser || currentUser.role === 'admin';
  const [activeSubTab, setActiveSubTab] = useState<'pegawai' | 'reset_requests'>(
    initialSubTab || 'pegawai'
  );
  React.useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [showForm, setShowForm] = useState<boolean>(false);
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [deletingProfile, setDeletingProfile] = useState<Profile | null>(null);
  const [resettingProfile, setResettingProfile] = useState<Profile | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('semua');

  // New Profile Form State
  const [nip, setNip] = useState<string>('');
  const [nama, setNama] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [emailPribadi, setEmailPribadi] = useState<string>('');
  const [password, setPassword] = useState<string>('123456');
  const [jabatan, setJabatan] = useState<UserPosition>('Guru Mata Pelajaran');
  const [role, setRole] = useState<UserRole>('guru');
  const [phone, setPhone] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Edit Profile Form State
  const [editNama, setEditNama] = useState<string>('');
  const [editNip, setEditNip] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');
  const [editEmailPribadi, setEditEmailPribadi] = useState<string>('');
  const [editPassword, setEditPassword] = useState<string>('');
  const [editJabatan, setEditJabatan] = useState<UserPosition>('Guru Mata Pelajaran');
  const [editRole, setEditRole] = useState<UserRole>('guru');
  const [editPhone, setEditPhone] = useState<string>('');

  // Approve Reset Modal State
  const [approvingRequest, setApprovingRequest] = useState<PasswordResetRequest | null>(null);
  const [approvedPass, setApprovedPass] = useState<string>('123456');

  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const dedupedProfiles = dedupeProfiles(profiles);
  const staffStats = getOperationalStaffStats(dedupedProfiles);

  const pendingResetCount = passwordResetRequests.filter(
    r => r.status === 'Menunggu Konfirmasi TU'
  ).length;

  const filteredProfiles = dedupedProfiles.filter(p => {
    if (!p) return false;
    const query = searchTerm.toLowerCase();
    const matchesSearch =
      (p.nama || '').toLowerCase().includes(query) ||
      (p.nip || '').includes(searchTerm) ||
      (p.email || '').toLowerCase().includes(query) ||
      (p.email_pribadi || '').toLowerCase().includes(query);
    const matchesRole = roleFilter === 'semua' || p.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!nama.trim()) {
      setFormError('Nama lengkap pegawai wajib diisi.');
      return;
    }

    const finalPassword = password.trim() || '123456';

    onAddProfile({
      user_id: `usr-${Date.now()}`,
      nip: nip.trim(),
      nama: nama.trim(),
      email: email.trim(),
      email_pribadi: emailPribadi.trim() || undefined,
      password: finalPassword,
      jabatan,
      role,
      nomor_telepon: phone.trim(),
      foto: '',
      status_aktif: true
    });

    setSuccessMsg(`Pegawai baru ${nama.trim()} berhasil didaftarkan dengan sandi '${finalPassword}'!`);
    setShowForm(false);
    setNip('');
    setNama('');
    setEmail('');
    setEmailPribadi('');
    setPassword('123456');
    setPhone('');
    setJabatan('Guru Mata Pelajaran');
    setRole('guru');

    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const handleOpenEdit = (p: Profile) => {
    setEditingProfile(p);
    setEditNama(p.nama || '');
    setEditNip(p.nip || '');
    setEditEmail(p.email || '');
    setEditEmailPribadi(p.email_pribadi || '');
    setEditPassword(p.password || '');
    setEditJabatan(p.jabatan);
    setEditRole(p.role);
    setEditPhone(p.nomor_telepon || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfile || !editNama.trim()) return;

    const nextPassword = editPassword.trim() || editingProfile.password || '123456';
    const isPasswordChanged = Boolean(
      editPassword.trim() && editPassword.trim() !== (editingProfile.password || '')
    );

    const cleanNip = editNip.trim().replace(/\s+/g, '');
    const matchingReq = isPasswordChanged
      ? passwordResetRequests.find(
          r =>
            r.status === 'Menunggu Konfirmasi TU' &&
            (r.user_id === editingProfile.user_id ||
              (cleanNip && (r.user_nip || '').replace(/\s+/g, '') === cleanNip))
        )
      : undefined;

    onUpdateProfile({
      ...editingProfile,
      nama: editNama.trim(),
      nip: editNip.trim(),
      email: editEmail.trim(),
      email_pribadi: editEmailPribadi.trim() || undefined,
      password: matchingReq && onApprovePasswordReset ? (editingProfile.password || '123456') : nextPassword,
      jabatan: editJabatan,
      role: editRole,
      nomor_telepon: editPhone.trim()
    });

    if (matchingReq && onApprovePasswordReset) {
      onApprovePasswordReset(matchingReq.id, nextPassword);
    }

    setSuccessMsg(`Data pegawai ${editNama.trim()} berhasil diperbarui!`);
    setEditingProfile(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleConfirmResetPassword = () => {
    if (!resettingProfile) return;

    const cleanNip = (resettingProfile.nip || '').replace(/\s+/g, '');
    const matchingReq = passwordResetRequests.find(
      r =>
        r.status === 'Menunggu Konfirmasi TU' &&
        (r.user_id === resettingProfile.user_id ||
          (cleanNip && (r.user_nip || '').replace(/\s+/g, '') === cleanNip))
    );

    if (matchingReq && onApprovePasswordReset) {
      onApprovePasswordReset(matchingReq.id, '123456');
    } else {
      onUpdateProfile({
        ...resettingProfile,
        password: '123456'
      });
    }

    setSuccessMsg(`Kata sandi akun ${resettingProfile.nama} berhasil di-reset menjadi '123456' dan notifikasi diselesaikan!`);
    setResettingProfile(null);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const handleConfirmDelete = () => {
    if (!deletingProfile) return;
    if (onDeleteProfile) {
      onDeleteProfile(deletingProfile.id);
    }
    setSuccessMsg(`Pegawai ${deletingProfile.nama} telah dihapus dari sistem.`);
    setDeletingProfile(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleExecuteApproveReset = () => {
    if (!approvingRequest) return;
    if (onApprovePasswordReset) {
      onApprovePasswordReset(approvingRequest.id, approvedPass);
    }
    setSuccessMsg(
      `Permohonan reset sandi untuk ${approvingRequest.user_nama} telah disetujui dengan sandi baru '${approvedPass}'!`
    );
    setApprovingRequest(null);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const handleExecuteRejectReset = (reqId: string) => {
    if (onRejectPasswordReset) {
      onRejectPasswordReset(reqId);
    }
    setSuccessMsg('Permohonan reset sandi telah ditolak.');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const generateWaNotificationLink = (req: PasswordResetRequest) => {
    const rawPhone = (req.user_phone || '081234567890').replace(/[^0-9]/g, '');
    const cleanPhone = rawPhone.startsWith('0') ? `62${rawPhone.slice(1)}` : rawPhone;
    const text = encodeURIComponent(
      `Halo Bapak/Ibu ${req.user_nama},\n\nPermohonan reset kata sandi akun SIP-SPENDAKU SMPN 2 Kuningan Anda telah DISETUJUI oleh Admin / Operator Sekolah.\n\n*Kata Sandi Baru Anda:* 123456\n\nSilakan masuk ke aplikasi dan segera ganti kata sandi Anda pada menu Profil. Terima kasih.`
    );
    return `https://wa.me/${cleanPhone}?text=${text}`;
  };

  if (!isAdminRole) {
    return (
      <div className="flex flex-col items-center justify-center p-8 sm:p-12 bg-white border border-slate-200 rounded-3xl shadow-sm max-w-lg mx-auto text-center my-8">
        <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4 shadow-sm">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-3 py-1 rounded-full border border-rose-200 mb-2">
          Akses Dibatasi
        </span>
        <h3 className="text-lg font-bold text-slate-900">Akses Khusus Admin</h3>
        <p className="text-xs text-slate-500 mt-2 leading-relaxed max-w-xs">
          Data pegawai dan pengelolaan reset kata sandi hanya dapat diakses oleh Admin / Operator Sekolah.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-5xl mx-auto pb-10 animate-in fade-in text-slate-800">
      {/* Title Header Bento Card */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <span className="text-[10px] text-blue-400 font-bold uppercase tracking-widest bg-blue-500/20 px-2.5 py-0.5 rounded-full border border-blue-500/30">
            ADMINISTRASI KEPEGAWAIAN
          </span>
          <h2 className="text-lg sm:text-xl font-black text-white mt-2">Manajemen Pegawai &amp; Sandi</h2>
          <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
            SMP Negeri 2 Kuningan • Pegawai Aktif: {staffStats.totalStaff} (Guru {staffStats.totalGuru} · TU {staffStats.totalTU}) • Total Akun Sistem: {dedupedProfiles.length}
          </p>
        </div>

        {isAdminRole && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="flex-1 sm:flex-initial justify-center py-2.5 sm:py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-2xl flex items-center gap-2 shadow-md shadow-emerald-900/30 transition cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Import Data
            </button>

            <button
              type="button"
              onClick={() => setShowForm(!showForm)}
              className="flex-1 sm:flex-initial justify-center py-2.5 sm:py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl flex items-center gap-2 shadow-md shadow-blue-900/30 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Pegawai
            </button>
          </div>
        )}
      </div>

      {/* Sub Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveSubTab('pegawai')}
          className={`py-2 px-4 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeSubTab === 'pegawai'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          Daftar Guru &amp; Staf ({dedupedProfiles.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('reset_requests')}
          className={`py-2 px-4 rounded-xl text-xs font-bold transition flex items-center gap-2 relative whitespace-nowrap shrink-0 cursor-pointer ${
            activeSubTab === 'reset_requests'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Key className="w-4 h-4" />
          Permintaan Reset Sandi
          {pendingResetCount > 0 && (
            <span className="ml-1 px-2 py-0.5 bg-rose-500 text-white rounded-full text-[10px] font-black animate-pulse">
              {pendingResetCount}
            </span>
          )}
        </button>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 1: DAFTAR PEGAWAI                                                  */}
      {/* ========================================================================= */}
      {activeSubTab === 'pegawai' && (
        <>
          {/* Form Add Staff Bento Card */}
          {showForm && (
            <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-slate-800 shadow-sm flex flex-col gap-4 animate-in slide-in-from-top-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Formulir Tambah Pegawai Baru & Akun Login
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Hanya <strong className="text-slate-700">Nama Lengkap</strong> yang wajib diisi; kolom lainnya bersifat opsional dan dapat dilengkapi kapan saja.
                  </p>
                </div>
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-700 font-bold block mb-1">
                      Nama Lengkap & Gelar <span className="text-rose-600">*Wajib</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Ahmad Fauzi, M.Pd."
                      value={nama}
                      onChange={(e) => {
                        setNama(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-slate-700 font-bold block mb-1">
                      NIP / NUPTK Pegawai <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Boleh dikosongkan jika belum ada"
                      value={nip}
                      onChange={(e) => setNip(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 font-mono text-slate-800 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-slate-700 font-bold block mb-1">
                      Email Kedinasan <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="nama@smpn2kuningan.sch.id"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-slate-700 font-bold block mb-1">
                      Email Pribadi <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="contoh: nama.guru@gmail.com"
                      value={emailPribadi}
                      onChange={(e) => setEmailPribadi(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-slate-700 font-bold block mb-1">Role Akses:</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none capitalize font-medium"
                    >
                      <option value="guru">Guru (Pendidik)</option>
                      <option value="tu">Tenaga Administrasi (TU)</option>
                      <option value="admin">Admin Sekolah</option>
                      <option value="kepala_sekolah">Kepala Sekolah (Pimpinan)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-slate-700 font-bold block mb-1">Jabatan:</label>
                    <select
                      value={jabatan}
                      onChange={(e) => setJabatan(e.target.value as UserPosition)}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-medium"
                    >
                      <option value="Guru Mata Pelajaran">Guru Mata Pelajaran</option>
                      <option value="Guru BK">Guru BK</option>
                      <option value="Wali Kelas">Wali Kelas</option>
                      <option value="Kepala TU">Kepala TU</option>
                      <option value="Staf Administrasi">Staf Administrasi</option>
                      <option value="Staf Keuangan">Staf Keuangan</option>
                      <option value="Staf Perpustakaan">Staf Perpustakaan</option>
                      <option value="Admin">Admin</option>
                      <option value="Kepala Sekolah">Kepala Sekolah</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-700 font-bold block mb-1">
                      Kata Sandi Awal Login <span className="text-slate-400 font-normal">(Opsional, default: 123456)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="123456"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-mono font-bold"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Jika dikosongkan, sandi otomatis diset ke 123456. Pegawai dapat menggantinya di menu Profil.
                    </span>
                  </div>

                  <div>
                    <label className="text-slate-700 font-bold block mb-1">
                      Nomor WhatsApp / HP <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: 081234567890"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setFormError(null);
                    }}
                    className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold transition cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold shadow-md shadow-blue-200 transition cursor-pointer"
                  >
                    Simpan Pegawai Baru
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Filter and Search Bento Card */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 text-slate-800 shadow-xs flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                placeholder="Cari nama, NIP, atau email pegawai..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl pl-10 pr-3 py-2 text-xs text-slate-800 outline-none"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full sm:w-auto max-w-full min-w-0 bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none font-medium"
            >
              <option value="semua">Semua Role ({profiles.length})</option>
              <option value="guru">Guru ({profiles.filter(p => p.role === 'guru').length})</option>
              <option value="tu">Tenaga Administrasi / TU ({profiles.filter(p => p.role === 'tu').length})</option>
              <option value="admin">Admin ({profiles.filter(p => p.role === 'admin').length})</option>
              <option value="kepala_sekolah">Kepala Sekolah ({profiles.filter(p => p.role === 'kepala_sekolah').length})</option>
            </select>
          </div>

          {/* Profiles Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredProfiles.map((prof, idx) => (
              <div
                key={`${prof.id || prof.user_id}-${idx}`}
                className="bg-white border border-slate-200/90 rounded-2xl p-4 text-slate-800 shadow-xs hover:border-blue-300 transition flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={getProfileAvatar(prof.foto)}
                    alt={prof.nama}
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shrink-0 bg-[#DFE5E7]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          prof.role === 'admin'
                            ? 'bg-blue-100 text-blue-800 border border-blue-200'
                            : prof.role === 'guru'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : prof.role === 'kepala_sekolah'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300 font-black'
                            : 'bg-purple-100 text-purple-800 border border-purple-200'
                        }`}
                      >
                        {prof.role === 'kepala_sekolah' ? 'Kepala Sekolah' : prof.role}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {prof.status_aktif !== false ? '● Aktif' : '○ Nonaktif'}
                      </span>
                    </div>
                    <h4 className="font-bold text-xs text-slate-900 truncate mt-1">{prof.nama}</h4>
                    <p className="text-[10px] text-slate-500 font-mono truncate">
                      NIP: {prof.nip ? prof.nip : <span className="italic text-slate-400 font-sans">Belum diisi</span>}
                    </p>
                    <p className="text-[10px] text-slate-600 truncate">{prof.jabatan}</p>
                    
                    <div className="flex flex-col gap-1 mt-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-600 truncate">
                        <Mail className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                        <span className={`truncate ${!prof.email ? 'italic text-slate-400' : ''}`}>
                          {prof.email ? prof.email : 'Email belum diisi'}
                        </span>
                      </div>
                      {prof.email_pribadi && (
                        <div className="flex items-center gap-1.5 text-[9px] text-blue-600 truncate bg-blue-50/60 px-1.5 py-0.5 rounded border border-blue-100">
                          <Mail className="w-2.5 h-2.5 text-blue-500 shrink-0" />
                          <span className="truncate">Email Pribadi: {prof.email_pribadi}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-500 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-100 w-fit">
                      <Lock className="w-2.5 h-2.5 text-slate-400" />
                      <span className="font-mono">Sandi: {prof.password ? '••••••' : 'Belum diatur'}</span>
                    </div>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                  {(isAdminRole || prof.role !== 'admin') && (
                    <button
                      type="button"
                      onClick={() => setResettingProfile(prof)}
                      className="py-1 px-2 bg-slate-50 hover:bg-amber-50 text-amber-700 border border-slate-200 hover:border-amber-300 rounded-xl text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                      title="Reset kata sandi ke 123456"
                    >
                      <Key className="w-3 h-3" />
                      Reset Sandi
                    </button>
                  )}

                  {isAdminRole && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(prof)}
                        className="py-1 px-2 bg-slate-50 hover:bg-blue-50 text-blue-700 border border-slate-200 hover:border-blue-300 rounded-xl text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                        title="Edit Data & Sandi"
                      >
                        <Edit2 className="w-3 h-3" />
                        Edit
                      </button>
                      {onDeleteProfile && (
                        <button
                          type="button"
                          onClick={() => setDeletingProfile(prof)}
                          className="p-1 bg-slate-50 hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-300 rounded-xl transition cursor-pointer"
                          title="Hapus Pegawai"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 2: PERMINTAAN RESET SANDI TU                                       */}
      {/* ========================================================================= */}
      {activeSubTab === 'reset_requests' && (
        <div className="flex flex-col gap-4">
          <div className="bg-purple-50 border border-purple-200 rounded-2xl p-4 text-xs text-purple-900 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <Key className="w-5 h-5 text-purple-600 shrink-0" />
              <div className="min-w-0">
                <h4 className="font-bold text-sm text-purple-950">
                  Antrean Permohonan Reset Kata Sandi
                </h4>
                <p className="text-purple-800 text-[11px] mt-0.5">
                  Admin / Operator Sekolah dapat memverifikasi identitas pegawai dan menyetujui reset kata sandi akun presensi.
                </p>
              </div>
            </div>
            <span className="font-bold bg-purple-200 text-purple-900 px-3 py-1 rounded-full text-xs shrink-0">
              {pendingResetCount} Menunggu
            </span>
          </div>

          {passwordResetRequests.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-slate-500 text-xs">
              Belum ada permohonan reset kata sandi dari guru atau tenaga kependidikan.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {passwordResetRequests.map((req, idx) => (
                <div
                  key={`${req.id}-${idx}`}
                  className={`bg-white border rounded-2xl p-4 text-xs shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                    req.status === 'Menunggu Konfirmasi TU'
                      ? 'border-purple-300 bg-purple-50/20'
                      : 'border-slate-200 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2.5 rounded-xl shrink-0 ${
                        req.status === 'Menunggu Konfirmasi TU'
                          ? 'bg-purple-100 text-purple-700'
                          : req.status === 'Disetujui'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Key className="w-5 h-5" />
                    </div>

                    <div className="flex flex-col gap-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-slate-900">{req.user_nama}</span>
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            req.status === 'Menunggu Konfirmasi TU'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : req.status === 'Disetujui'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-500 font-mono flex flex-wrap gap-x-3 gap-y-1">
                        <span>NIP: {req.user_nip || 'Belum diisi'}</span>
                        <span>•</span>
                        <span>Jabatan: {req.user_jabatan}</span>
                        <span>•</span>
                        <span>
                          Waktu:{' '}
                          {req.created_at && !Number.isNaN(Date.parse(req.created_at))
                            ? `${new Date(req.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`
                            : '-'}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-700 mt-1 bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <strong>Alasan:</strong> {req.alasan || 'Lupa kata sandi akun'}
                      </p>
                    </div>
                  </div>

                  {/* Actions for Admin */}
                  <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-2 shrink-0 w-full sm:w-auto">
                    {req.status === 'Menunggu Konfirmasi TU' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setApprovingRequest(req);
                            setApprovedPass('123456');
                          }}
                          className="py-2 px-3 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Setujui Reset Sandi
                        </button>

                        <button
                          type="button"
                          onClick={() => handleExecuteRejectReset(req.id)}
                          className="py-1.5 px-3 bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 rounded-xl text-[11px] font-bold transition cursor-pointer"
                        >
                          Tolak
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {req.status === 'Disetujui' && (
                          <a
                            href={generateWaNotificationLink(req)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-[10px] flex items-center gap-1 shadow-xs transition"
                            title="Kirim Notifikasi Sandi ke WhatsApp Guru"
                          >
                            <Phone className="w-3 h-3" />
                            Kirim WA Guru
                            <ExternalLink className="w-2.5 h-2.5 ml-0.5 opacity-80" />
                          </a>
                        )}
                        <span className="text-[10px] text-slate-400 font-mono">
                          Diselesaikan oleh: {req.resolved_by || 'Admin Sekolah'}
                        </span>
                        {onDeletePasswordReset && (
                          <button
                            type="button"
                            onClick={() => onDeletePasswordReset(req.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Hapus riwayat permohonan ini"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODALS                                                                    */}
      {/* ========================================================================= */}

      {/* Approve Password Reset Modal */}
      {approvingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in overflow-y-auto">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center gap-3 text-purple-600 border-b border-slate-100 pb-3">
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-2xl shrink-0">
                <Key className="w-6 h-6 text-purple-600" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base text-slate-900">Setujui Permohonan Reset Sandi</h3>
                <p className="text-xs text-slate-500 truncate">{approvingRequest.user_nama}</p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 text-xs text-slate-600">
              <p>
                Anda akan menyetujui permohonan reset kata sandi untuk <strong>{approvingRequest.user_nama}</strong> (NIP: {approvingRequest.user_nip || 'Belum diisi'}).
              </p>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Tentukan Kata Sandi Baru:</label>
                <input
                  type="text"
                  required
                  value={approvedPass}
                  onChange={(e) => setApprovedPass(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-purple-500 rounded-2xl p-3 text-slate-900 font-mono font-bold outline-none text-xs"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Standar rekomendasi sekolah: <span className="font-mono font-bold">123456</span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setApprovingRequest(null)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteApproveReset}
                className="py-2.5 px-5 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl font-bold text-xs shadow-md shadow-purple-200"
              >
                Konfirmasi & Setujui
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Perbarui Data & Kata Sandi Pegawai</h3>
                <p className="text-xs text-slate-500 font-mono">{editingProfile.nama}</p>
              </div>
              <button type="button" onClick={() => setEditingProfile(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="text-slate-700 font-bold block mb-1">Nama Lengkap & Gelar:</label>
                <input
                  type="text"
                  required
                  value={editNama}
                  onChange={(e) => setEditNama(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-2.5 text-slate-800 outline-none font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-bold block mb-1">
                    NIP / NUPTK <span className="text-slate-400 font-normal">(Opsional)</span>:
                  </label>
                  <input
                    type="text"
                    placeholder="Belum diisi"
                    value={editNip}
                    onChange={(e) => setEditNip(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-2.5 text-slate-800 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-slate-700 font-bold block mb-1">
                    Email Kedinasan <span className="text-slate-400 font-normal">(Opsional)</span>:
                  </label>
                  <input
                    type="email"
                    placeholder="Belum diisi"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-2.5 text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-700 font-bold block mb-1">
                  Email Pribadi (Opsional):
                </label>
                <input
                  type="email"
                  placeholder="contoh: nama.guru@gmail.com"
                  value={editEmailPribadi}
                  onChange={(e) => setEditEmailPribadi(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-2.5 text-slate-800 outline-none"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  *Kontak email pribadi pegawai. Permintaan reset sandi diproses melalui verifikasi Admin / Operator Sekolah.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-bold block mb-1">Role Akses:</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-2.5 text-slate-800 outline-none capitalize font-medium"
                  >
                    <option value="guru">Guru (Pendidik)</option>
                    <option value="tu">Tenaga Administrasi (TU)</option>
                    <option value="admin">Admin Sekolah</option>
                    <option value="kepala_sekolah">Kepala Sekolah (Pimpinan)</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-700 font-bold block mb-1">Jabatan:</label>
                  <select
                    value={editJabatan}
                    onChange={(e) => setEditJabatan(e.target.value as UserPosition)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-2.5 text-slate-800 outline-none font-medium"
                  >
                    <option value="Guru Mata Pelajaran">Guru Mata Pelajaran</option>
                    <option value="Guru BK">Guru BK</option>
                    <option value="Wali Kelas">Wali Kelas</option>
                    <option value="Kepala TU">Kepala TU</option>
                    <option value="Staf Administrasi">Staf Administrasi</option>
                    <option value="Staf Keuangan">Staf Keuangan</option>
                    <option value="Staf Perpustakaan">Staf Perpustakaan</option>
                    <option value="Admin">Admin</option>
                    <option value="Kepala Sekolah">Kepala Sekolah</option>
                    {editJabatan &&
                      ![
                        'Guru Mata Pelajaran',
                        'Guru BK',
                        'Wali Kelas',
                        'Kepala TU',
                        'Staf Administrasi',
                        'Staf Keuangan',
                        'Staf Perpustakaan',
                        'Admin',
                        'Kepala Sekolah'
                      ].includes(editJabatan) && <option value={editJabatan}>{editJabatan}</option>}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-bold block mb-1">
                    Kata Sandi Akun <span className="text-slate-400 font-normal">(Opsional)</span>:
                  </label>
                  <input
                    type="text"
                    placeholder="Kosongkan jika belum membuat sandi"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-2.5 text-slate-800 outline-none font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="text-slate-700 font-bold block mb-1">
                    Nomor WhatsApp / HP <span className="text-slate-400 font-normal">(Opsional)</span>:
                  </label>
                  <input
                    type="text"
                    placeholder="Belum diisi"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-2.5 text-slate-800 outline-none font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 mt-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(null)}
                  className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold shadow-md shadow-blue-200"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal (Direct from staff card) */}
      {resettingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in overflow-y-auto">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center gap-3 text-amber-600">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl shrink-0">
                <Key className="w-6 h-6 text-amber-600" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base text-slate-900">Reset Kata Sandi Pegawai</h3>
                <p className="text-xs text-slate-500 truncate">{resettingProfile.nama}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              Apakah Anda ingin me-reset kata sandi untuk <strong>{resettingProfile.nama}</strong> (NIP: {resettingProfile.nip || 'Belum diisi'}) kembali ke kata sandi standar sekolah (<span className="font-mono font-bold text-slate-900">123456</span>)?
            </p>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setResettingProfile(null)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmResetPassword}
                className="py-2.5 px-5 bg-amber-600 hover:bg-amber-700 text-white rounded-2xl font-bold text-xs shadow-md shadow-amber-200"
              >
                Ya, Reset Sandi ke 123456
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in overflow-y-auto">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl shrink-0">
                <AlertTriangle className="w-6 h-6 text-rose-600" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base text-slate-900">Konfirmasi Hapus Pegawai</h3>
                <p className="text-xs text-slate-500">Tindakan ini tidak dapat dibatalkan</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              Apakah Anda yakin ingin menghapus data pegawai <strong>{deletingProfile.nama}</strong> (NIP: {deletingProfile.nip || 'Belum diisi'}) dari sistem presensi?
            </p>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletingProfile(null)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="py-2.5 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl font-bold text-xs shadow-md shadow-rose-200"
              >
                Hapus Pegawai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Import CSV Modal */}
      <BulkImportUsersModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        existingProfiles={profiles}
        onImportSuccess={(imported) => {
          if (onBulkImportProfiles && imported.length > 0) {
            onBulkImportProfiles(imported);
            setSuccessMsg(`${imported.length} data pegawai berhasil diimpor ke sistem!`);
            setTimeout(() => setSuccessMsg(null), 5000);
          }
        }}
      />
    </div>
  );
};
