-- Adiciona status individual por técnico em cada OT.
-- Independente do estado global da OT.
-- Alinhado com os estados do sistema de gestão mobile.

ALTER TABLE work_order_assignments
  ADD COLUMN IF NOT EXISTS tecnico_status TEXT NOT NULL DEFAULT 'novo'
    CHECK (tecnico_status IN ('novo', 'ativo', 'pausado', 'concluido'));

COMMENT ON COLUMN work_order_assignments.tecnico_status IS
  'Estado do técnico nesta OT: novo=atribuído sem iniciar, ativo=em execução, pausado=pausado, concluido=concluído pelo técnico';
