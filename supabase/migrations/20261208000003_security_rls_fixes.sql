-- Correcções de segurança críticas RLS
-- 1. Attachments: só managers e técnicos atribuídos podem carregar
-- 2. Work orders: empregados não podem marcar como concluído/cancelado/faturado

-- ─── Attachments INSERT ───────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can upload attachments" ON attachments;

CREATE POLICY "Managers e atribuídos podem carregar anexos"
ON attachments AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK (
  uploaded_by = auth.uid()
  AND (
    has_role(auth.uid(), 'manager'::app_role)
    OR EXISTS (
      SELECT 1 FROM work_order_assignments
      WHERE work_order_id = attachments.work_order_id
        AND user_id = auth.uid()
    )
  )
);

-- ─── Work Orders UPDATE: restringir estados que empregados podem definir ──────
DROP POLICY IF EXISTS "Employees can update assigned work order status" ON work_orders;

CREATE POLICY "Employees can update assigned work order status"
ON work_orders AS PERMISSIVE FOR UPDATE TO authenticated
USING (
  NOT has_role(auth.uid(), 'manager'::app_role)
  AND EXISTS (
    SELECT 1 FROM work_order_assignments
    WHERE work_order_assignments.work_order_id = work_orders.id
      AND work_order_assignments.user_id = auth.uid()
  )
)
WITH CHECK (
  NOT has_role(auth.uid(), 'manager'::app_role)
  AND EXISTS (
    SELECT 1 FROM work_order_assignments
    WHERE work_order_assignments.work_order_id = work_orders.id
      AND work_order_assignments.user_id = auth.uid()
  )
  -- Empregados só podem transitar para estes estados (não completed/invoiced/cancelled)
  AND status IN ('pending', 'approved', 'assigned', 'in_progress', 'paused')
);
