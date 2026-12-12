-- Clientes podem ver os perfis (nome) dos técnicos atribuídos às suas OTs
CREATE POLICY "Clients can view assigned employee profiles" ON profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM work_order_assignments woa
      JOIN work_orders wo ON wo.id = woa.work_order_id
      WHERE woa.user_id = profiles.id
        AND wo.client_id = auth.uid()
    )
  );
