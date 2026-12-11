import { Profile, UserPosition, UserRole } from '../types';

export type CsvImportRowStatus = 'ready' | 'skipped' | 'failed';

export interface CsvImportPreviewRow {
  rowNumber: number;
  rawNama: string;
  rawNip: string;
  rawJabatan: string;
  rawRole: string;
  nama: string;
  nip: string; // Always TEXT/STRING, never converted to Number; '' if empty
  jabatan: UserPosition;
  role: UserRole;
  roleLabel: string;
  status: CsvImportRowStatus;
  reason?: string;
}

export interface CsvParseResult {
  headers: string[];
  rows: CsvImportPreviewRow[];
  readyCount: number;
  skippedCount: number;
  failedCount: number;
  headerError?: string;
}

export interface BulkImportExecutionResult {
  importedCount: number;
  skippedCount: number;
  failedCount: number;
  importedProfiles: Profile[];
  skippedRows: { rowNumber: number; nama: string; nip: string; reason: string }[];
  failedRows: { rowNumber: number; nama: string; nip: string; reason: string }[];
  supabaseSynced: boolean;
  supabaseMessage: string;
}

/**
 * Generates a valid UUID v4 string (compatible with PostgreSQL UUID and TEXT columns).
 */
export function generateProfileUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Detects delimiter (comma vs semicolon) from the first non-empty line outside quotes.
 */
function detectDelimiter(headerLine: string): ',' | ';' {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ',') commas++;
      else if (ch === ';') semicolons++;
    }
  }
  return semicolons > commas ? ';' : ',';
}

/**
 * RFC-4180 compliant CSV parser that preserves all values strictly as strings.
 */
export function parseRawCsv(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, ''); // Strip UTF-8 BOM
  const firstNewlineIdx = cleanText.search(/\r?\n/);
  const firstLine = firstNewlineIdx === -1 ? cleanText : cleanText.slice(0, firstNewlineIdx);
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++; // Skip escaped quote
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Filter out completely empty trailing/blank lines
  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

/**
 * Normalizes NIP as string for duplicate comparison without altering the stored display text.
 */
export function normalizeNipKey(nip: string): string {
  return (nip || '').replace(/[\s.-]+/g, '').trim();
}

/**
 * Checks if NIP value appears corrupted into scientific notation by spreadsheet software.
 */
function isScientificNotation(value: string): boolean {
  const v = value.trim().replace(',', '.');
  return /^\d+(\.\d+)?[eE][+-]?\d+$/.test(v);
}

/**
 * Cleans stringified NIP safely (strips leading apostrophe used in Excel text cells like `'1969...`).
 */
function cleanNipText(rawNip: string): string {
  let text = (rawNip || '').trim();
  if (text.startsWith("'")) {
    text = text.slice(1).trim();
  }
  // Remove invisible zero-width chars
  text = text.replace(/[\u200B-\u200D\uFEFF]/g, '');
  if (text === '-' || text.toLowerCase() === 'null' || text.toLowerCase() === 'n/a') {
    return '';
  }
  return text;
}

/**
 * Maps CSV Role strings into SIP-SPENDAKU UserRole while respecting access control rules:
 * - guru_tu / Guru (Pendidik) / Tenaga Kependidikan -> 'guru' or 'tu' (Guru/TU access)
 * - kepala_sekolah / Kepala Sekolah -> 'kepala_sekolah' (read-only executive access)
 * - operator / admin -> 'admin' (system management role)
 */
export function mapCsvRoleToUserRole(
  rawRole: string,
  rawJabatan: string
): { role: UserRole | null; roleLabel: string } {
  const r = (rawRole || '').trim().toLowerCase();
  const j = (rawJabatan || '').trim().toLowerCase();

  if (!r) {
    return { role: null, roleLabel: 'Tidak Valid' };
  }

  if (
    r === 'kepala_sekolah' ||
    r === 'kepala sekolah' ||
    r === 'kepsek' ||
    r === 'kapsek' ||
    r.includes('kepala sekolah')
  ) {
    return { role: 'kepala_sekolah', roleLabel: 'kepala_sekolah (Read-Only)' };
  }

  if (
    r === 'operator' ||
    r === 'operator sekolah' ||
    r === 'admin' ||
    r === 'administrator' ||
    r.includes('operator')
  ) {
    return { role: 'admin', roleLabel: 'admin (Kelola Sistem)' };
  }

  if (r === 'guru_tu' || r === 'guru/tu' || r === 'guru & tu' || r === 'guru dan tu') {
    const isTuJabatan =
      j.includes('tu') ||
      j.includes('tata usaha') ||
      j.includes('administrasi') ||
      j.includes('keuangan') ||
      j.includes('perpustakaan') ||
      j.includes('pustakawan') ||
      j.includes('penjaga');
    return {
      role: isTuJabatan ? 'tu' : 'guru',
      roleLabel: isTuJabatan ? 'guru_tu (Staf TU)' : 'guru_tu (Guru)'
    };
  }

  if (
    r === 'tu' ||
    r === 'tata usaha' ||
    r === 'tenaga kependidikan' ||
    r === 'tenaga administrasi' ||
    r.includes('kependidikan') ||
    r.includes('tata usaha') ||
    r.includes('administrasi') ||
    r.includes('staf')
  ) {
    return { role: 'tu', roleLabel: 'guru_tu (Tenaga Kependidikan / TU)' };
  }

  if (r === 'guru' || r === 'guru (pendidik)' || r === 'pendidik' || r.includes('guru')) {
    return { role: 'guru', roleLabel: 'guru_tu (Guru / Pendidik)' };
  }

  return { role: null, roleLabel: rawRole };
}

function mapCsvJabatan(rawJabatan: string, rawFallbackPtk: string, role: UserRole | null): UserPosition {
  const cleaned = (rawJabatan || '').trim() || (rawFallbackPtk || '').trim();
  if (cleaned) {
    return cleaned as UserPosition;
  }
  if (role === 'kepala_sekolah') return 'Kepala Sekolah';
  if (role === 'admin') return 'Admin';
  if (role === 'tu') return 'Staf Administrasi';
  return 'Guru Mata Pelajaran';
}

/**
 * Parses and validates CSV text against existing profiles (and intra-CSV duplicates).
 */
export function parseAndValidateImportCsv(
  csvText: string,
  existingProfiles: Profile[]
): CsvParseResult {
  const matrix = parseRawCsv(csvText);
  if (matrix.length === 0) {
    return {
      headers: [],
      rows: [],
      readyCount: 0,
      skippedCount: 0,
      failedCount: 0,
      headerError: 'File CSV kosong atau tidak memiliki data.'
    };
  }

  const headers = matrix[0].map((h) => h.trim());
  const lowerHeaders = headers.map((h) => h.toLowerCase());

  const findColIdx = (candidates: string[]) =>
    lowerHeaders.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const namaIdx = findColIdx(['nama lengkap', 'nama pegawai', 'nama']);
  const nipIdx = findColIdx(['nip / nuptk', 'nip/nuptk', 'nip', 'nuptk']);
  const jabatanIdx = findColIdx(['jabatan']);
  const jabatanPtkIdx = findColIdx(['jabatan ptk']);
  const roleIdx = findColIdx(['role akses', 'hak akses', 'role']);

  if (namaIdx === -1 || roleIdx === -1) {
    return {
      headers,
      rows: [],
      readyCount: 0,
      skippedCount: 0,
      failedCount: 0,
      headerError:
        'Kolom wajib tidak lengkap. Pastikan header CSV minimal memiliki kolom: Nama, NIP, Jabatan, dan Role (atau Role Akses).'
    };
  }

  // Track existing NIPs and Names (for empty-NIP duplicate prevention)
  const existingNipSet = new Set<string>();
  const existingNameSet = new Set<string>();
  existingProfiles.forEach((p) => {
    const k = normalizeNipKey(p.nip);
    if (k) existingNipSet.add(k);
    if (p.nama) existingNameSet.add(p.nama.trim().toLowerCase());
  });

  const seenCsvNipSet = new Set<string>();
  const seenCsvNameSet = new Set<string>();

  const previewRows: CsvImportPreviewRow[] = [];

  for (let rIdx = 1; rIdx < matrix.length; rIdx++) {
    const cells = matrix[rIdx];
    const rowNumber = rIdx + 1;

    const rawNama = (cells[namaIdx] ?? '').trim();
    const rawNip = nipIdx !== -1 ? (cells[nipIdx] ?? '').trim() : '';
    const rawJabatan = jabatanIdx !== -1 ? (cells[jabatanIdx] ?? '').trim() : '';
    const rawJabatanPtk = jabatanPtkIdx !== -1 ? (cells[jabatanPtkIdx] ?? '').trim() : '';
    const rawRole = (cells[roleIdx] ?? '').trim();

    const cleanedNip = cleanNipText(rawNip);
    const nipKey = normalizeNipKey(cleanedNip);
    const { role, roleLabel } = mapCsvRoleToUserRole(rawRole, rawJabatan || rawJabatanPtk);
    const mappedJabatan = mapCsvJabatan(rawJabatan, rawJabatanPtk, role);

    // 1. Validate Name
    if (!rawNama) {
      previewRows.push({
        rowNumber,
        rawNama,
        rawNip,
        rawJabatan,
        rawRole,
        nama: '(Tanpa Nama)',
        nip: cleanedNip,
        jabatan: mappedJabatan,
        role: role || 'guru',
        roleLabel,
        status: 'failed',
        reason: 'Kolom Nama kosong.'
      });
      continue;
    }

    // 2. Validate Scientific Notation on NIP
    if (cleanedNip && isScientificNotation(cleanedNip)) {
      previewRows.push({
        rowNumber,
        rawNama,
        rawNip,
        rawJabatan,
        rawRole,
        nama: rawNama,
        nip: cleanedNip,
        jabatan: mappedJabatan,
        role: role || 'guru',
        roleLabel,
        status: 'failed',
        reason: `NIP "${cleanedNip}" berupa notasi ilmiah. Ubah format kolom NIP menjadi TEXT sebelum ekspor CSV.`
      });
      continue;
    }

    // 3. Validate Role
    if (!role) {
      previewRows.push({
        rowNumber,
        rawNama,
        rawNip,
        rawJabatan,
        rawRole,
        nama: rawNama,
        nip: cleanedNip,
        jabatan: mappedJabatan,
        role: 'guru',
        roleLabel: rawRole || 'Kosong',
        status: 'failed',
        reason: rawRole
          ? `Role "${rawRole}" tidak dikenali (gunakan: guru_tu, Guru (Pendidik), Tenaga Kependidikan, kepala_sekolah, atau admin).`
          : 'Kolom Role kosong.'
      });
      continue;
    }

    // 4. Duplicate NIP check (only when NIP is non-empty; empty NIP stays '' and is NOT fabricated)
    if (nipKey) {
      if (existingNipSet.has(nipKey)) {
        previewRows.push({
          rowNumber,
          rawNama,
          rawNip,
          rawJabatan,
          rawRole,
          nama: rawNama,
          nip: cleanedNip,
          jabatan: mappedJabatan,
          role,
          roleLabel,
          status: 'skipped',
          reason: `NIP ${cleanedNip} sudah terdaftar di sistem.`
        });
        continue;
      }

      if (seenCsvNipSet.has(nipKey)) {
        previewRows.push({
          rowNumber,
          rawNama,
          rawNip,
          rawJabatan,
          rawRole,
          nama: rawNama,
          nip: cleanedNip,
          jabatan: mappedJabatan,
          role,
          roleLabel,
          status: 'skipped',
          reason: `NIP ${cleanedNip} duplikat di dalam file CSV.`
        });
        continue;
      }

      seenCsvNipSet.add(nipKey);
    } else {
      // Empty NIP: check duplicate by exact Name to avoid duplicate inserts on re-import
      const nameKey = rawNama.toLowerCase();
      if (existingNameSet.has(nameKey)) {
        previewRows.push({
          rowNumber,
          rawNama,
          rawNip,
          rawJabatan,
          rawRole,
          nama: rawNama,
          nip: '',
          jabatan: mappedJabatan,
          role,
          roleLabel,
          status: 'skipped',
          reason: `Pegawai "${rawNama}" (tanpa NIP) sudah terdaftar di sistem.`
        });
        continue;
      }

      if (seenCsvNameSet.has(nameKey)) {
        previewRows.push({
          rowNumber,
          rawNama,
          rawNip,
          rawJabatan,
          rawRole,
          nama: rawNama,
          nip: '',
          jabatan: mappedJabatan,
          role,
          roleLabel,
          status: 'skipped',
          reason: `Nama "${rawNama}" duplikat di dalam file CSV.`
        });
        continue;
      }

      seenCsvNameSet.add(nameKey);
    }

    previewRows.push({
      rowNumber,
      rawNama,
      rawNip,
      rawJabatan,
      rawRole,
      nama: rawNama,
      nip: cleanedNip,
      jabatan: mappedJabatan,
      role,
      roleLabel,
      status: 'ready'
    });
  }

  return {
    headers,
    rows: previewRows,
    readyCount: previewRows.filter((r) => r.status === 'ready').length,
    skippedCount: previewRows.filter((r) => r.status === 'skipped').length,
    failedCount: previewRows.filter((r) => r.status === 'failed').length
  };
}

/**
 * Generates a downloadable sample CSV template matching the expected columns.
 */
export function downloadImportCsvTemplate(): void {
  const csvContent = [
    'Nama,NIP,Jabatan,Role',
    '"Dr. Contoh Kepsek, M.Pd.",196908271997021002,Kepala Sekolah,kepala_sekolah',
    '"Ahmad Contoh, S.Pd.",197805162005011008,Guru Mata Pelajaran,guru_tu',
    '"Siti Contoh, S.E.",,Staf Administrasi,guru_tu'
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Template_Import_Pegawai_SIP_SPENDAKU.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
