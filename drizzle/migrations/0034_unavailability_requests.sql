ALTER TABLE public.profile_unavailabilities
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS reviewed_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_note text;
ALTER TABLE public.profile_unavailabilities
  ADD CONSTRAINT profile_unavailabilities_status_check CHECK (status IN ('pending','approved','rejected'));

DROP POLICY IF EXISTS managers_all_unavailabilities ON public.profile_unavailabilities;
DROP POLICY IF EXISTS employees_read_own_unavailabilities ON public.profile_unavailabilities;

CREATE POLICY "Employees request own unavailability" ON public.profile_unavailabilities
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending' AND reviewed_by IS NULL AND public.has_role(auth.uid(),'employee'));
CREATE POLICY "Employees cancel own pending unavailability" ON public.profile_unavailabilities
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND status = 'pending');

CREATE OR REPLACE FUNCTION public.review_unavailability(_id uuid, _approve boolean, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u record;
BEGIN
  IF NOT public.has_role(auth.uid(),'manager') THEN RAISE EXCEPTION 'not allowed'; END IF;
  SELECT * INTO u FROM profile_unavailabilities WHERE id = _id FOR UPDATE;
  IF u IS NULL THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
  IF u.status <> 'pending' THEN RAISE EXCEPTION 'Este pedido já foi decidido'; END IF;
  UPDATE profile_unavailabilities SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by = auth.uid(), reviewed_at = now(), review_note = NULLIF(trim(COALESCE(_note,'')),'')
  WHERE id = _id;
  INSERT INTO notifications(user_id, type, channel, status, payload)
  VALUES (u.user_id, 'unavailability_reviewed', 'email', 'pending', jsonb_build_object(
    'approved', _approve, 'start_date', u.start_date, 'end_date', u.end_date,
    'message', CASE WHEN _approve THEN 'O seu pedido de indisponibilidade (' || to_char(u.start_date,'DD/MM/YYYY') || ' a ' || to_char(u.end_date,'DD/MM/YYYY') || ') foi aprovado.'
      ELSE 'O seu pedido de indisponibilidade (' || to_char(u.start_date,'DD/MM/YYYY') || ' a ' || to_char(u.end_date,'DD/MM/YYYY') || ') foi recusado.' || COALESCE(' Motivo: ' || NULLIF(trim(COALESCE(_note,'')),''), '') END));
END $$;
REVOKE ALL ON FUNCTION public.review_unavailability(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_unavailability(uuid, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.notify_unavailability_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text;
BEGIN
  IF NEW.status = 'pending' THEN
    SELECT name INTO n FROM profiles WHERE id = NEW.user_id;
    INSERT INTO notifications(user_id, type, channel, status, payload)
    SELECT ur.user_id, 'unavailability_request', 'email', 'pending', jsonb_build_object(
      'request_id', NEW.id, 'message', COALESCE(n,'Funcionário') || ' pediu indisponibilidade de ' || to_char(NEW.start_date,'DD/MM/YYYY') || ' a ' || to_char(NEW.end_date,'DD/MM/YYYY') || '.')
    FROM user_roles ur WHERE ur.role = 'manager' AND ur.approved;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_unavailability_request AFTER INSERT ON public.profile_unavailabilities
  FOR EACH ROW EXECUTE FUNCTION public.notify_unavailability_request();