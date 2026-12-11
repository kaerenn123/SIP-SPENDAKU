import { Profile, WorkSettings } from '../types';
import { toDeterministicUUID } from './supabaseService';

export function normalizeNip(nip?: string | null): string {
  return (nip || '').replace(/[\s.-]+/g, '').toLowerCase();
}

export function isSystemOperatorAccount(p?: Partial<Profile> | null): boolean {
  if (!p) return false;
  const cleanNip = normalizeNip(p.nip);
  if (
    p.id === 'usr-creator-01' ||
    p.user_id === 'usr-creator-01' ||
    p.id === toDeterministicUUID('usr-creator-01') ||
    cleanNip === '252631' ||
    (p.email || '').trim().toLowerCase() === 'creator@smpn2kuningan.sch.id'
  ) {
    return true;
  }
  return false;
}

export function dedupeProfiles(profiles: Profile[]): Profile[] {
  const result: Profile[] = [];
  const seenIds = new Set<string>();
  const seenNips = new Set<string>();
  const seenNameRole = new Set<string>();

  for (const p of profiles || []) {
    if (!p || isRemovedStaffProfile(p)) continue;

    const idKeys = [
      p.id,
      p.user_id,
      p.id ? toDeterministicUUID(p.id) : '',
      p.user_id ? toDeterministicUUID(p.user_id) : ''
    ].filter(Boolean);
    const nipKey = normalizeNip(p.nip);
    const nameRoleKey = `${(p.nama || '').trim().toLowerCase()}::${p.role || ''}`;

    const duplicateById = idKeys.some(k => seenIds.has(k));
    const duplicateByNip = Boolean(nipKey && seenNips.has(nipKey));
    const duplicateByName = Boolean((p.nama || '').trim() && !nipKey && seenNameRole.has(nameRoleKey));

    if (duplicateById || duplicateByNip || duplicateByName) {
      continue;
    }

    idKeys.forEach(k => seenIds.add(k));
    if (nipKey) seenNips.add(nipKey);
    if ((p.nama || '').trim()) seenNameRole.add(nameRoleKey);
    result.push(p);
  }

  return result;
}

export function getOperationalStaff(
  profiles: Profile[],
  workSettings?: Pick<WorkSettings, 'kepsek_wajib_absen'>
): Profile[] {
  const deduped = dedupeProfiles(profiles).filter(p => p.status_aktif !== false);
  const kepsekMustAttend = workSettings?.kepsek_wajib_absen === true;

  return deduped.filter(p => {
    if (isSystemOperatorAccount(p)) return false;
    if (p.role === 'guru' || p.role === 'tu' || p.role === 'admin') return true;
    if (kepsekMustAttend && p.role === 'kepala_sekolah') return true;
    return false;
  });
}

export function getOperationalStaffStats(
  profiles: Profile[],
  workSettings?: Pick<WorkSettings, 'kepsek_wajib_absen'>
) {
  const staff = getOperationalStaff(profiles, workSettings);
  const totalGuru = staff.filter(p => p.role === 'guru').length;
  const totalTU = staff.filter(p => p.role === 'tu' || p.role === 'admin').length;
  const totalKepsekRequired = staff.filter(p => p.role === 'kepala_sekolah').length;
  const totalStaff = staff.length;

  return {
    staff,
    totalStaff,
    totalGuru,
    totalTU,
    totalKepsekRequired
  };
}

export function buildProfileLookup(profiles: Profile[]): Map<string, Profile> {
  const map = new Map<string, Profile>();
  profiles.forEach(p => {
    if (p.id) {
      map.set(p.id, p);
      map.set(toDeterministicUUID(p.id), p);
    }
    if (p.user_id) {
      map.set(p.user_id, p);
      map.set(toDeterministicUUID(p.user_id), p);
    }
    const cleanNip = normalizeNip(p.nip);
    if (cleanNip) {
      map.set(`nip:${cleanNip}`, p);
    }
  });
  return map;
}

export function findProfileByIdentity(
  lookup: Map<string, Profile>,
  userId?: string | null,
  userNip?: string | null
): Profile | undefined {
  if (userId) {
    const byRaw = lookup.get(userId);
    if (byRaw) return byRaw;
    const byUuid = lookup.get(toDeterministicUUID(userId));
    if (byUuid) return byUuid;
  }
  const cleanNip = normalizeNip(userNip);
  if (cleanNip) {
    return lookup.get(`nip:${cleanNip}`);
  }
  return undefined;
}

export function findProfileInList(
  profiles: Profile[],
  userId?: string | null,
  userNip?: string | null
): Profile | undefined {
  const candidateIds = new Set(
    [userId || '', userId ? toDeterministicUUID(userId) : ''].filter(Boolean)
  );
  const cleanNip = normalizeNip(userNip);

  return profiles.find(p => {
    if (candidateIds.size > 0) {
      const pIds = [
        p.id,
        p.user_id,
        p.id ? toDeterministicUUID(p.id) : '',
        p.user_id ? toDeterministicUUID(p.user_id) : ''
      ].filter(Boolean);
      if (pIds.some(id => candidateIds.has(id))) return true;
    }
    if (cleanNip) {
      return normalizeNip(p.nip) === cleanNip;
    }
    return false;
  });
}

export function isSameProfile(a?: Profile | null, b?: Profile | null): boolean {
  if (!a || !b) return false;
  const aIds = new Set(
    [
      a.id,
      a.user_id,
      a.id ? toDeterministicUUID(a.id) : '',
      a.user_id ? toDeterministicUUID(a.user_id) : ''
    ].filter(Boolean)
  );
  const bCandidates = [
    b.id,
    b.user_id,
    b.id ? toDeterministicUUID(b.id) : '',
    b.user_id ? toDeterministicUUID(b.user_id) : ''
  ].filter(Boolean);
  if (bCandidates.some(id => aIds.has(id))) return true;

  const nipA = normalizeNip(a.nip);
  const nipB = normalizeNip(b.nip);
  return Boolean(nipA && nipB && nipA === nipB);
}

export function isRecordOwnedByUser(
  record:
    | {
        user_id?: string | null;
        user_nip?: string | null;
        user_name?: string | null;
      }
    | null
    | undefined,
  user: Profile | null | undefined,
  options?: { allowNameFallback?: boolean }
): boolean {
  if (!record || !user) return false;

  const userIds = new Set(
    [
      user.id,
      user.user_id,
      user.id ? toDeterministicUUID(user.id) : '',
      user.user_id ? toDeterministicUUID(user.user_id) : ''
    ].filter(Boolean)
  );

  if (record.user_id) {
    if (userIds.has(record.user_id) || userIds.has(toDeterministicUUID(record.user_id))) {
      return true;
    }
  }

  const userNip = normalizeNip(user.nip);
  const recNip = normalizeNip(record.user_nip);
  if (userNip && recNip && userNip === recNip) {
    return true;
  }

  if (options?.allowNameFallback) {
    const userName = (user.nama || '').trim().toLowerCase();
    const recName = (record.user_name || '').trim().toLowerCase();
    if (userName && recName && recName !== 'pegawai' && userName === recName) {
      return true;
    }
  }

  return false;
}

const REMOVED_STAFF_IDS = new Set([
  'usr-admin-01',
  toDeterministicUUID('usr-admin-01')
]);
const REMOVED_STAFF_NIPS = new Set(['198504122010011011']);
const REMOVED_STAFF_EMAILS = new Set([
  'rian.kurnia85@gmail.com',
  'admin@smpn2kuningan.sch.id'
]);

export function isRemovedStaffProfile(p?: Partial<Profile> | null): boolean {
  if (!p) return false;
  if (p.id && (REMOVED_STAFF_IDS.has(p.id) || REMOVED_STAFF_IDS.has(toDeterministicUUID(p.id)))) {
    return true;
  }
  if (p.user_id && (REMOVED_STAFF_IDS.has(p.user_id) || REMOVED_STAFF_IDS.has(toDeterministicUUID(p.user_id)))) {
    return true;
  }
  const cleanNip = normalizeNip(p.nip);
  if (cleanNip && REMOVED_STAFF_NIPS.has(cleanNip)) return true;
  const email = (p.email || '').trim().toLowerCase();
  const personalEmail = (p.email_pribadi || '').trim().toLowerCase();
  if ((email && REMOVED_STAFF_EMAILS.has(email)) || (personalEmail && REMOVED_STAFF_EMAILS.has(personalEmail))) {
    return true;
  }
  const name = (p.nama || '').trim().toLowerCase();
  if (name.includes('rian kurnia')) return true;
  return false;
}

export function isRemovedStaffRecord(
  record?: {
    user_id?: string | null;
    user_nip?: string | null;
    user_name?: string | null;
    user_nama?: string | null;
    user_email?: string | null;
  } | null
): boolean {
  if (!record) return false;
  if (
    record.user_id &&
    (REMOVED_STAFF_IDS.has(record.user_id) || REMOVED_STAFF_IDS.has(toDeterministicUUID(record.user_id)))
  ) {
    return true;
  }
  const cleanNip = normalizeNip(record.user_nip);
  if (cleanNip && REMOVED_STAFF_NIPS.has(cleanNip)) return true;
  const email = (record.user_email || '').trim().toLowerCase();
  if (email && REMOVED_STAFF_EMAILS.has(email)) return true;
  const name = (record.user_name || record.user_nama || '').trim().toLowerCase();
  if (name.includes('rian kurnia')) return true;
  return false;
}
