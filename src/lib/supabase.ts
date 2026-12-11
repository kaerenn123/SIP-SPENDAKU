import { createClient, SupabaseClient } from '@supabase/supabase-js';

const STORAGE_KEYS = {
  URL: 'sipabsen_supabase_url',
  KEY: 'sipabsen_supabase_key',
};

const env = (import.meta as any).env || {};

const PLACEHOLDER_TOKENS = [
  'your-project.supabase.co',
  'your-supabase-url',
  'your-anon-key',
  'my_supabase',
];

function isPlaceholderValue(value: string): boolean {
  const lower = value.toLowerCase();
  return PLACEHOLDER_TOKENS.some((token) => lower.includes(token));
}

function normalizeSupabaseUrl(rawUrl: string): string {
  return rawUrl
    .trim()
    .replace(/\/(rest|storage|auth)\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

export function getSupabaseConfig() {
  const customUrl = (typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.URL) : '') || '';
  const customKey = (typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.KEY) : '') || '';

  const envUrl = String(env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').trim();
  const envKey = String(env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '').trim();

  const url = normalizeSupabaseUrl(customUrl.trim() || envUrl);
  const key = customKey.trim() || envKey;

  const isValidHttpUrl = /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(url);

  const configured = Boolean(
    url &&
    key &&
    isValidHttpUrl &&
    !isPlaceholderValue(url) &&
    !isPlaceholderValue(key)
  );

  const source: 'browser' | 'env' | 'none' = customUrl.trim() && customKey.trim()
    ? 'browser'
    : (envUrl && envKey ? 'env' : 'none');

  return { url, key, configured, source };
}

let cachedClient: SupabaseClient | null = null;
let cachedUrl = '';
let cachedKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const { url, key, configured } = getSupabaseConfig();
  if (!configured) return null;

  if (!cachedClient || cachedUrl !== url || cachedKey !== key) {
    cachedClient = createClient(url, key);
    cachedUrl = url;
    cachedKey = key;
  }

  return cachedClient;
}

export const isSupabaseConfigured = getSupabaseConfig().configured;
export const supabase = getSupabaseClient();

export function saveSupabaseConfig(url: string, key: string) {
  const cleanUrl = normalizeSupabaseUrl(url);
  const cleanKey = key.trim();

  if (typeof localStorage !== 'undefined') {
    if (cleanUrl) localStorage.setItem(STORAGE_KEYS.URL, cleanUrl);
    else localStorage.removeItem(STORAGE_KEYS.URL);

    if (cleanKey) localStorage.setItem(STORAGE_KEYS.KEY, cleanKey);
    else localStorage.removeItem(STORAGE_KEYS.KEY);
  }
  cachedClient = null;
  cachedUrl = '';
  cachedKey = '';

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sipabsen:supabase-config-updated'));
  }
}

export async function testSupabaseConnection(customUrl?: string, customKey?: string): Promise<{ success: boolean; message: string }> {
  try {
    const config = getSupabaseConfig();
    const url = normalizeSupabaseUrl(customUrl ?? config.url);
    const key = (customKey ?? config.key).trim();

    if (!url || !key) {
      return { success: false, message: 'URL Supabase dan Anon Key tidak boleh kosong.' };
    }

    if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(url) || isPlaceholderValue(url) || isPlaceholderValue(key)) {
      return { success: false, message: 'Format URL Supabase atau Anon Key masih berupa contoh/tidak valid.' };
    }

    const testClient = createClient(url, key);
    const { error } = await testClient.from('work_settings').select('count', { count: 'exact', head: true });

    if (error && error.code !== 'PGRST116') {
      const msg = error.message || '';
      if (
        error.code === 'PGRST205' ||
        error.code === '42P01' ||
        msg.includes('relation "public.work_settings" does not exist') ||
        msg.includes("Could not find the table 'public.work_settings'")
      ) {
        return {
          success: true,
          message: 'Koneksi ke Supabase berhasil! (Catatan: Jalankan Skrip SQL Migration di Supabase SQL Editor untuk membuat tabel aplikasi.)'
        };
      }
      return { success: false, message: `Gagal terhubung: ${msg}` };
    }

    return { success: true, message: 'Koneksi ke database Supabase PostgreSQL BERHASIL!' };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Gagal terhubung ke Supabase.' };
  }
}
