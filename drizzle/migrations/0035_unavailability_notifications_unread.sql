CREATE OR REPLACE FUNCTION public.review_unavailability(_id uuid, _approve boolean, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u record; n text;
BEGIN
  IF NOT public.has_role(auth.uid(),'manager') THEN RAISE EXCEPTION 'not allowed'; END IF;
  SELECT * INTO u FROM profile_unavailabilities WHERE id = _id FOR UPDATE;
  IF u IS NULL THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
  IF u.status <> 'pending' THEN RAISE EXCEPTION 'Este pedido já foi decidido'; END IF;
  n := NULLIF(trim(COALESCE(_note,'')),'');
  UPDATE profile_unavailabilities SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by = auth.uid(), reviewed_at = now(), review_note = n
  WHERE id = _id;
  INSERT INTO notifications(user_id, type, channel, status, payload)
  VALUES (u.user_id, 'unavailability_reviewed', 'email', 'queued', jsonb_build_object(
    'approved', _approve, 'start_date', u.start_date, 'end_date', u.end_date,
    'message', 'O seu pedido de indisponibilidade (' || to_char(u.start_date,'DD/MM/YYYY') || ' a ' || to_char(u.end_date,'DD/MM/YYYY') || ') foi '
      || CASE WHEN _approve THEN 'aprovado.' ELSE 'recusado.' || COALESCE(' Motivo: ' || n, '') END));
END $$;

CREATE OR REPLACE FUNCTION public.notify_unavailability_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text;
BEGIN
  IF NEW.status = 'pending' THEN
    SELECT name INTO n FROM profiles WHERE id = NEW.user_id;
    INSERT INTO notifications(user_id, type, channel, status, payload)
    SELECT ur.user_id, 'unavailability_request', 'email', 'queued', jsonb_build_object(
      'request_id', NEW.id, 'message', COALESCE(n,'Funcionário') || ' pediu indisponibilidade de ' || to_char(NEW.start_date,'DD/MM/YYYY') || ' a ' || to_char(NEW.end_date,'DD/MM/YYYY') || '.')
    FROM user_roles ur WHERE ur.role = 'manager' AND ur.approved;
  END IF;
  RETURN NEW;
END $$;