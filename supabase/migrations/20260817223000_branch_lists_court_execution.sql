ALTER TABLE public.branch_lists
  ADD COLUMN IF NOT EXISTS court_name text,
  ADD COLUMN IF NOT EXISTS execution_office text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_branch_lists_court_name
  ON public.branch_lists (branch_id, court_name)
  WHERE court_name IS NOT NULL AND btrim(court_name) <> '';

COMMENT ON COLUMN public.branch_lists.court_name IS 'اسم المحكمة المرتبطة بالقائمة';
COMMENT ON COLUMN public.branch_lists.execution_office IS 'دائرة التنفيذ المرتبطة بالقائمة';

NOTIFY pgrst, 'reload schema';
