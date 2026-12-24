-- Migration: Tabel receipt_requests & kolom is_assigned pada students
-- Jalankan di Supabase SQL Editor (CRMTS2027)

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS is_assigned boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.receipt_requests (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id uuid,
  student_name text NOT NULL,
  school text,
  phone text,
  staff_id uuid,
  staff_name text NOT NULL,
  receipt_no text,
  payment_type text NOT NULL,
  nominal numeric DEFAULT 0,
  issued_date date DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'PENDING',
  assigned_by text,
  assigned_at timestamptz,
  academic_year text NOT NULL DEFAULT '2025/2026',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_receipt_requests_academic_year ON public.receipt_requests (academic_year);
CREATE INDEX IF NOT EXISTS idx_receipt_requests_status ON public.receipt_requests (status);

ALTER TABLE public.receipt_requests DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.receipt_requests TO anon, authenticated, service_role;
