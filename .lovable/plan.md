# Calendário dos técnicos igual ao do gerente

## O que muda
No painel do técnico, no cartão «Ordens para [dia]» ao lado do calendário, cada OT passa a mostrar o mesmo que no calendário do gerente:
- Cliente (já aparece hoje)
- Técnicos atribuídos à OT (ícone de pessoas; «Sem técnico» se não houver)
- Hora marcada e total de horas da OT
- «Horas por funcionário»: uma etiqueta por técnico com as horas registadas (formato Xh Ymin)

Os botões atuais (Iniciar/Retomar, Pausar, Concluir OT, Detalhes) mantêm-se.

## Regras que se mantêm
- O técnico só vê as OTs atribuídas a ele.
- OTs fechadas («A faturar», «Faturada», «Aguarda Nota de Encomenda») continuam sem acesso.
- Não aparecem preços nem valores.

## Detalhes técnicos
- Em `src/pages/EmployeeDashboard.tsx`, ao carregar `assignedOrders`, buscar para os IDs das OTs: `work_order_assignments` (user_id) + `profiles` (nome) e `time_entries` (user_id, duration_hours, e sessões ativas calculadas até agora), agregando `assigned_names` e `employee_hours` por OT, como o `ManagerDashboard`.
- Confirmar primeiro com uma consulta que as políticas atuais deixam o técnico ler as atribuições, nomes e sessões dos colegas da mesma OT; se alguma estiver bloqueada, criar uma RPC SECURITY DEFINER `my_work_orders_team(_wo_ids uuid[])` que devolve nomes e horas só para OTs abertas a que o técnico tem acesso (via `can_access_work_order`).
- Reutilizar o bloco visual do gerente (Users, Clock, etiquetas «Horas por funcionário»).
