CREATE OR REPLACE FUNCTION public.my_work_orders_team(_wo_ids uuid[])
RETURNS TABLE(work_order_id uuid, user_id uuid, name text, hours numeric, assigned boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH allowed AS (
    SELECT w FROM unnest(_wo_ids) AS w
    WHERE public.can_access_work_order(w, auth.uid())
  ), people AS (
    SELECT a.work_order_id, a.user_id, true AS assigned FROM work_order_assignments a JOIN allowed ON allowed.w = a.work_order_id
    UNION
    SELECT t.work_order_id, t.user_id, false FROM time_entries t JOIN allowed ON allowed.w = t.work_order_id
  ), uniq AS (
    SELECT p.work_order_id, p.user_id, bool_or(p.assigned) AS assigned FROM people p GROUP BY 1,2
  )
  SELECT u.work_order_id, u.user_id, COALESCE(pr.name,'—'),
    COALESCE((SELECT sum(COALESCE(t.duration_hours, EXTRACT(EPOCH FROM (now()-t.start_time))/3600))
              FROM time_entries t WHERE t.work_order_id=u.work_order_id AND t.user_id=u.user_id),0)::numeric,
    u.assigned
  FROM uniq u LEFT JOIN profiles pr ON pr.id=u.user_id;
$$;
REVOKE ALL ON FUNCTION public.my_work_orders_team(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_work_orders_team(uuid[]) TO authenticated;