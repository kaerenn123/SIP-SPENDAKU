import React, { useState, useRef } from 'react';
import {
  Upload,
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Database,
  RefreshCw,
  SkipForward
} from 'lucide-react';
import { Profile } from '../types';
import {
  BulkImportExecutionResult,
  CsvParseResult,
  downloadImportCsvTemplate,
  parseAndValidateImportCsv
} from '../lib/csvImport';
import { SupabaseService } from '../lib/supabaseService';
import { getSupabaseConfig } from '../lib/supabase';
import { ATTACHED_STAFF_CSV, ATTACHED_STAFF_CSV_FILENAME } from '../lib/attachedStaffSeed';

interface BulkImportUsersModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingProfiles: Profile[];
  onImportSuccess: (importedProfiles: Profile[]) => void;
}

export const BulkImportUsersModal: React.FC<BulkImportUsersModalProps> = ({
  isOpen,
  onClose,
  existingProfiles,
  onImportSuccess
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const [parseResult, setParseResult] = useState<CsvParseResult | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'ready' | 'skipped' | 'failed'>('all');
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [executionResult, setExecutionResult] = useState<BulkImportExecutionResult | null>(null);
  const [fileReadError, setFileReadError] = useState<string | null>(null);

  if (!isOpen) return null;

  const supabaseConfig = getSupabaseConfig();

  const resetModalState = () => {
    setFileName('');
    setParseResult(null);
    setPreviewFilter('all');
    setIsImporting(false);
    setExecutionResult(null);
    setFileReadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (isImporting) return;
    resetModalState();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileReadError(null);
    setExecutionResult(null);

    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setFileReadError('Harap pilih file berformat .csv (Comma-Separated Values).');
      return;
    }

    try {
      const text = await file.text();
      setFileName(file.name);
      const parsed = parseAndValidateImportCsv(text, existingProfiles);
      setParseResult(parsed);
      setPreviewFilter('all');
    } catch (err: any) {
      setFileReadError(err?.message || 'Gagal membaca file CSV yang dipilih.');
    }
  };

  const handleLoadAttachedCsv = () => {
    setFileReadError(null);
    setExecutionResult(null);
    setFileName(ATTACHED_STAFF_CSV_FILENAME);
    const parsed = parseAndValidateImportCsv(ATTACHED_STAFF_CSV, existingProfiles);
    setParseResult(parsed);
    setPreviewFilter('all');
  };

  const handleExecuteImport = async () => {
    if (!parseResult || parseResult.readyCount === 0 || isImporting) return;

    setIsImporting(true);
    try {
      const result = await SupabaseService.bulkImportProfiles(parseResult.rows, existingProfiles);
      setExecutionResult(result);
      if (result.importedProfiles.length > 0) {
        onImportSuccess(result.importedProfiles);
      }
    } catch (err: any) {
      setExecutionResult({
        importedCount: 0,
        skippedCount: parseResult.skippedCount,
        failedCount: parseResult.readyCount + parseResult.failedCount,
        importedProfiles: [],
        skippedRows: parseResult.rows
          .filter((r) => r.status === 'skipped')
          .map((r) => ({ rowNumber: r.rowNumber, nama: r.nama, nip: r.nip, reason: r.reason || 'Duplikat' })),
        failedRows: [
          {
            rowNumber: 0,
            nama: 'Proses Import',
            nip: '',
            reason: err?.message || 'Terjadi kesalahan saat menyimpan data ke Supabase.'
          }
        ],
        supabaseSynced: false,
        supabaseMessage: err?.message || 'Proses import gagal.'
      });
    } finally {
      setIsImporting(false);
    }
  };

  const filteredPreviewRows = parseResult
    ? parseResult.rows.filter((r) => previewFilter === 'all' || r.status === previewFilter)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto animate-in fade-in">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 text-slate-800 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto my-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">Import Data Pegawai Massal (CSV)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Unggah file CSV berisi data Guru &amp; TU untuk mengimpor profil secara otomatis tanpa membuat kredensial login.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isImporting}
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Connection & Policy Info */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50 border border-slate-200/90 rounded-2xl p-3 text-[11px]">
          <div className="flex items-center gap-2 text-slate-700">
            <Database
              className={`w-4 h-4 shrink-0 ${supabaseConfig.configured ? 'text-emerald-600' : 'text-amber-600'}`}
            />
            <span>
              Status Database:{' '}
              <strong className={supabaseConfig.configured ? 'text-emerald-700' : 'text-amber-700'}>
                {supabaseConfig.configured
                  ? 'Terhubung ke Supabase (tabel profiles)'
                  : 'Mode Lokal (Supabase belum dikonfigurasi di Pengaturan)'}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleLoadAttachedCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-[11px] transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Muat {ATTACHED_STAFF_CSV_FILENAME}
            </button>

            <button
              type="button"
              onClick={downloadImportCsvTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-bold text-[11px] transition"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              Unduh Template CSV
            </button>
          </div>
        </div>

        {/* STEP 1 / FILE PICKER (Hidden once execution result is shown unless user imports another file) */}
        {!executionResult && (
          <div className="flex flex-col gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/70 hover:bg-blue-50/40 rounded-2xl p-5 text-center cursor-pointer transition flex flex-col items-center gap-2"
            >
              <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {fileName ? `File dipilih: ${fileName}` : 'Klik di sini untuk memilih file CSV Guru & TU'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Mendukung kolom <strong>Nama</strong>, <strong>NIP</strong> (teks/kosong), <strong>Jabatan</strong>, dan{' '}
                  <strong>Role / Role Akses</strong>
                </p>
              </div>
            </div>

            {fileReadError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{fileReadError}</span>
              </div>
            )}

            {parseResult?.headerError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{parseResult.headerError}</span>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: PREVIEW TABLE BEFORE SAVING */}
        {parseResult && !parseResult.headerError && !executionResult && (
          <div className="flex flex-col gap-3">
            {/* Summary Counters & Filter Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewFilter('all')}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                    previewFilter === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Semua ({parseResult.rows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFilter('ready')}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                    previewFilter === 'ready'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  Siap Diimpor ({parseResult.readyCount})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFilter('skipped')}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                    previewFilter === 'skipped'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  Dilewati ({parseResult.skippedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFilter('failed')}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                    previewFilter === 'failed'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  Gagal ({parseResult.failedCount})
                </button>
              </div>

              <span className="text-[11px] text-slate-500">
                *NIP kosong tetap dibiarkan kosong &amp; tanpa password otomatis
              </span>
            </div>

            {/* Preview Table */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="max-h-72 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase font-bold sticky top-0 z-10">
                    <tr>
                      <th className="p-2.5 border-b border-slate-200">Baris</th>
                      <th className="p-2.5 border-b border-slate-200">Nama</th>
                      <th className="p-2.5 border-b border-slate-200">NIP (Teks)</th>
                      <th className="p-2.5 border-b border-slate-200">Jabatan</th>
                      <th className="p-2.5 border-b border-slate-200">Hak Akses</th>
                      <th className="p-2.5 border-b border-slate-200">Status &amp; Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPreviewRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-400 text-xs">
                          Tidak ada data pada filter ini.
                        </td>
                      </tr>
                    ) : (
                      filteredPreviewRows.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={
                            row.status === 'failed'
                              ? 'bg-rose-50/40'
                              : row.status === 'skipped'
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50'
                          }
                        >
                          <td className="p-2.5 font-mono text-slate-400 text-[11px]">#{row.rowNumber}</td>
                          <td className="p-2.5 font-bold text-slate-900">{row.nama}</td>
                          <td className="p-2.5 font-mono text-[11px] text-slate-700">
                            {row.nip ? row.nip : <span className="italic text-slate-400 font-sans">Kosong</span>}
                          </td>
                          <td className="p-2.5 text-slate-700">{row.jabatan}</td>
                          <td className="p-2.5">
                            <span
                              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                row.role === 'kepala_sekolah'
                                  ? 'bg-amber-100 text-amber-900 border-amber-200'
                                  : row.role === 'admin'
                                  ? 'bg-blue-100 text-blue-800 border-blue-200'
                                  : row.role === 'tu'
                                  ? 'bg-purple-100 text-purple-800 border-purple-200'
                                  : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {row.roleLabel}
                            </span>
                          </td>
                          <td className="p-2.5 text-[11px]">
                            {row.status === 'ready' ? (
                              <span className="text-emerald-700 font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Siap Diimpor
                              </span>
                            ) : row.status === 'skipped' ? (
                              <span className="text-amber-700 font-medium flex items-start gap-1">
                                <SkipForward className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>Dilewati: {row.reason}</span>
                              </span>
                            ) : (
                              <span className="text-rose-700 font-medium flex items-start gap-1">
                                <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>Gagal: {row.reason}</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: EXECUTION SUMMARY RESULT */}
        {executionResult && (
          <div className="flex flex-col gap-4 animate-in fade-in">
            <div
              className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2.5 ${
                executionResult.importedCount > 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {executionResult.importedCount > 0 ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              )}
              <div>
                <p className="font-bold">Proses Import Data Massal Selesai</p>
                <p className="text-[11px] mt-0.5">{executionResult.supabaseMessage}</p>
              </div>
            </div>

            {/* 3 Result Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-center">
                <span className="text-[11px] font-bold text-emerald-700 uppercase block">Berhasil Diimpor</span>
                <span className="text-2xl font-black font-mono text-emerald-800 mt-1 block">
                  {executionResult.importedCount}
                </span>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-center">
                <span className="text-[11px] font-bold text-amber-700 uppercase block">Dilewati</span>
                <span className="text-2xl font-black font-mono text-amber-800 mt-1 block">
                  {executionResult.skippedCount}
                </span>
              </div>
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 text-center">
                <span className="text-[11px] font-bold text-rose-700 uppercase block">Gagal</span>
                <span className="text-2xl font-black font-mono text-rose-800 mt-1 block">
                  {executionResult.failedCount}
                </span>
              </div>
            </div>

            {/* Detailed Failures & Skipped Reasons */}
            {(executionResult.failedRows.length > 0 || executionResult.skippedRows.length > 0) && (
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="bg-slate-100 px-3.5 py-2 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                  Rincian Data Dilewati &amp; Gagal Beserta Alasannya
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {executionResult.failedRows.map((f, idx) => (
                    <div key={`fail-${idx}`} className="p-3 bg-rose-50/50 flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-rose-900">
                          {f.rowNumber > 0 ? `Baris #${f.rowNumber} • ` : ''}
                          {f.nama} {f.nip ? `(${f.nip})` : ''}
                        </p>
                        <p className="text-[11px] text-rose-700 mt-0.5">{f.reason}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold shrink-0">
                        Gagal
                      </span>
                    </div>
                  ))}

                  {executionResult.skippedRows.map((s, idx) => (
                    <div key={`skip-${idx}`} className="p-3 bg-amber-50/40 flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-slate-800">
                          Baris #{s.rowNumber} • {s.nama} {s.nip ? `(${s.nip})` : ''}
                        </p>
                        <p className="text-[11px] text-amber-800 mt-0.5">{s.reason}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                        Dilewati
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          {executionResult ? (
            <>
              <button
                type="button"
                onClick={resetModalState}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition"
              >
                Import File Lain
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-bold shadow-md shadow-blue-200 transition"
              >
                Selesai &amp; Lihat Daftar Pegawai
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isImporting}
                onClick={handleClose}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!parseResult || parseResult.readyCount === 0 || isImporting}
                onClick={handleExecuteImport}
                className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold shadow-md shadow-emerald-200 flex items-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isImporting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Menyimpan ke Database...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    Import &amp; Simpan ({parseResult?.readyCount || 0} Data)
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
