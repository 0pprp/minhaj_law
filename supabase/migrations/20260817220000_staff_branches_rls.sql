-- المدراء/الموظفون/المحاسبون/المراقب يحتاجون قراءة الفروع (كانت ناقصة من سكيما الوورد)
DROP POLICY IF EXISTS staff_branches_select ON public.branches;
CREATE POLICY staff_branches_select ON public.branches
  FOR SELECT
  TO authenticated
  USING (public.staff_can_read_branch(id));

-- كتابة الفروع للطاقم المخوّل
DROP POLICY IF EXISTS staff_branches_insert ON public.branches;
CREATE POLICY staff_branches_insert ON public.branches
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_staff_write_role());

DROP POLICY IF EXISTS staff_branches_update ON public.branches;
CREATE POLICY staff_branches_update ON public.branches
  FOR UPDATE
  TO authenticated
  USING (public.is_staff_write_role())
  WITH CHECK (public.is_staff_write_role());

DROP POLICY IF EXISTS staff_branches_delete ON public.branches;
CREATE POLICY staff_branches_delete ON public.branches
  FOR DELETE
  TO authenticated
  USING (public.current_profile_role() = 'admin');
