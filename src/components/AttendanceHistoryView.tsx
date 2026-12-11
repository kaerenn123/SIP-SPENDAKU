import React, { useEffect, useMemo, useState } from 'react';
import {
  History,
  Search,
  Filter,
  Camera,
  MapPin,
  Maximize2,
  ExternalLink,
  User,
  RotateCcw,
  Eye,
  X,
  ImageOff
} from 'lucide-react';
import { Profile, AttendanceRecord } from '../types';
import { isRecordOwnedByUser } from '../lib/userMatch';

interface AttendanceHistoryViewProps {
  currentUser: Profile;
  attendance: AttendanceRecord[];
}

const getStatusBadgeClasses = (status?: AttendanceRecord['status'] | string) => {
  if (status === 'Hadir') {
    return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
  }
  if (status === 'Terlambat' || status === 'Pulang Cepat') {
    return 'bg-amber-500/20 text-amber-300 border border-amber-500/40';
  }
  if (status === 'Alpa') {
    return 'bg-rose-500/20 text-rose-300 border border-rose-500/40';
  }
  return 'bg-purple-500/20 text-purple-300 border border-purple-500/40';
};

export const AttendanceHistoryView: React.FC<AttendanceHistoryViewProps> = ({
  currentUser,
  attendance
}) => {
  const isAdmin = currentUser.role === 'admin';

  const [nameNipQuery, setNameNipQuery] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('semua');
  const [photoFilter, setPhotoFilter] = useState<'semua' | 'dengan_foto' | 'tanpa_foto'>('semua');
  const [roleFilter, setRoleFilter] = useState<'semua' | 'guru' | 'tu'>('semua');
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null);
  const [brokenPhotoKeys, setBrokenPhotoKeys] = useState<Record<string, boolean>>({});

  // Reset admin-only filters and modal selections when user/role changes
  useEffect(() => {
    if (!isAdmin) {
      setNameNipQuery('');
      setRoleFilter('semua');
    }
    setSelectedRecord(null);
    setZoomPhotoUrl(null);
  }, [currentUser.id, currentUser.user_id, isAdmin]);

  const markImageBroken = (key: string) => {
    setBrokenPhotoKeys(prev => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  // Strictly scope Guru & TU (and any non-admin) to ONLY their own attendance records
  const userRecords = useMemo(() => {
    const scoped = isAdmin
      ? attendance
      : attendance.filter(a => isRecordOwnedByUser(a, currentUser));

    return [...scoped].sort((a, b) => {
      const dateCmp = (b.tanggal || '').localeCompare(a.tanggal || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.jam_masuk || '').localeCompare(a.jam_masuk || '');
    });
  }, [attendance, currentUser, isAdmin]);

  const employeeSuggestions = useMemo(() => {
    if (!isAdmin) return [];
    const seen = new Set<string>();
    const list: { nama: string; nip: string }[] = [];
    userRecords.forEach(rec => {
      const nama = (rec.user_name || '').trim();
      const nip = (rec.user_nip || '').trim();
      const key = `${nama.toLowerCase()}|${nip.replace(/[\s.-]+/g, '')}`;
      if ((nama || nip) && !seen.has(key)) {
        seen.add(key);
        list.push({ nama, nip });
      }
    });
    return list;
  }, [userRecords, isAdmin]);

  const filteredRecords = userRecords.filter(rec => {
    const recNameLower = (rec.user_name || '').toLowerCase();
    const recNipLower = (rec.user_nip || '').toLowerCase();
    const recNipCompact = recNipLower.replace(/[\s.-]+/g, '');

    let matchesNameOrNip = true;
    if (isAdmin && nameNipQuery.trim()) {
      const nameNipRaw = nameNipQuery.toLowerCase().trim();
      const nameNipCompact = nameNipRaw.replace(/[\s.-]+/g, '');
      matchesNameOrNip =
        recNameLower.includes(nameNipRaw) ||
        recNipLower.includes(nameNipRaw) ||
        (Boolean(nameNipCompact) && recNipCompact.includes(nameNipCompact));
    }

    const q = searchTerm.toLowerCase().trim();
    const qCompact = q.replace(/[\s.-]+/g, '');
    const matchesSearch =
      !q ||
      (isAdmin && (recNameLower.includes(q) || recNipLower.includes(q) || (Boolean(qCompact) && recNipCompact.includes(qCompact)))) ||
      (rec.keterangan || '').toLowerCase().includes(q) ||
      (rec.status || '').toLowerCase().includes(q) ||
      (rec.tanggal || '').includes(q);

    const matchesStatus = statusFilter === 'semua' || rec.status === statusFilter;
    const matchesRole = !isAdmin || roleFilter === 'semua' || rec.user_role === roleFilter;

    const hasPhoto = Boolean(rec.foto_masuk || rec.foto_pulang);
    const matchesPhoto =
      photoFilter === 'semua' ||
      (photoFilter === 'dengan_foto' && hasPhoto) ||
      (photoFilter === 'tanpa_foto' && !hasPhoto);

    return matchesNameOrNip && matchesSearch && matchesStatus && matchesRole && matchesPhoto;
  });

  const hasActiveFilters =
    (isAdmin && Boolean(nameNipQuery.trim())) ||
    Boolean(searchTerm.trim()) ||
    statusFilter !== 'semua' ||
    photoFilter !== 'semua' ||
    (isAdmin && roleFilter !== 'semua');

  const handleResetFilters = () => {
    setNameNipQuery('');
    setSearchTerm('');
    setStatusFilter('semua');
    setPhotoFilter('semua');
    setRoleFilter('semua');
  };

  const countWithPhoto = userRecords.filter(r => r.foto_masuk || r.foto_pulang).length;

  const visibleSelectedRecord =
    selectedRecord && (isAdmin || isRecordOwnedByUser(selectedRecord, currentUser))
      ? selectedRecord
      : null;

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto pb-10 animate-in fade-in">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 text-white shadow-lg flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">SIP-SPENDAKU HISTORY</span>
            {isAdmin ? (
              <span className="text-[9px] bg-blue-500/20 text-blue-300 font-bold px-2 py-0.5 rounded-full border border-blue-500/30">
                Akses Admin
              </span>
            ) : (
              <span className="text-[9px] bg-emerald-500/20 text-emerald-300 font-bold px-2 py-0.5 rounded-full border border-emerald-500/30">
                Riwayat Pribadi
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold text-white mt-0.5">
            {isAdmin ? 'Riwayat & Catatan Presensi Pegawai' : 'Riwayat Presensi Saya'}
          </h2>
          <p className="text-xs text-slate-400">
            {isAdmin
              ? 'SMP Negeri 2 Kuningan • Verifikasi data kehadiran & bukti foto selfie'
              : `SMP Negeri 2 Kuningan • Catatan kehadiran & bukti foto selfie milik ${currentUser.nama}`}
          </p>
        </div>
        <div className="p-3 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-2xl shrink-0">
          <History className="w-6 h-6" />
        </div>
      </div>

      {/* Search & Filter bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 text-white shadow-md flex flex-col gap-2.5">
        <div className={`grid grid-cols-1 ${isAdmin ? 'md:grid-cols-2' : ''} gap-2`}>
          {/* Dedicated Filter Pencarian Nama atau NIP (Hanya Admin) */}
          {isAdmin && (
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-amber-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                list="attendance-employee-list"
                aria-label="Filter pencarian berdasarkan nama atau NIP"
                placeholder="Filter berdasarkan Nama Pegawai atau NIP..."
                value={nameNipQuery}
                onChange={(e) => setNameNipQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-slate-400 outline-none"
              />
              <datalist id="attendance-employee-list">
                {employeeSuggestions.map((emp, idx) => (
                  <option key={`${emp.nip || emp.nama}-${idx}`} value={emp.nama || emp.nip}>
                    {emp.nip ? `${emp.nama} (${emp.nip})` : emp.nama}
                  </option>
                ))}
              </datalist>
              {nameNipQuery && (
                <button
                  type="button"
                  onClick={() => setNameNipQuery('')}
                  className="absolute right-3 text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
                  title="Hapus filter nama/NIP"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {/* Pencarian Umum (Tanggal / Keterangan) */}
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              aria-label="Cari tanggal atau keterangan"
              placeholder="Cari tanggal (YYYY-MM-DD), status, atau keterangan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-slate-400 outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
                title="Hapus pencarian"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <select
                aria-label="Filter Status Presensi"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-slate-950 text-xs font-semibold text-white outline-none cursor-pointer [color-scheme:dark]"
              >
                <option value="semua" className="bg-slate-900 text-white">Semua Status</option>
                <option value="Hadir" className="bg-slate-900 text-white">Hadir</option>
                <option value="Terlambat" className="bg-slate-900 text-white">Terlambat</option>
                <option value="Pulang Cepat" className="bg-slate-900 text-white">Pulang Cepat</option>
                <option value="Izin" className="bg-slate-900 text-white">Izin</option>
                <option value="Sakit" className="bg-slate-900 text-white">Sakit</option>
                <option value="Dinas" className="bg-slate-900 text-white">Dinas</option>
                <option value="Alpa" className="bg-slate-900 text-white">Alpa</option>
              </select>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
                <span className="text-[10px] text-slate-300 font-bold uppercase">Role:</span>
                <select
                  aria-label="Filter Role Pegawai"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'semua' | 'guru' | 'tu')}
                  className="bg-slate-950 text-xs font-semibold text-white outline-none cursor-pointer [color-scheme:dark]"
                >
                  <option value="semua" className="bg-slate-900 text-white">Semua Pegawai</option>
                  <option value="guru" className="bg-slate-900 text-white">Guru Saja</option>
                  <option value="tu" className="bg-slate-900 text-white">TU Saja</option>
                </select>
              </div>
            )}

            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <Camera className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <select
                aria-label="Filter Foto Presensi"
                value={photoFilter}
                onChange={(e) => setPhotoFilter(e.target.value as 'semua' | 'dengan_foto' | 'tanpa_foto')}
                className="bg-slate-950 text-xs font-semibold text-white outline-none cursor-pointer [color-scheme:dark]"
              >
                <option value="semua" className="bg-slate-900 text-white">Semua Foto</option>
                <option value="dengan_foto" className="bg-slate-900 text-white">Ada Foto Selfie</option>
                <option value="tanpa_foto" className="bg-slate-900 text-white">Tanpa Foto (GPS)</option>
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 bg-slate-950 border border-slate-800 hover:border-amber-500/40 rounded-xl px-2.5 py-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Filter
            </button>
          )}
        </div>

        {/* Info stats pill */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
          <span>Menampilkan {filteredRecords.length} dari {userRecords.length} riwayat</span>
          <span>•</span>
          <span className="text-emerald-400">{countWithPhoto} Presensi Berfoto</span>
        </div>
      </div>

      {/* List Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 text-white shadow-lg">
        {filteredRecords.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-xs">
            {userRecords.length === 0
              ? 'Belum ada data riwayat presensi yang tercatat.'
              : 'Tidak ada data riwayat presensi yang sesuai kriteria pencarian.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase font-semibold text-[10px] border-b border-slate-800">
                <tr>
                  <th className="p-3">Tanggal</th>
                  {isAdmin && <th className="p-3">Pegawai / Role</th>}
                  <th className="p-3">Jam Masuk</th>
                  <th className="p-3">Jam Pulang</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-center">Foto Absen</th>
                  <th className="p-3">Keterangan</th>
                  <th className="p-3 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredRecords.map((rec, idx) => {
                  const hasFotoMasuk = Boolean(rec.foto_masuk);
                  const hasFotoPulang = Boolean(rec.foto_pulang);
                  const hasAnyPhoto = hasFotoMasuk || hasFotoPulang;
                  const masukKey = `${rec.id}-masuk`;
                  const pulangKey = `${rec.id}-pulang`;

                  return (
                    <tr key={`${rec.id}-${idx}`} className="hover:bg-slate-800/40 transition">
                      <td className="p-3 font-semibold text-white font-mono whitespace-nowrap">
                        {rec.tanggal || '-'}
                      </td>
                      {isAdmin && (
                        <td className="p-3">
                          <div className="font-medium text-amber-300 flex items-center gap-1.5">
                            <span>{rec.user_name || 'Pegawai'}</span>
                            {rec.user_role && (
                              <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                rec.user_role === 'guru' ? 'bg-blue-500/20 text-blue-300' : 'bg-amber-500/20 text-amber-300'
                              }`}>
                                {rec.user_role}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono block">{rec.user_nip || ''}</span>
                        </td>
                      )}
                      <td className="p-3 font-mono font-medium text-emerald-400 whitespace-nowrap">{rec.jam_masuk || '--:--'}</td>
                      <td className="p-3 font-mono font-medium text-blue-400 whitespace-nowrap">{rec.jam_pulang || '--:--'}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getStatusBadgeClasses(rec.status)}`}>
                          {rec.status || 'Hadir'}
                        </span>
                      </td>

                      {/* Foto Absen Column */}
                      <td className="p-3 text-center whitespace-nowrap">
                        {hasAnyPhoto ? (
                          <div className="flex items-center justify-center gap-1.5">
                            {hasFotoMasuk && (
                              <button
                                onClick={() => setSelectedRecord(rec)}
                                className="group relative cursor-pointer w-9 h-9 rounded-lg overflow-hidden border border-emerald-500 hover:ring-2 hover:ring-emerald-400/50 transition shrink-0 bg-slate-950 flex items-center justify-center"
                                title="Lihat Foto Masuk"
                              >
                                {brokenPhotoKeys[masukKey] ? (
                                  <ImageOff className="w-3.5 h-3.5 text-slate-500" />
                                ) : (
                                  <img
                                    src={rec.foto_masuk!}
                                    alt="Foto Masuk"
                                    onError={() => markImageBroken(masukKey)}
                                    className="w-full h-full object-cover group-hover:scale-105 transition"
                                  />
                                )}
                                <span className="absolute bottom-0 inset-x-0 text-[7px] bg-emerald-600/95 text-white font-black py-[1px] leading-none text-center">
                                  IN
                                </span>
                              </button>
                            )}
                            {hasFotoPulang && (
                              <button
                                onClick={() => setSelectedRecord(rec)}
                                className="group relative cursor-pointer w-9 h-9 rounded-lg overflow-hidden border border-blue-500 hover:ring-2 hover:ring-blue-400/50 transition shrink-0 bg-slate-950 flex items-center justify-center"
                                title="Lihat Foto Pulang"
                              >
                                {brokenPhotoKeys[pulangKey] ? (
                                  <ImageOff className="w-3.5 h-3.5 text-slate-500" />
                                ) : (
                                  <img
                                    src={rec.foto_pulang!}
                                    alt="Foto Pulang"
                                    onError={() => markImageBroken(pulangKey)}
                                    className="w-full h-full object-cover group-hover:scale-105 transition"
                                  />
                                )}
                                <span className="absolute bottom-0 inset-x-0 text-[7px] bg-blue-600/95 text-white font-black py-[1px] leading-none text-center">
                                  OUT
                                </span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-500 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-600" /> GPS Only
                          </span>
                        )}
                      </td>

                      <td className="p-3 text-slate-400 line-clamp-1 max-w-xs">{rec.keterangan || '-'}</td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => setSelectedRecord(rec)}
                          className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition"
                          title="Lihat Detail Lengkap & Bukti Foto"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Modal with Dual Photo Preview (Masuk & Pulang) */}
      {visibleSelectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 text-white flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base text-amber-400 flex items-center gap-2">
                  Detail Presensi & Bukti Foto
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 break-words">
                  {visibleSelectedRecord.user_name || currentUser.nama} • {visibleSelectedRecord.user_nip || currentUser.nip || '-'}
                </p>
              </div>
              <button onClick={() => setSelectedRecord(null)} className="text-slate-400 hover:text-white p-1 shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className="text-slate-400 text-[10px]">TANGGAL PRESENSI</span>
                  <p className="font-mono font-bold text-sm text-white">{visibleSelectedRecord.tanggal || '-'}</p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${getStatusBadgeClasses(visibleSelectedRecord.status)}`}>
                  {visibleSelectedRecord.status || 'Hadir'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 text-[10px]">JAM MASUK</span>
                  <p className="font-mono text-emerald-400 font-bold text-sm">{visibleSelectedRecord.jam_masuk || '--:--'}</p>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 text-[10px]">JAM PULANG</span>
                  <p className="font-mono text-blue-400 font-bold text-sm">{visibleSelectedRecord.jam_pulang || '--:--'}</p>
                </div>
              </div>

              {/* GPS Info */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col gap-1">
                <span className="text-slate-400 text-[10px] flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-blue-400" /> VALIDASI LOKASI GPS
                </span>
                <p className="text-slate-200">
                  Jarak ke SMPN 2 Kuningan: <span className="font-bold text-emerald-400">{visibleSelectedRecord.jarak_meter ?? 0} meter</span>
                </p>
                {visibleSelectedRecord.latitude != null && visibleSelectedRecord.longitude != null && (
                  <p className="text-[10px] text-slate-500 font-mono">
                    Koordinat: {visibleSelectedRecord.latitude}, {visibleSelectedRecord.longitude}
                  </p>
                )}
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 text-[10px]">KETERANGAN</span>
                <p className="text-slate-200 mt-0.5">{visibleSelectedRecord.keterangan || '-'}</p>
              </div>

              {/* FOTO PRESENSI MASUK */}
              {visibleSelectedRecord.foto_masuk ? (
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-emerald-400 text-[11px] font-bold flex items-center gap-1">
                      <Camera className="w-3 h-3 shrink-0" /> FOTO PRESENSI MASUK ({visibleSelectedRecord.jam_masuk || '--:--'})
                    </span>
                    {!brokenPhotoKeys[`${visibleSelectedRecord.id}-detail-masuk`] && (
                      <button
                        onClick={() => setZoomPhotoUrl(visibleSelectedRecord.foto_masuk)}
                        className="text-[10px] text-blue-400 hover:underline flex items-center gap-1 shrink-0"
                      >
                        <Maximize2 className="w-3 h-3" /> Perbesar
                      </button>
                    )}
                  </div>
                  {brokenPhotoKeys[`${visibleSelectedRecord.id}-detail-masuk`] ? (
                    <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-center text-slate-500 text-[11px] flex items-center justify-center gap-2">
                      <ImageOff className="w-4 h-4" /> Foto presensi masuk tidak dapat dimuat.
                    </div>
                  ) : (
                    <div
                      onClick={() => setZoomPhotoUrl(visibleSelectedRecord.foto_masuk)}
                      className="relative cursor-pointer group rounded-xl overflow-hidden border border-emerald-500/60 bg-slate-950"
                    >
                      <img
                        src={visibleSelectedRecord.foto_masuk}
                        alt="Foto Masuk"
                        onError={() => markImageBroken(`${visibleSelectedRecord.id}-detail-masuk`)}
                        className="w-full h-44 object-contain group-hover:scale-102 transition"
                      />
                      <div className="absolute bottom-1 right-2 bg-black/70 px-2 py-0.5 rounded text-[9px] text-slate-300">
                        Klik untuk zoom
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-center text-slate-500 text-[11px]">
                  Tidak ada foto selfie presensi masuk (Presensi GPS).
                </div>
              )}

              {/* FOTO PRESENSI PULANG */}
              {visibleSelectedRecord.foto_pulang ? (
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-blue-400 text-[11px] font-bold flex items-center gap-1">
                      <Camera className="w-3 h-3 shrink-0" /> FOTO PRESENSI PULANG ({visibleSelectedRecord.jam_pulang || '--:--'})
                    </span>
                    {!brokenPhotoKeys[`${visibleSelectedRecord.id}-detail-pulang`] && (
                      <button
                        onClick={() => setZoomPhotoUrl(visibleSelectedRecord.foto_pulang)}
                        className="text-[10px] text-blue-400 hover:underline flex items-center gap-1"
                      >
                        <Maximize2 className="w-3 h-3" /> Perbesar
                      </button>
                    )}
                  </div>
                  {brokenPhotoKeys[`${visibleSelectedRecord.id}-detail-pulang`] ? (
                    <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-center text-slate-500 text-[11px] flex items-center justify-center gap-2">
                      <ImageOff className="w-4 h-4" /> Foto presensi pulang tidak dapat dimuat.
                    </div>
                  ) : (
                    <div
                      onClick={() => setZoomPhotoUrl(visibleSelectedRecord.foto_pulang)}
                      className="relative cursor-pointer group rounded-xl overflow-hidden border border-blue-500/60 bg-slate-950"
                    >
                      <img
                        src={visibleSelectedRecord.foto_pulang}
                        alt="Foto Pulang"
                        onError={() => markImageBroken(`${visibleSelectedRecord.id}-detail-pulang`)}
                        className="w-full h-44 object-contain group-hover:scale-102 transition"
                      />
                      <div className="absolute bottom-1 right-2 bg-black/70 px-2 py-0.5 rounded text-[9px] text-slate-300">
                        Klik untuk zoom
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                visibleSelectedRecord.jam_pulang && (
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-center text-slate-500 text-[11px]">
                    Tidak ada foto selfie presensi pulang (Presensi GPS).
                  </div>
                )
              )}
            </div>

            <button
              onClick={() => setSelectedRecord(null)}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs transition"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen Photo Zoom Lightbox */}
      {zoomPhotoUrl && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/95 p-4 animate-in fade-in"
          onClick={() => setZoomPhotoUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[90vh] w-full flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setZoomPhotoUrl(null)}
              className="self-end mb-2 text-white hover:text-slate-300 font-bold p-1.5 bg-slate-800 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={zoomPhotoUrl}
              alt="Perbesaran Foto"
              onError={() => setZoomPhotoUrl(null)}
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
                onClick={() => setZoomPhotoUrl(null)}
                className="py-1.5 px-3 bg-slate-800 text-slate-200 text-xs font-semibold rounded-xl"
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
