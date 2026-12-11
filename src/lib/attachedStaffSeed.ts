import { Profile } from '../types';
import { parseAndValidateImportCsv } from './csvImport';

export const ATTACHED_STAFF_CSV_FILENAME = 'Data_Siap_Input.csv';

export const ATTACHED_STAFF_CSV = `Nama,NIP,Role Akses,Jabatan,Jabatan PTK (Sumber)
"Dr. Ariyanto, S.Pd., M.Pd.",196908271997021002,Kepala Sekolah,Kepala Sekolah,Kepala Sekolah
"H. Ugin Lugina, S.Pd.",196801301990031004,Guru (Pendidik),Guru Mata Pelajaran,Guru IPS
Dra. Susi Susilawati,196802071993032007,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Sunda
"Neli Setiawati, M.M.Pd.",196803291991032002,Guru (Pendidik),Guru Mata Pelajaran,Guru Seni Budaya
"Yoyoh Sadiyah, S.Pd.",197010121994032005,Guru (Pendidik),Guru Mata Pelajaran,Guru Matematika
"Hj. Nur'aeni, S.Pd.",196703271995032002,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Inggris
"Hj. Titin Siti Maemunah, S.Pd.",197106241994122003,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Inggris
"Tita Heryawati, S.Pd.",196907231998012002,Guru (Pendidik),Guru Mata Pelajaran,Guru Penjasorkes
"Jajang Subagja, S.Pd. M.M.",197112311998021008,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Inggris
"Arif Hidayat, SE.",196905222003121004,Guru (Pendidik),Guru Mata Pelajaran,Guru IPS
"Hj. Siti Sondari, S.Pd.",197205222005012007,Guru (Pendidik),Guru Mata Pelajaran,Guru PPKN
"Ati Sulastri, S.Pd.",197105301994122002,Guru (Pendidik),Guru Mata Pelajaran,Guru IPA
"H. Jojo Johani, S.Si.",196808022000121005,Guru (Pendidik),Guru Mata Pelajaran,Guru Matematika
"Nonok Iim Imashayati, S.Pd.",197207162007012009,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Sunda
"Hj. Etin Nurhayati, S.Pd.",196805062007012007,Guru (Pendidik),Guru Mata Pelajaran,Guru IPA
"Enny Purnawati, S.Pd.",198201302006042015,Guru (Pendidik),Guru Mata Pelajaran,Guru IPS
"Titi Supartini, S.Pd",197112062007012003,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Indonesia
"H. Dadang Iskandar, S.Pd.",197707172008011006,Guru (Pendidik),Guru Mata Pelajaran,Guru IPS
"Sri Rahayu Yanuar, S.P.",197401172008012002,Guru (Pendidik),Guru Mata Pelajaran,Guru IPA
"Kristiana Handayani, S.Pd.",198005022008012007,Guru (Pendidik),Guru Mata Pelajaran,Guru IPA
"Tatang Rustandi, S.Pd.",197402082008011005,Guru (Pendidik),Guru Mata Pelajaran,Guru Matematika
"Nina Karlina, S.Pd.I.",198104142006042022,Guru (Pendidik),Guru Mata Pelajaran,Guru Agama Islam
"Diana Mukti, S.Pd.",197011132008011005,Guru (Pendidik),Guru BK,Guru Bimbingan Konseling
"Lindawati Tisnawerdaya, S.Pd.",196901282008012003,Guru (Pendidik),Guru Mata Pelajaran,Guru Seni Budaya
"Idi Rosidi, M.Pd.",198006252010011001,Guru (Pendidik),Guru Mata Pelajaran,Guru IPS
"Yanti Nuryanti, S.Pd.",197510132009022001,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Inggris
"Sulaeman, S.Ag.",196907052014071001,Guru (Pendidik),Guru Mata Pelajaran,Guru Agama Islam
"H. Toto Ali Tagora, S.Pd.",197303292021211001,Guru (Pendidik),Guru Mata Pelajaran,Guru TIK
"Ghifar Nur Hamzah, S.Pd.",199510172022211001,Guru (Pendidik),Guru Mata Pelajaran,Guru Matematika
"Feri Budiyanto, S.Pd. M.Pd.",198903232022211005,Guru (Pendidik),Guru Mata Pelajaran,Guru Penjasorkes
"Ririn Nurrohmah, S.Pd.",198904032022212010,Guru (Pendidik),Guru Mata Pelajaran,Guru Seni Budaya
"Lala Fatimah, S.Pd.",197907152022212013,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Indonesia
"Nono Sodikin, S.Pd.",197907282022211005,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Indonesia
"Muhammad Faizal Algatama, S.Pd.",199310112022211003,Guru (Pendidik),Guru Mata Pelajaran,Guru Penjasorkes
"Siti Halimah Sya'diyah, S.Pd.",199801182022212002,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Indonesia
"Agung Nugraha, S.Pd",198608122023211006,Guru (Pendidik),Guru Mata Pelajaran,Guru Penjasorkes
"Idin Muhidin, S.Pd.",199006102023211006,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Indonesia
"Dara Lugianawati, S.Pd.",199406062023212020,Guru (Pendidik),Guru Mata Pelajaran,Guru Matematika
"Muhamad Rifqi Fadlu Rahman, S.Pd.",199312312023211007,Guru (Pendidik),Guru Mata Pelajaran,Guru Agama Islam
"Irda Whardatunisa, S.Pd.",199210142025212106,Guru (Pendidik),Guru Mata Pelajaran,Guru IPA
"Selvia Sisca Lorena, S.Pd.",199405302025212081,Guru (Pendidik),Guru Mata Pelajaran,Guru IPA
"Rizqi Ridzaenudin Akhmad, S.Pd.",199304122025211105,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Indonesia
"Khairunisyah, S.Pd.",199208302025212091,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Inggris
"Meti Hamdiyanti, S.Pd.",199610232025212083,Guru (Pendidik),Guru Mata Pelajaran,Guru Matematika
"Muhammad Ilham Fajarudin, S.Pd.",200201012025211033,Guru (Pendidik),Guru Mata Pelajaran,Guru Seni Budaya
"Nadia Rahma Hanaum, S.Pd.",,Guru (Pendidik),Guru BK,Guru Bimbingan Konseling
"Murti Sari Dewi Agustiani, S.Pd.",,Guru (Pendidik),Guru BK,Guru Bimbingan Konseling
"Irma Amelia, S.Pd.",,Guru (Pendidik),Guru Mata Pelajaran,Guru IPA
"H. Moh. Badruzzaman, S.H.I., M.M.Pd.",,Guru (Pendidik),Guru Mata Pelajaran,Guru PPKN
"Afif Syarifudin, S.Pd.",198212202022211003,Guru (Pendidik),Guru Mata Pelajaran,Guru Bahasa Inggris
"Ibnu Tsanna Irfan Ridwanulloh, S.Pd.",199610012025211100,Guru (Pendidik),Guru BK,Guru Bimbingan Konseling
"Syafira Widya Pratiwi, S.Pd.",,Guru (Pendidik),Guru Mata Pelajaran,Guru IPA
"H. Diyan Periyatna, S.Kom.",198407292010011012,Guru (Pendidik),Guru Mata Pelajaran,Guru TIK
"Azahra Nur Khaifa, S.Pd.",,Guru (Pendidik),Guru Mata Pelajaran,Guru IPS
"Pipih Prihatiningsih, S.Pd.",197101112007012009,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
"Yayah Sanaliah, SE.",197212122007012011,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
"Heri Supriatna, SE.",197304121999031008,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
Eer Ernawati,198010092010012001,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
Zainal Aripin,197710172014091002,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
Agus Rohman,197308162025211039,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
Edwin Resmana,198305112025211001,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
Deni Sabadani S,197609192025211035,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
Eha Julaeha,197703112025212021,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
"Iyan Endrianti, SE.",199001312025212070,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
M. Mauludin,,Tenaga Kependidikan,Staf Administrasi,
Ano Suratno,198006032025211063,Tenaga Kependidikan,Staf Administrasi,Penjaga Sekolah
Feriyanto,198410302025211074,Tenaga Kependidikan,Staf Administrasi,Penjaga Sekolah
Endah Purnama Sari,199505142025212099,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
"Dhisa Pratiwi Animar, A.Ma.Pust.",198912072023212024,Tenaga Kependidikan,Staf Perpustakaan,Pustakawan
Nanang,,Tenaga Kependidikan,Staf Administrasi,Penjaga Sekolah
Pipin Supria,,Tenaga Kependidikan,Staf Administrasi,
Indra Susanto,197805302009011001,Tenaga Kependidikan,Staf Administrasi,Tenaga Administrasi Sekolah
NESA AZILMA DETIN NURISRAMIRAJDA,,Guru (Pendidik),Guru Mata Pelajaran,Guru Prakarya Dan Kewirausahaan`;

/**
 * Builds Profile entries from the attached CSV without overwriting duplicates and sets default password '123456'.
 */
export function buildAttachedStaffProfiles(existingProfiles: Profile[]): Profile[] {
  const parsed = parseAndValidateImportCsv(ATTACHED_STAFF_CSV, existingProfiles);
  return parsed.rows
    .filter((row) => row.status === 'ready')
    .map((row) => {
      const deterministicId = `c1a50000-0000-4000-8000-${String(row.rowNumber).padStart(12, '0')}`;
      return {
        id: deterministicId,
        user_id: deterministicId,
        nip: row.nip, // Empty string when missing, never auto-filled
        nama: row.nama,
        email: '', // No email invented
        password: '123456',
        jabatan: row.jabatan,
        role: row.role,
        nomor_telepon: '',
        foto: '', // Uses default system WhatsApp silhouette
        status_aktif: true,
        created_at: '2026-01-02T08:00:00Z'
      };
    });
}
