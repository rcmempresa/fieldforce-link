CREATE OR REPLACE FUNCTION public.work_order_people_names(_wo_ids uuid[])
RETURNS TABLE(work_order_id uuid, user_id uuid, name text, assigned boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH allowed AS (
    SELECT w.id FROM work_orders w
    WHERE w.id = ANY(_wo_ids)
      AND (w.client_id = auth.uid() OR has_role(auth.uid(), 'manager') OR can_access_work_order(w.id, auth.uid()))
  ), people AS (
    SELECT a.work_order_id, a.user_id, true AS assigned FROM work_order_assignments a JOIN allowed al ON al.id = a.work_order_id
    UNION ALL
    SELECT t.work_order_id, t.user_id, false FROM time_entries t JOIN allowed al ON al.id = t.work_order_id
  )
  SELECT p.work_order_id, p.user_id, pr.name, bool_or(p.assigned)
  FROM people p JOIN profiles pr ON pr.id = p.user_id
  GROUP BY p.work_order_id, p.user_id, pr.name;
$$;
REVOKE ALL ON FUNCTION public.work_order_people_names(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.work_order_people_names(uuid[]) TO authenticated;