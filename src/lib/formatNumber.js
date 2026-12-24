/**
 * Format angka atau string digit menjadi format ribuan Indonesia (contoh: 6650000 -> "6.650.000").
 */
export function formatRibuan(value) {
  if (value === null || value === undefined || value === '') return '';
  const digits = String(value).replace(/[^0-9]/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

/**
 * Ambil digit mentah dari input berformat ribuan (contoh: "6.650.000" -> "6650000").
 */
export function parseRibuan(input) {
  if (input === null || input === undefined) return '';
  return String(input).replace(/[^0-9]/g, '');
}
