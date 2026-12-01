CREATE OR REPLACE FUNCTION public.get_equipment_history(_equipment uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ids uuid[];
BEGIN
  IF NOT public.can_access_equipment(_equipment, auth.uid()) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  SELECT array_agg(DISTINCT work_order_id) INTO ids FROM work_order_equipments WHERE equipment_id=_equipment;
  RETURN jsonb_build_object(
    'orders', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (SELECT id, reference, title, status, scheduled_date, created_at, description, notes FROM work_orders WHERE id = ANY(ids)) x),'[]'),
    'reports', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC) FROM (SELECT id, work_order_id, report_type, report_date, technician_name, status, pdf_url, created_at FROM maintenance_reports WHERE work_order_id = ANY(ids)) x),'[]'),
    'attachments', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.uploaded_at DESC) FROM (SELECT id, work_order_id, filename, url, uploaded_at FROM attachments WHERE work_order_id = ANY(ids)) x),'[]'));
END $function$;