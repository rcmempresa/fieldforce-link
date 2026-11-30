# Editar dias bloqueados (indisponibilidades)

Hoje só é possível adicionar ou remover um bloqueio. Passa a ser possível alterá-lo.

## O que muda para quem usa

- **Gerente (Funcionários → «Indisponibilidades»):** cada bloqueio da lista ganha um botão «Editar» (lápis) ao lado do caixote do lixo. Abre o mesmo formulário já preenchido: data de início, data de fim, motivo e notas. Ao gravar, o bloqueio fica alterado e continua aprovado.
- **Funcionário («Os meus dias bloqueados»):** pode editar um pedido enquanto estiver «Pendente». Pedidos aprovados ou recusados não se editam (só o gerente).
- **Pedidos pendentes no painel do gerente:** antes de aprovar, o gerente pode corrigir as datas com «Editar».
- Se a nova data apanhar OTs onde esse técnico já está atribuído, aparece um aviso amarelo com as referências dessas OTs (não impede gravar).
- Um dia solto editado pode passar a intervalo e vice-versa (é só mudar início/fim).

## Detalhes técnicos

- `EmployeeUnavailabilityDialog.tsx`: estado `editingId`; formulário em modo edição usa só «De um dia a outro»; grava com `.update({start_date,end_date,reason,notes}).eq("id", id)`; validação fim ≥ início.
- `MyUnavailabilityRequests.tsx` / `ManagerUnavailabilityRequests.tsx`: botão Editar que reutiliza o formulário.
- Migração (se a política atual não o permitir): política UPDATE em `profile_unavailabilities` — gerente sempre; funcionário só nas suas linhas com `status='pending'`, sem poder mudar `status`/`profile_id` (trigger que bloqueia essas colunas para não-gerentes).
- Aviso de OTs em conflito: consulta a `work_order_assignments` + `work_orders.scheduled_date` dentro do novo intervalo, OTs abertas.
- O realtime existente já atualiza calendários e listas depois da edição.
- Teste pequeno para a regra «funcionário só edita pedidos pendentes».
