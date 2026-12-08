-- Deslocações por OT (preenchidas manualmente pelo manager)
CREATE TABLE IF NOT EXISTS work_order_travel (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
  regime        TEXT NOT NULL CHECK (regime IN ('labor', 'after')),
  quantity      NUMERIC NOT NULL DEFAULT 0,
  updated_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (work_order_id, regime)
);

ALTER TABLE work_order_travel ENABLE ROW LEVEL SECURITY;

CREATE POLICY "utilizadores autenticados podem ver deslocações"
  ON work_order_travel FOR SELECT TO authenticated USING (true);

CREATE POLICY "managers podem gerir deslocações"
  ON work_order_travel FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'manager'::app_role))
  WITH CHECK (has_role(auth.uid(), 'manager'::app_role));
