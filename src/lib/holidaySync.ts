import { SchoolHoliday } from '../types';

const FIXED_ANNUAL_HOLIDAYS: Array<{ mmdd: string; label: string }> = [
  { mmdd: '01-01', label: 'Tahun Baru Masehi' },
  { mmdd: '05-01', label: 'Hari Buruh Internasional' },
  { mmdd: '06-01', label: 'Hari Lahir Pancasila' },
  { mmdd: '08-17', label: 'Hari Kemerdekaan Republik Indonesia' },
  { mmdd: '12-25', label: 'Hari Raya Natal' }
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function normalizeIsoDate(raw: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  const y = match[1];
  const m = pad2(Number(match[2]));
  const d = pad2(Number(match[3]));
  return `${y}-${m}-${d}`;
}

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchIndonesianHolidays(
  years: number[]
): Promise<{
  holidays: SchoolHoliday[];
  onlineFetched: boolean;
  sourceLabel: string;
}> {
  const uniqueYears = Array.from(new Set(years.filter((y) => y >= 2020 && y <= 2100)));
  const holidayMap = new Map<string, SchoolHoliday>();
  let onlineSuccessCount = 0;
  const usedSources: string[] = [];

  // 1. Seed fixed national dates first as baseline
  for (const year of uniqueYears) {
    for (const item of FIXED_ANNUAL_HOLIDAYS) {
      const tanggal = `${year}-${item.mmdd}`;
      holidayMap.set(tanggal, {
        tanggal,
        keterangan: item.label,
        sumber: 'auto'
      });
    }
  }

  // 2. Fetch live Indonesian official calendar (Nager.Date + api-harilibur)
  for (const year of uniqueYears) {
    // Source A: api-harilibur (lengkap dengan SKB 3 Menteri & hari besar keagamaan Indonesia)
    try {
      const res = await fetchWithTimeout(`https://api-harilibur.vercel.app/api?year=${year}`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json) && json.length > 0) {
          let addedFromHarilibur = false;
          for (const row of json) {
            if (row?.is_national_holiday === false) continue;
            const tanggal = normalizeIsoDate(String(row?.holiday_date || ''));
            const nama = String(row?.holiday_name || '').trim();
            if (tanggal && nama) {
              holidayMap.set(tanggal, {
                tanggal,
                keterangan: nama,
                sumber: 'auto'
              });
              addedFromHarilibur = true;
            }
          }
          if (addedFromHarilibur) {
            onlineSuccessCount += 1;
            if (!usedSources.includes('Kalender Libur Nasional ID')) {
              usedSources.push('Kalender Libur Nasional ID');
            }
          }
        }
      }
    } catch {
      // Fallback gracefully to Nager.Date
    }

    // Source B: Nager.Date Public Holidays ID
    try {
      const res = await fetchWithTimeout(`https://date.nager.at/api/v3/PublicHolidays/${year}/ID`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json) && json.length > 0) {
          let addedFromNager = false;
          for (const row of json) {
            const tanggal = normalizeIsoDate(String(row?.date || ''));
            const nama = String(row?.localName || row?.name || '').trim();
            if (tanggal && nama && !holidayMap.has(tanggal)) {
              holidayMap.set(tanggal, {
                tanggal,
                keterangan: nama,
                sumber: 'auto'
              });
              addedFromNager = true;
            }
          }
          if (addedFromNager) {
            onlineSuccessCount += 1;
            if (!usedSources.includes('Kalender Publik Nasional')) {
              usedSources.push('Kalender Publik Nasional');
            }
          }
        }
      }
    } catch {
      // Continue with accumulated baseline/other source
    }
  }

  const holidays = Array.from(holidayMap.values()).sort((a, b) =>
    a.tanggal.localeCompare(b.tanggal)
  );

  return {
    holidays,
    onlineFetched: onlineSuccessCount > 0,
    sourceLabel:
      onlineSuccessCount > 0
        ? usedSources.join(' & ')
        : 'Kalender Tetap Nasional (Mode Offline)'
  };
}

export function parseIcsCalendar(icsContent: string): SchoolHoliday[] {
  if (!icsContent) return [];
  // Unfold RFC 5545 folded lines
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const resultMap = new Map<string, SchoolHoliday>();
  let inEvent = false;
  let currentDate: string | null = null;
  let currentSummary = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      currentDate = null;
      currentSummary = '';
      continue;
    }
    if (line === 'END:VEVENT') {
      if (inEvent && currentDate) {
        resultMap.set(currentDate, {
          tanggal: currentDate,
          keterangan: currentSummary || 'Libur Kalender (.ics)',
          sumber: 'ics'
        });
      }
      inEvent = false;
      currentDate = null;
      currentSummary = '';
      continue;
    }
    if (!inEvent) continue;

    if (line.startsWith('DTSTART')) {
      const idx = line.indexOf(':');
      if (idx !== -1) {
        const val = line.slice(idx + 1).trim();
        const m = val.match(/^(\d{4})(\d{2})(\d{2})/);
        if (m) {
          currentDate = `${m[1]}-${m[2]}-${m[3]}`;
        }
      }
    } else if (line.startsWith('SUMMARY')) {
      const idx = line.indexOf(':');
      if (idx !== -1) {
        currentSummary = line
          .slice(idx + 1)
          .replace(/\\,/g, ',')
          .replace(/\\;/g, ';')
          .replace(/\\n/gi, ' ')
          .trim();
      }
    }
  }

  return Array.from(resultMap.values()).sort((a, b) =>
    a.tanggal.localeCompare(b.tanggal)
  );
}

export function mergeHolidays(
  existing: SchoolHoliday[],
  incoming: SchoolHoliday[]
): { merged: SchoolHoliday[]; addedCount: number } {
  const map = new Map<string, SchoolHoliday>();
  for (const h of existing) {
    if (h?.tanggal) {
      map.set(h.tanggal, {
        ...h,
        sumber: h.sumber || 'manual'
      });
    }
  }

  let addedCount = 0;
  for (const inc of incoming) {
    if (!inc?.tanggal) continue;
    const prev = map.get(inc.tanggal);
    if (!prev) {
      map.set(inc.tanggal, inc);
      addedCount += 1;
    } else if (prev.sumber === 'auto' && inc.keterangan && prev.keterangan !== inc.keterangan) {
      map.set(inc.tanggal, {
        ...prev,
        keterangan: inc.keterangan,
        sumber: inc.sumber || prev.sumber
      });
    }
  }

  const merged = Array.from(map.values()).sort((a, b) =>
    a.tanggal.localeCompare(b.tanggal)
  );
  return { merged, addedCount };
}
