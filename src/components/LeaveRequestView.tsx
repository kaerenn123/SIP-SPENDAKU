import React, { useState } from 'react';
import { FileSpreadsheet, Plus, CheckCircle2, Clock, XCircle, FileText, Upload, Calendar } from 'lucide-react';
import { Profile, LeaveRequest, LeaveType } from '../types';
import { getTodayDateString } from '../lib/mockData';
import { isRecordOwnedByUser } from '../lib/userMatch';

interface LeaveRequestViewProps {
  currentUser: Profile;
  leaveRequests: LeaveRequest[];
  onSubmitLeave: (
    jenis: LeaveType,
    tanggalMulai: string,
    tanggalSelesai: string,
    alasan: string,
    dokumen: string | null
  ) => void;
  onApproveLeave?: (requestId: string, status: 'Disetujui' | 'Ditolak', catatanAdmin: string) => void;
}

export const LeaveRequestView: React.FC<LeaveRequestViewProps> = ({
  currentUser,
  leaveRequests,
  onSubmitLeave,
  onApproveLeave
}) => {
  const [showForm, setShowForm] = useState<boolean>(false);
  const [jenis, setJenis] = useState<LeaveType>('Sakit');
  const [tanggalMulai, setTanggalMulai] = useState<string>(getTodayDateString());
  const [tanggalSelesai, setTanggalSelesai] = useState<string>(getTodayDateString());
  const [alasan, setAlasan] = useState<string>('');
  const [fileName, setFileName] = useState<string | null>(null);

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAdmin = currentUser.role === 'admin';
  const myRequests = (
    isAdmin
      ? leaveRequests
      : leaveRequests.filter(l => isRecordOwnedByUser(l, currentUser))
  ).slice().sort((a, b) => (b.tanggal_mulai || '').localeCompare(a.tanggal_mulai || ''));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alasan.trim()) return;
    if (tanggalSelesai < tanggalMulai) {
      setErrorMsg('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setErrorMsg(null);

    onSubmitLeave(jenis, tanggalMulai, tanggalSelesai, alasan.trim(), fileName);

    setSuccessMsg('Pengajuan izin/sakit/dinas berhasil dikirim ke Admin!');
    setShowForm(false);
    setTanggalMulai(getTodayDateString());
    setTanggalSelesai(getTodayDateString());
    setAlasan('');
    setFileName(null);

    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      setFileName(file.name);
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-4xl mx-auto pb-10 animate-in fade-in text-slate-800">
      {/* Title Header Bento Card */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-3xl p-5 sm:p-6 text-white shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <span className="text-[10px] text-blue-400 font-bold uppercase tracking-widest bg-blue-500/20 px-2.5 py-0.5 rounded-full border border-blue-500/30">
            PERIZINAN PEGAWAI
          </span>
          <h2 className="text-lg sm:text-xl font-black text-white mt-2">Pengajuan Izin, Sakit & Dinas</h2>
          <p className="text-xs text-slate-300 mt-0.5">SMP Negeri 2 Kuningan</p>
        </div>

        <button
          onClick={() => setShowForm(!showForm)}
          className="py-2.5 sm:py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl flex items-center gap-2 shadow-md shadow-blue-900/30 transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          Buat Pengajuan
        </button>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-medium">{successMsg}</span>
        </div>
      )}

      {/* Submission Form Bento Card */}
      {showForm && (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-4 animate-in slide-in-from-top-4">
          <h3 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-3">
            Formulir Pengajuan Izin / Sakit / Dinas Luar
          </h3>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 text-xs">
            <div>
              <label className="text-slate-700 font-bold block mb-1">Jenis Pengajuan:</label>
              <select
                value={jenis}
                onChange={(e) => setJenis(e.target.value as LeaveType)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none"
              >
                <option value="Sakit">Sakit (Melampirkan Surat Dokter)</option>
                <option value="Izin">Izin Keperluan Pribadi</option>
                <option value="Dinas">Dinas Luar / Pelatihan Sekolah</option>
                <option value="Cuti">Cuti Pegawai</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-700 font-bold block mb-1">Tanggal Mulai:</label>
                <input
                  type="date"
                  value={tanggalMulai}
                  onChange={(e) => {
                    setTanggalMulai(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">Tanggal Selesai:</label>
                <input
                  type="date"
                  value={tanggalSelesai}
                  onChange={(e) => {
                    setTanggalSelesai(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-2xl font-medium">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="text-slate-700 font-bold block mb-1">Alasan Pengajuan:</label>
              <textarea
                required
                rows={3}
                placeholder="Jelaskan alasan dan keperluan pengajuan secara ringkas..."
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3.5 text-slate-800 outline-none"
              ></textarea>
            </div>

            <div>
              <label className="text-slate-700 font-bold block mb-1">Unggah Dokumen Pendukung (Foto/PDF):</label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="cursor-pointer bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition shrink-0">
                  <Upload className="w-4 h-4 text-blue-600 shrink-0" />
                  Pilih Document / Foto Surat
                  <input type="file" onChange={handleFileChange} className="hidden" />
                </label>
                {fileName && <span className="text-xs text-blue-600 font-mono font-bold truncate max-w-full">{fileName}</span>}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold shadow-md shadow-blue-200"
              >
                Kirim Pengajuan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* List of Leave Requests Bento Card */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 shadow-sm flex flex-col gap-4">
        <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-3">
          {isAdmin ? 'Daftar Pengajuan Perizinan Pegawai' : 'Daftar Pengajuan Perizinan Saya'}
        </h3>

        {myRequests.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-xs">
            Belum ada pengajuan izin yang pernah dikirim.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {myRequests.map((req, idx) => (
              <div key={`${req.id}-${idx}`} className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0 flex-1 w-full">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-xs text-slate-900">{req.jenis}</span>
                    {isAdmin && req.user_name && (
                      <span className="text-[11px] font-semibold text-blue-700">
                        • {req.user_name}
                      </span>
                    )}
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      req.status === 'Disetujui'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : req.status === 'Ditolak'
                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-amber-100 text-amber-800 border border-amber-200'
                    }`}>
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 break-words">{req.alasan}</p>
                  <span className="text-[10px] text-slate-400 font-mono break-words">
                    Periode: {req.tanggal_mulai} s.d {req.tanggal_selesai} • Lampiran: {req.dokumen || 'Tidak ada'}
                  </span>
                  {req.catatan_admin && (
                    <p className="text-[11px] text-amber-900 italic bg-amber-50 border border-amber-200 p-2 rounded-xl mt-1 font-medium">
                      Catatan Admin: {req.catatan_admin}
                    </p>
                  )}
                </div>

                {currentUser.role === 'admin' && req.status === 'Menunggu' && onApproveLeave && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      onClick={() => onApproveLeave(req.id, 'Ditolak', 'Ditolak admin')}
                      className="py-1.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold border border-rose-200 transition"
                    >
                      Tolak
                    </button>
                    <button
                      onClick={() => onApproveLeave(req.id, 'Disetujui', 'Disetujui admin')}
                      className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
                    >
                      Setujui
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
