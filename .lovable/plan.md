# Pedidos de indisponibilidade dos funcionários

## O que muda para o utilizador
- **Painel do funcionário:** novo cartão «Os meus dias bloqueados» com botão «Pedir dias». Usa o mesmo formulário de hoje («De um dia a outro» ou «Dias específicos», motivo e notas). O funcionário vê os seus pedidos com o estado: Pendente (amarelo), Aprovado (verde) ou Recusado (vermelho, com o motivo da recusa). Pode cancelar um pedido ainda pendente.
- **Painel do gerente:** novo cartão «Pedidos de indisponibilidade» no topo, com contador, só visível quando há pedidos. Cada pedido mostra funcionário, datas, motivo e notas, com botões «Aprovar» e «Recusar» (recusar pede uma justificação curta).
- **Página Funcionários:** a janela «Indisponibilidades» mostra também os pedidos pendentes, com os mesmos botões.
- **Só os dias aprovados bloqueiam:** um pedido pendente ou recusado não tira o técnico do calendário nem das listas de escolha. O que o gerente marca diretamente fica logo aprovado, como agora.
- **Avisos:** o gerente recebe uma notificação na app quando chega um pedido; o funcionário recebe uma quando é aprovado ou recusado.

## Detalhes técnicos
- Migração em `profile_unavailabilities`: `status text not null default 'approved' check in ('pending','approved','rejected')`, `reviewed_by uuid`, `reviewed_at timestamptz`, `review_note text`. As linhas existentes ficam `approved`.
- RLS nova: funcionário pode INSERT só com `user_id = auth.uid()` e `status = 'pending'`; DELETE só das suas linhas pendentes. Leitura própria e gestão do gerente mantêm-se. Remover as policies duplicadas de gerente/leitura.
- RPC SECURITY DEFINER `review_unavailability(_id, _approve, _note)` (só gerente): define estado, revisor e insere notificação ao funcionário. Trigger AFTER INSERT com status pending notifica os gerentes aprovados.
- Filtrar `status = 'approved'` em `src/lib/unavailability.ts` (getBusy/checkBlockedTechs) e `src/hooks/useUnavailabilities.ts`, e na edge function `empregado-digital` (disponibilidade e atribuição); o hook passa a expor também os pendentes para os ecrãs de gestão.
- Componentes: `MyUnavailabilityRequests` (EmployeeDashboard), `PendingUnavailabilityRequests` (ManagerDashboard e EmployeeUnavailabilityDialog), reutilizando o formulário existente.
- Teste: só linhas aprovadas contam como bloqueio.
- Regra no AGENTS.md: só indisponibilidades aprovadas bloqueiam; pedidos dos funcionários entram como pendentes.
