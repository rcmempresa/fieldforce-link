-- Tabela de indisponibilidades dos técnicos/funcionários
-- Usada para bloquear dias de férias, baixas, folgas, etc.
-- Managers gerem manualmente; futuramente pode sincronizar com o Supabase Ponto.

CREATE TABLE IF NOT EXISTS profile_unavailabilities (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  start_date  DATE        NOT NULL,
  end_date    DATE        NOT NULL,
  reason      TEXT        NOT NULL DEFAULT 'ferias'
                          CHECK (reason IN ('ferias', 'baixa', 'folga', 'feriado', 'outro')),
  notes       TEXT,
  created_by  UUID        REFERENCES profiles(id),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT valid_date_range CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_unavail_user_dates
  ON profile_unavailabilities (user_id, start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_unavail_dates
  ON profile_unavailabilities (start_date, end_date);

-- RLS
ALTER TABLE profile_unavailabilities ENABLE ROW LEVEL SECURITY;

-- Managers podem gerir tudo
CREATE POLICY "managers_all_unavailabilities"
  ON profile_unavailabilities FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role IN ('manager')
    )
  );

-- Funcionários podem ver as suas próprias
CREATE POLICY "employees_read_own_unavailabilities"
  ON profile_unavailabilities FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());
