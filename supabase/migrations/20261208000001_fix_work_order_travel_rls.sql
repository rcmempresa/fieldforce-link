-- Corrigir política SELECT em work_order_travel:
-- A política anterior permitia a qualquer utilizador autenticado ler todos os registos.
-- Deslocações fazem parte da valorização (manager only) — restringir a managers.

DROP POLICY IF EXISTS "utilizadores autenticados podem ver deslocações" ON work_order_travel;

CREATE POLICY "managers podem ver deslocações"
  ON work_order_travel FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'manager'::app_role));
