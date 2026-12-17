-- Migration: Menambahkan kolom academic_year untuk memisahkan data Tahun Ajaran 2025/2026 dan 2026/2027
-- Semua data yang sudah ada otomatis masuk ke Tahun Ajaran '2025/2026'.

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '2025/2026';

ALTER TABLE public.leads_recap
  ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '2025/2026';

ALTER TABLE public.unregistered_students
  ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '2025/2026';

ALTER TABLE public.activity_reports
  ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '2025/2026';

ALTER TABLE public.referral_monitoring
  ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '2025/2026';

ALTER TABLE public.team_notes
  ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '2025/2026';

-- Backfill jika ada baris lama yang bernilai NULL
UPDATE public.students SET academic_year = '2025/2026' WHERE academic_year IS NULL;
UPDATE public.leads_recap SET academic_year = '2025/2026' WHERE academic_year IS NULL;
UPDATE public.unregistered_students SET academic_year = '2025/2026' WHERE academic_year IS NULL;
UPDATE public.activity_reports SET academic_year = '2025/2026' WHERE academic_year IS NULL;
UPDATE public.referral_monitoring SET academic_year = '2025/2026' WHERE academic_year IS NULL;
UPDATE public.team_notes SET academic_year = '2025/2026' WHERE academic_year IS NULL;

-- Index untuk mempercepat query per tahun ajaran
CREATE INDEX IF NOT EXISTS idx_students_academic_year ON public.students (academic_year);
CREATE INDEX IF NOT EXISTS idx_leads_recap_academic_year ON public.leads_recap (academic_year);
CREATE INDEX IF NOT EXISTS idx_unregistered_students_academic_year ON public.unregistered_students (academic_year);
CREATE INDEX IF NOT EXISTS idx_activity_reports_academic_year ON public.activity_reports (academic_year);
CREATE INDEX IF NOT EXISTS idx_referral_monitoring_academic_year ON public.referral_monitoring (academic_year);
CREATE INDEX IF NOT EXISTS idx_team_notes_academic_year ON public.team_notes (academic_year);
