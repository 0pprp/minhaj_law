ALTER TABLE public.task_definitions ADD COLUMN IF NOT EXISTS actual_fee_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.criminal_case_task_definitions ADD COLUMN IF NOT EXISTS actual_fee_amount numeric NOT NULL DEFAULT 0;
NOTIFY pgrst, 'reload schema';
