ALTER TABLE public.criminal_case_task_definitions
  ADD COLUMN IF NOT EXISTS actual_fee_amount numeric NOT NULL DEFAULT 0
  CHECK (actual_fee_amount >= 0);

ALTER TABLE public.task_definitions
  ADD COLUMN IF NOT EXISTS actual_fee_amount numeric NOT NULL DEFAULT 0;

-- بذر تعريفات مهام الجزائي للفروع النشطة المعتمدة
INSERT INTO public.criminal_case_task_definitions (branch_id, label, fee_amount, actual_fee_amount, sort_order, is_active)
SELECT b.id, v.label, v.fee_amount, v.fee_amount, v.sort_order, true
FROM public.branches b
CROSS JOIN (VALUES
  ('تقديم طلب دعوى جزائية'::text, 25000::numeric, 200),
  ('تدوين أقوال في مركز الشرطة', 25000::numeric, 201),
  ('تدوين أقوال في المحكمة', 25000::numeric, 202),
  ('تدوين أقوال الشهود', 25000::numeric, 203)
) AS v(label, fee_amount, sort_order)
WHERE COALESCE(b.is_active, true) = true
  AND b.name IN ('الرصافة', 'الكرخ', 'العمارة', 'الكوت')
  AND NOT EXISTS (
    SELECT 1 FROM public.criminal_case_task_definitions d
    WHERE d.branch_id = b.id AND d.label = v.label
  );

NOTIFY pgrst, 'reload schema';
