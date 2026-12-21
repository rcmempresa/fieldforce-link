-- Tabela de locais de clientes (Grupo Sousa e futuros)
CREATE TABLE IF NOT EXISTS client_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  notes text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS client_locations_client_id_idx ON client_locations(client_id);

ALTER TABLE client_locations ENABLE ROW LEVEL SECURITY;

-- Gerente: acesso total
DROP POLICY IF EXISTS "manager_all_client_locations" ON client_locations;
CREATE POLICY "manager_all_client_locations" ON client_locations
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'manager' AND approved = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'manager' AND approved = true
    )
  );

-- Cliente: lê os seus próprios e pode inserir
DROP POLICY IF EXISTS "client_read_own_locations" ON client_locations;
CREATE POLICY "client_read_own_locations" ON client_locations
  FOR SELECT TO authenticated
  USING (client_id = auth.uid());

DROP POLICY IF EXISTS "client_insert_own_locations" ON client_locations;
CREATE POLICY "client_insert_own_locations" ON client_locations
  FOR INSERT TO authenticated
  WITH CHECK (client_id = auth.uid());

-- Funcionário aprovado: só leitura
DROP POLICY IF EXISTS "employee_read_client_locations" ON client_locations;
CREATE POLICY "employee_read_client_locations" ON client_locations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'employee' AND approved = true
    )
  );

-- Colunas location_id em work_orders e equipments
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS location_id uuid REFERENCES client_locations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS work_orders_location_id_idx ON work_orders(location_id);

ALTER TABLE equipments ADD COLUMN IF NOT EXISTS location_id uuid REFERENCES client_locations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS equipments_location_id_idx ON equipments(location_id);

-- RPC: converter cliente em local de outro cliente (Grupo Sousa)
DROP FUNCTION IF EXISTS convert_client_to_location(uuid, uuid);
CREATE OR REPLACE FUNCTION convert_client_to_location(_source uuid, _target uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _loc_id uuid;
  _src_name text;
  _src_address text;
  _src_email text;
BEGIN
  -- Só gerentes podem chamar
  IF NOT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = auth.uid() AND role = 'manager' AND approved = true
  ) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  IF _source = _target THEN
    RAISE EXCEPTION 'Origem e destino não podem ser iguais';
  END IF;

  -- Recusa se origem tiver contratos de horas
  IF EXISTS (SELECT 1 FROM client_hour_quotas WHERE client_id = _source) THEN
    RAISE EXCEPTION 'O cliente de origem tem contratos de horas — não pode ser convertido';
  END IF;

  -- Dados do cliente origem
  SELECT name, address INTO _src_name, _src_address FROM profiles WHERE id = _source;

  -- Criar local no cliente destino
  INSERT INTO client_locations (client_id, name, address)
  VALUES (_target, _src_name, _src_address)
  RETURNING id INTO _loc_id;

  -- Mover OTs
  UPDATE work_orders SET client_id = _target, location_id = _loc_id WHERE client_id = _source;

  -- Mover equipamentos
  UPDATE equipments SET client_id = _target, location_id = _loc_id WHERE client_id = _source;

  -- Mover contratos de manutenção
  UPDATE maintenance_contracts SET client_id = _target WHERE client_id = _source;

  -- Mover orçamentos
  UPDATE quotes SET client_id = _target WHERE client_id = _source;

  -- Mover emails adicionais (sem duplicados)
  INSERT INTO client_emails (user_id, email, label)
  SELECT _target, ce.email, ce.label FROM client_emails ce
  WHERE ce.user_id = _source
    AND NOT EXISTS (
      SELECT 1 FROM client_emails ce2
      WHERE ce2.user_id = _target AND ce2.email = ce.email
    );

  -- Copiar email de login real (se não for placeholder) para client_emails do destino
  SELECT au.email INTO _src_email FROM auth.users au WHERE au.id = _source;
  IF _src_email IS NOT NULL AND _src_email NOT LIKE '%@placeholder%' THEN
    IF NOT EXISTS (SELECT 1 FROM client_emails WHERE user_id = _target AND email = _src_email) THEN
      INSERT INTO client_emails (user_id, email, label)
      VALUES (_target, _src_email, _src_name);
    END IF;
  END IF;

  -- Remover função client da origem (bloquear acesso)
  DELETE FROM user_roles WHERE user_id = _source AND role = 'client';

END;
$$;

GRANT EXECUTE ON FUNCTION convert_client_to_location(uuid, uuid) TO authenticated;
