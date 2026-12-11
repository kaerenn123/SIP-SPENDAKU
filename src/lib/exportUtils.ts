import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { WorkSettings } from '../types';

export interface RecapPDFRow {
  no: number;
  nip: string;
  nama: string;
  jabatan: string;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  dinas: number;
  alpa: number;
  persentase?: number;
}

export interface ExportRecapPDFOptions {
  filename: string;
  title: string;
  periode: string;
  kategoriLabel: string;
  settings: WorkSettings;
  operatorName?: string;
  operatorNip?: string;
  rows: RecapPDFRow[];
}

/**
 * Downloads a string or array of objects as a CSV Excel file
 */
export function exportToCSV(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const processRow = (row: (string | number | null | undefined)[]) => {
    return row
      .map(val => {
        if (val === null || val === undefined) return '""';
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      })
      .join(',');
  };

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(processRow)].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates and downloads an official school attendance recap report as a .pdf file
 * complete with SMPN 2 Kuningan Kop Surat, AutoTable summary, totals, and signatures.
 */
export function exportOfficialRecapPDF(options: ExportRecapPDFOptions): string {
  const {
    filename,
    title,
    periode,
    kategoriLabel,
    settings,
    operatorName = 'Operator Sekolah',
    operatorNip = '-',
    rows
  } = options;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;

  // 1. Official Kop Surat (Letterhead)
  // Left emblem badge
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, 13, 18, 18, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('SMPN 2', marginX + 9, 21.5, { align: 'center' });
  doc.setFontSize(6.5);
  doc.text('KUNINGAN', marginX + 9, 25.5, { align: 'center' });

  // Center letterhead text
  const kopCenterX = pageWidth / 2 + 6;
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('PEMERINTAH KABUPATEN KUNINGAN', kopCenterX, 16, { align: 'center' });
  doc.text('DINAS PENDIDIKAN DAN KEBUDAYAAN', kopCenterX, 20.5, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(settings.nama_sekolah.toUpperCase(), kopCenterX, 26, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${settings.alamat_sekolah} | Email: info@smpn2kuningan.sch.id`, kopCenterX, 30.5, { align: 'center' });

  // Double horizontal line below letterhead
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(marginX, 34, pageWidth - marginX, 34);
  doc.setLineWidth(0.25);
  doc.line(marginX, 35.2, pageWidth - marginX, 35.2);

  // 2. Report Title & Period Metadata
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(title.toUpperCase(), pageWidth / 2, 43, { align: 'center' });

  const titleWidth = doc.getTextWidth(title.toUpperCase());
  doc.setLineWidth(0.35);
  doc.line(pageWidth / 2 - titleWidth / 2, 44.2, pageWidth / 2 + titleWidth / 2, 44.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Periode: ${periode}   |   Kategori: ${kategoriLabel}`, pageWidth / 2, 49.5, { align: 'center' });

  // Totals calculation
  const totals = rows.reduce(
    (acc, r) => {
      acc.hadir += r.hadir;
      acc.terlambat += r.terlambat;
      acc.izin += r.izin;
      acc.sakit += r.sakit;
      acc.dinas += r.dinas;
      acc.alpa += r.alpa;
      return acc;
    },
    { hadir: 0, terlambat: 0, izin: 0, sakit: 0, dinas: 0, alpa: 0 }
  );

  const hasPercentage = rows.some(r => typeof r.persentase === 'number');
  const avgPercentage =
    hasPercentage && rows.length > 0
      ? Math.round(rows.reduce((sum, r) => sum + (r.persentase ?? 0), 0) / rows.length)
      : 0;

  // 3. Recap Table via jspdf-autotable
  const tableBody = rows.map(r => {
    const totalRow = r.hadir + r.terlambat + r.izin + r.sakit + r.dinas + r.alpa;
    const lastCol = typeof r.persentase === 'number' ? `${r.persentase}%` : String(totalRow);
    return [
      String(r.no),
      r.nip,
      r.nama,
      r.jabatan,
      String(r.hadir),
      String(r.terlambat),
      String(r.izin),
      String(r.sakit),
      String(r.dinas),
      String(r.alpa),
      lastCol
    ];
  });

  const totalAll =
    totals.hadir +
    totals.terlambat +
    totals.izin +
    totals.sakit +
    totals.dinas +
    totals.alpa;

  autoTable(doc, {
    startY: 54,
    margin: { left: marginX, right: marginX, bottom: 20 },
    head: [[
      'No',
      'NIP',
      'Nama Pegawai',
      'Jabatan',
      'Hadir',
      'Telat',
      'Izin',
      'Sakit',
      'Dinas',
      'Alpa',
      hasPercentage ? 'Hadir %' : 'Total'
    ]],
    body: tableBody,
    foot: [[
      '',
      '',
      'TOTAL KESELURUHAN',
      `${rows.length} Pegawai`,
      String(totals.hadir),
      String(totals.terlambat),
      String(totals.izin),
      String(totals.sakit),
      String(totals.dinas),
      String(totals.alpa),
      hasPercentage ? `${avgPercentage}%` : String(totalAll)
    ]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.4,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle'
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'left', cellWidth: 33 },
      2: { halign: 'left', cellWidth: 42, fontStyle: 'bold' },
      3: { halign: 'left', cellWidth: 32 },
      4: { halign: 'center', cellWidth: 10 },
      5: { halign: 'center', cellWidth: 10 },
      6: { halign: 'center', cellWidth: 9.5 },
      7: { halign: 'center', cellWidth: 10 },
      8: { halign: 'center', cellWidth: 10 },
      9: { halign: 'center', cellWidth: 9.5 },
      10: { halign: 'center', cellWidth: 10, fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'foot' && (data.column.index === 2 || data.column.index === 3)) {
        data.cell.styles.halign = 'left';
      }
    }
  });

  // 4. Signature Block (Tanda Tangan Resmi)
  const docWithTable = doc as unknown as { lastAutoTable?: { finalY: number } };
  let signY = (docWithTable.lastAutoTable?.finalY ?? 150) + 12;

  if (signY + 42 > pageHeight - 15) {
    doc.addPage();
    signY = 22;
  }

  const tanggalCetak = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const leftSignX = marginX + 34;
  const rightSignX = pageWidth - marginX - 36;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);

  // Left signature (Admin)
  doc.text('Mengetahui,', leftSignX, signY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text('Admin Sekolah', leftSignX, signY + 4.5, { align: 'center' });
  doc.text(operatorName, leftSignX, signY + 25, { align: 'center' });
  const opNameW = doc.getTextWidth(operatorName);
  doc.setLineWidth(0.25);
  doc.line(leftSignX - opNameW / 2, signY + 25.8, leftSignX + opNameW / 2, signY + 25.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NIP. ${operatorNip}`, leftSignX, signY + 29.8, { align: 'center' });

  // Right signature (Kepala Sekolah)
  doc.setFontSize(9);
  doc.text(`Kuningan, ${tanggalCetak}`, rightSignX, signY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text(`Kepala ${settings.nama_sekolah}`, rightSignX, signY + 4.5, { align: 'center' });
  doc.text(settings.nama_kepala_sekolah, rightSignX, signY + 25, { align: 'center' });
  const ksNameW = doc.getTextWidth(settings.nama_kepala_sekolah);
  doc.line(rightSignX - ksNameW / 2, signY + 25.8, rightSignX + ksNameW / 2, signY + 25.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NIP. ${settings.nip_kepala_sekolah}`, rightSignX, signY + 29.8, { align: 'center' });

  // 5. Page Footers
  const totalPages = doc.getNumberOfPages();
  const printedTimestamp = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  for (let pageIdx = 1; pageIdx <= totalPages; pageIdx++) {
    doc.setPage(pageIdx);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SIP-SPENDAKU — Sistem Informasi Presensi ${settings.nama_sekolah} • Dicetak ${printedTimestamp} WIB`,
      marginX,
      pageHeight - 8
    );
    doc.text(
      `Halaman ${pageIdx} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  doc.save(`${filename}.pdf`);
  const pdfBlob = doc.output('blob');
  return URL.createObjectURL(pdfBlob);
}

export interface ActivityRecapPDFRow {
  no: number;
  nip: string;
  nama: string;
  jabatan: string;
  totalJurnal: number;
  diverifikasi: number;
  menunggu: number;
  totalJam: number;
  terakhirLapor: string;
}

export interface ExportActivityRecapPDFOptions {
  filename: string;
  title: string;
  periode: string;
  kategoriLabel: string;
  settings: WorkSettings;
  operatorName?: string;
  operatorNip?: string;
  rows: ActivityRecapPDFRow[];
}

export function exportActivityRecapPDF(options: ExportActivityRecapPDFOptions): string {
  const {
    filename,
    title,
    periode,
    kategoriLabel,
    settings,
    operatorName = 'Operator Sekolah',
    operatorNip = '-',
    rows
  } = options;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;

  // Kop Surat
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, 13, 18, 18, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('SMPN 2', marginX + 9, 21.5, { align: 'center' });
  doc.setFontSize(6.5);
  doc.text('KUNINGAN', marginX + 9, 25.5, { align: 'center' });

  const kopCenterX = pageWidth / 2 + 6;
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('PEMERINTAH KABUPATEN KUNINGAN', kopCenterX, 16, { align: 'center' });
  doc.text('DINAS PENDIDIKAN DAN KEBUDAYAAN', kopCenterX, 20.5, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(settings.nama_sekolah.toUpperCase(), kopCenterX, 26, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${settings.alamat_sekolah} | Email: info@smpn2kuningan.sch.id`, kopCenterX, 30.5, { align: 'center' });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(marginX, 34, pageWidth - marginX, 34);
  doc.setLineWidth(0.25);
  doc.line(marginX, 35.2, pageWidth - marginX, 35.2);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(title.toUpperCase(), pageWidth / 2, 43, { align: 'center' });

  const titleWidth = doc.getTextWidth(title.toUpperCase());
  doc.setLineWidth(0.35);
  doc.line(pageWidth / 2 - titleWidth / 2, 44.2, pageWidth / 2 + titleWidth / 2, 44.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Periode: ${periode}   |   Kategori: ${kategoriLabel}`, pageWidth / 2, 49.5, { align: 'center' });

  const totals = rows.reduce(
    (acc, r) => {
      acc.totalJurnal += r.totalJurnal;
      acc.diverifikasi += r.diverifikasi;
      acc.menunggu += r.menunggu;
      acc.totalJam += r.totalJam;
      return acc;
    },
    { totalJurnal: 0, diverifikasi: 0, menunggu: 0, totalJam: 0 }
  );

  autoTable(doc, {
    startY: 54,
    margin: { left: marginX, right: marginX, bottom: 20 },
    head: [[
      'No',
      'NIP',
      'Nama Pegawai',
      'Jabatan',
      'Jurnal',
      'Terverifikasi',
      'Menunggu',
      'Durasi (Jam)',
      'Terakhir'
    ]],
    body: rows.map(r => [
      String(r.no),
      r.nip,
      r.nama,
      r.jabatan,
      String(r.totalJurnal),
      String(r.diverifikasi),
      String(r.menunggu),
      r.totalJam.toFixed(1),
      r.terakhirLapor || '-'
    ]),
    foot: [[
      '',
      '',
      'TOTAL KESELURUHAN',
      `${rows.length} Pegawai`,
      String(totals.totalJurnal),
      String(totals.diverifikasi),
      String(totals.menunggu),
      `${totals.totalJam.toFixed(1)} Jam`,
      ''
    ]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.3,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle'
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'left', cellWidth: 31 },
      2: { halign: 'left', cellWidth: 41, fontStyle: 'bold' },
      3: { halign: 'left', cellWidth: 30 },
      4: { halign: 'center', cellWidth: 13 },
      5: { halign: 'center', cellWidth: 18 },
      6: { halign: 'center', cellWidth: 15 },
      7: { halign: 'center', cellWidth: 15, fontStyle: 'bold' },
      8: { halign: 'center', cellWidth: 18 }
    },
    didParseCell: (data) => {
      if (data.section === 'foot' && (data.column.index === 2 || data.column.index === 3)) {
        data.cell.styles.halign = 'left';
      }
    }
  });

  const docWithTable = doc as unknown as { lastAutoTable?: { finalY: number } };
  let signY = (docWithTable.lastAutoTable?.finalY ?? 150) + 12;

  if (signY + 42 > pageHeight - 15) {
    doc.addPage();
    signY = 22;
  }

  const tanggalCetak = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const leftSignX = marginX + 34;
  const rightSignX = pageWidth - marginX - 36;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);

  doc.text('Mengetahui,', leftSignX, signY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text('Admin Sekolah', leftSignX, signY + 4.5, { align: 'center' });
  doc.text(operatorName, leftSignX, signY + 25, { align: 'center' });
  const opNameW = doc.getTextWidth(operatorName);
  doc.setLineWidth(0.25);
  doc.line(leftSignX - opNameW / 2, signY + 25.8, leftSignX + opNameW / 2, signY + 25.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NIP. ${operatorNip}`, leftSignX, signY + 29.8, { align: 'center' });

  doc.setFontSize(9);
  doc.text(`Kuningan, ${tanggalCetak}`, rightSignX, signY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text(`Kepala ${settings.nama_sekolah}`, rightSignX, signY + 4.5, { align: 'center' });
  doc.text(settings.nama_kepala_sekolah, rightSignX, signY + 25, { align: 'center' });
  const ksNameW = doc.getTextWidth(settings.nama_kepala_sekolah);
  doc.line(rightSignX - ksNameW / 2, signY + 25.8, rightSignX + ksNameW / 2, signY + 25.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NIP. ${settings.nip_kepala_sekolah}`, rightSignX, signY + 29.8, { align: 'center' });

  const totalPages = doc.getNumberOfPages();
  const printedTimestamp = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  for (let pageIdx = 1; pageIdx <= totalPages; pageIdx++) {
    doc.setPage(pageIdx);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SIP-SPENDAKU — Sistem Informasi Presensi ${settings.nama_sekolah} • Dicetak ${printedTimestamp} WIB`,
      marginX,
      pageHeight - 8
    );
    doc.text(
      `Halaman ${pageIdx} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  doc.save(`${filename}.pdf`);
  const pdfBlob = doc.output('blob');
  return URL.createObjectURL(pdfBlob);
}

/**
 * Prints an official report with SMPN 2 Kuningan Kop Surat (Letterhead)
 * using a hidden iframe so it works reliably even inside embedded frames without popup blockers.
 */
export function printOfficialReport(
  title: string,
  periode: string,
  settings: WorkSettings,
  contentHtml: string,
  operatorName = 'Operator Sekolah',
  operatorNip = '-',
  leftRoleLabel = 'Admin Sekolah',
  leftTopLabel = 'Mengetahui,'
) {
  const safeTitle = escapeHtml(title);
  const safePeriode = escapeHtml(periode);
  const safeSchoolName = escapeHtml(settings.nama_sekolah);
  const safeSchoolUpper = escapeHtml(settings.nama_sekolah.toUpperCase());
  const safeSchoolAddress = escapeHtml(settings.alamat_sekolah);
  const safeOperatorName = escapeHtml(operatorName);
  const safeOperatorNip = escapeHtml(operatorNip);
  const safeLeftRole = escapeHtml(leftRoleLabel);
  const safeLeftTop = leftTopLabel ? `<p>${escapeHtml(leftTopLabel)}</p>` : '';
  const safePrincipalName = escapeHtml(settings.nama_kepala_sekolah);
  const safePrincipalNip = escapeHtml(settings.nip_kepala_sekolah);

  const html = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>${safeTitle} - ${safeSchoolName}</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          margin: 20px 36px;
          color: #1a1a1a;
          line-height: 1.4;
        }
        .header-kop {
          display: flex;
          align-items: center;
          border-bottom: 3px double #000;
          padding-bottom: 12px;
          margin-bottom: 20px;
        }
        .kop-text {
          text-align: center;
          flex: 1;
        }
        .kop-text h3 {
          margin: 0;
          font-size: 13pt;
          font-weight: normal;
          letter-spacing: 1px;
        }
        .kop-text h2 {
          margin: 2px 0;
          font-size: 15pt;
          font-weight: bold;
          text-transform: uppercase;
        }
        .kop-text p {
          margin: 2px 0 0 0;
          font-size: 9pt;
          color: #333;
        }
        .report-title {
          text-align: center;
          margin: 18px 0;
        }
        .report-title h2 {
          margin: 0;
          font-size: 13pt;
          text-decoration: underline;
          text-transform: uppercase;
        }
        .report-title p {
          margin: 4px 0 0 0;
          font-size: 10pt;
          color: #555;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 15px;
          font-size: 9.5pt;
        }
        table, th, td {
          border: 1px solid #333;
        }
        th {
          background-color: #f2f2f2;
          padding: 7px 6px;
          text-align: center;
          font-weight: bold;
        }
        td {
          padding: 6px 8px;
        }
        .ttd-section {
          margin-top: 36px;
          display: flex;
          justify-content: space-between;
          font-size: 10pt;
        }
        .ttd-box {
          text-align: center;
          width: 240px;
        }
        .ttd-space {
          height: 60px;
        }
        @media print {
          @page { margin: 1.5cm; }
          body { margin: 0; }
        }
      </style>
    </head>
    <body>
      <div class="header-kop">
        <div style="width: 72px; height: 72px; background: #0f172a; border-radius: 14px; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; font-weight: bold; font-size: 12px; margin-right: 18px;">
          <span>SMPN 2</span>
          <span style="font-size: 9px; font-weight: normal;">KUNINGAN</span>
        </div>
        <div class="kop-text">
          <h3>PEMERINTAH KABUPATEN KUNINGAN</h3>
          <h3>DINAS PENDIDIKAN DAN KEBUDAYAAN</h3>
          <h2>${safeSchoolUpper}</h2>
          <p>${safeSchoolAddress} | Email: info@smpn2kuningan.sch.id</p>
        </div>
      </div>

      <div class="report-title">
        <h2>${safeTitle}</h2>
        <p>Periode / Tanggal: ${safePeriode}</p>
      </div>

      ${contentHtml}

      <div class="ttd-section">
        <div class="ttd-box">
          ${safeLeftTop}
          <p><strong>${safeLeftRole}</strong></p>
          <div class="ttd-space"></div>
          <p><u>${safeOperatorName}</u></p>
          <p>NIP. ${safeOperatorNip}</p>
        </div>
        <div class="ttd-box">
          <p>Kuningan, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p><strong>Kepala ${safeSchoolName}</strong></p>
          <div class="ttd-space"></div>
          <p><u>${safePrincipalName}</u></p>
          <p>NIP. ${safePrincipalNip}</p>
        </div>
      </div>
    </body>
    </html>
  `;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!iframeDoc) {
    document.body.removeChild(iframe);
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  setTimeout(() => {
    const removeIframe = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };
    const fallbackTimer = setTimeout(removeIframe, 60000);
    try {
      const win = iframe.contentWindow;
      if (win) {
        win.addEventListener('afterprint', () => {
          clearTimeout(fallbackTimer);
          removeIframe();
        }, { once: true });
        win.focus();
        win.print();
      } else {
        clearTimeout(fallbackTimer);
        removeIframe();
      }
    } catch {
      clearTimeout(fallbackTimer);
      removeIframe();
    }
  }, 250);
}

/**
 * Escapes HTML special characters for safe embedding into printable report templates.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Copies text to clipboard using navigator.clipboard with execCommand fallback for iframes/older WebViews.
 */
export async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}
