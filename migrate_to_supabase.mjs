import fs from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://ozcghzzntzkqfbpmbtnr.supabase.co';
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_SECRET_KEY) {
  console.error('❌ Set SUPABASE_SECRET_KEY terlebih dahulu sebelum menjalankan migrasi.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY);

const YEAR_SCOPED_TABLES = new Set([
  'students',
  'leads_recap',
  'unregistered_students',
  'activity_reports',
  'referral_monitoring',
  'team_notes',
]);

async function checkSchemaReady() {
  const { error } = await supabase.from('system_users').select('id').limit(1);
  if (error) {
    console.error('❌ Tabel belum dibuat di Supabase CRMTS2027:', error.message);
    console.error('👉 Silakan buka Supabase Dashboard -> SQL Editor -> New Query, lalu jalankan isi file supabase_schema_crmts2027.sql terlebih dahulu.');
    process.exit(1);
  }
}

async function upsertChunks(table, rows, chunkSize = 500) {
  if (!rows || rows.length === 0) {
    console.log(`  - ${table}: 0 baris (dilewati)`);
    return;
  }

  const normalized = rows.map((r) => {
    const copy = { ...r };
    if (YEAR_SCOPED_TABLES.has(table) && !copy.academic_year) {
      copy.academic_year = '2025/2026';
    }
    return copy;
  });

  let inserted = 0;
  for (let i = 0; i < normalized.length; i += chunkSize) {
    const chunk = normalized.slice(i, i + chunkSize);
    const { error } = await supabase
      .from(table)
      .upsert(chunk, { onConflict: 'id' });

    if (error) {
      console.error(`  ❌ Gagal upsert ${table} (batch ${i}-${i + chunk.length}):`, error.message);
      throw error;
    }
    inserted += chunk.length;
  }
  console.log(`  ✅ ${table}: ${inserted} baris berhasil dimigrasi`);
}

async function main() {
  const customFile = process.argv[2];
  const sourcePath = customFile
    ? customFile
    : join(__dirname, 'src', 'data', 'backupSeed.json');

  console.log(`🚀 Memeriksa koneksi ke ${SUPABASE_URL}...`);
  await checkSchemaReady();

  console.log(`📦 Membaca data dari: ${sourcePath}`);
  const raw = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
  const tables = raw.tables || raw;

  const order = [
    'system_users',
    'students',
    'leads_recap',
    'unregistered_students',
    'activity_reports',
    'referral_monitoring',
    'team_notes',
    'activities',
    'login_logs',
    'chat_messages',
  ];

  for (const table of order) {
    await upsertChunks(table, tables[table] || []);
  }

  if (raw.staffTargetsByYear) {
    const { error } = await supabase
      .from('app_settings')
      .upsert({
        key: 'staffTargetsByYear',
        value: raw.staffTargetsByYear,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' });
    if (!error) {
      console.log('  ✅ app_settings (staffTargetsByYear): berhasil dimigrasi');
    }
  }

  console.log('\n🎉 Migrasi ke Supabase CRMTS2027 selesai!');
}

main().catch((err) => {
  console.error('❌ Migrasi gagal:', err.message);
  process.exit(1);
});
