import { supabase } from './supabase';

const LOCAL_COUNTER_KEY = 'edulead_receipt_counters_v1';

const DEFAULT_COUNTERS = {
  DAF: 496, // Akses pertama menerbitkan DAF-497, lalu DAF-498, dst.
  PGK: 0,
  SRG: 0,
  ASR: 0,
  KWT: 0,
};

export function getReceiptPrefix(untukPembayaran) {
  const upper = String(untukPembayaran || '').trim().toUpperCase();
  if (!upper) return 'DAF';
  if (upper.includes('PANGKAL')) return 'PGK';
  if (upper.includes('SERAGAM')) return 'SRG';
  if (upper.includes('ASRAMA')) return 'ASR';
  if (upper.includes('PENDAFTARAN') || upper.includes('DAFTAR')) return 'DAF';
  return 'KWT';
}

export function formatReceiptNumber(prefix, num) {
  const n = Math.max(1, Number(num) || 1);
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

function readLocalCounters() {
  try {
    const raw = window.localStorage.getItem(LOCAL_COUNTER_KEY);
    if (raw) {
      return { ...DEFAULT_COUNTERS, ...JSON.parse(raw) };
    }
  } catch (e) {
    // ignore
  }
  return { ...DEFAULT_COUNTERS };
}

function writeLocalCounters(counters) {
  try {
    window.localStorage.setItem(LOCAL_COUNTER_KEY, JSON.stringify(counters));
  } catch (e) {
    // ignore
  }
}

export async function allocateNextReceiptNumber(untukPembayaran) {
  const prefix = getReceiptPrefix(untukPembayaran);
  let counters = readLocalCounters();

  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'receipt_counters')
      .maybeSingle();

    if (!error && data?.value && typeof data.value === 'object') {
      counters = { ...DEFAULT_COUNTERS, ...counters, ...data.value };
      // Pastikan nilai terbesar antara lokal dan cloud yang dipakai
      Object.keys(DEFAULT_COUNTERS).forEach((k) => {
        const localVal = Number(readLocalCounters()[k] || 0);
        const cloudVal = Number(data.value[k] || 0);
        counters[k] = Math.max(DEFAULT_COUNTERS[k], localVal, cloudVal);
      });
    }
  } catch (e) {
    // fallback ke counters lokal
  }

  const nextNum = Math.max(DEFAULT_COUNTERS[prefix] || 0, Number(counters[prefix] || 0)) + 1;
  const updatedCounters = { ...counters, [prefix]: nextNum };
  writeLocalCounters(updatedCounters);

  // Simpan counter terbaru ke cloud agar perangkat lain melanjutkan urutan yang sama
  supabase
    .from('app_settings')
    .upsert(
      {
        key: 'receipt_counters',
        value: updatedCounters,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    )
    .then(({ error }) => {
      if (error) console.warn('Gagal update receipt_counters ke cloud:', error.message);
    });

  return formatReceiptNumber(prefix, nextNum);
}
