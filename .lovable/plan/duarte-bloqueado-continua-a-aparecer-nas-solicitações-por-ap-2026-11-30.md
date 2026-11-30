# Duarte bloqueado continua a aparecer nas solicitações por aprovar

## O que encontrei
- Os bloqueios do Duarte estão bem guardados: 1, 2 e 3 de dezembro (Férias), criados hoje às 10:49.
- Há também um bloqueio antigo de **1 a 3 de novembro** com a nota "Não vem trabalhar dia 1 a 3 de Dezembro!" — foi marcado no mês errado.
- Causa principal: as páginas carregam a lista de bloqueios **uma única vez** quando abrem. O painel do gerente já estava aberto antes de bloquear o Duarte, por isso continuou a mostrá-lo livre até recarregar a página.
- Na secção «Aguardando aprovação», a lista «Disponibilidade dos funcionários» mostra o técnico bloqueado com o mesmo aspeto de um técnico livre, e o calendário dessa secção não sabe que técnicos foram escolhidos, por isso não desativa os dias bloqueados deles.
- Ao gravar (aprovar, criar, editar, agendar) não há uma última verificação: um técnico já marcado antes do bloqueio é aceite sem aviso.

## O que vou mudar
1. **Bloqueios sempre atualizados**: a lista de bloqueios passa a atualizar-se sozinha quando alguém adiciona ou remove uma indisponibilidade, e também quando se volta à janela da app. Vale para todas as páginas que usam bloqueios (painel do gerente, criar/editar OT, detalhe da OT, «Sem técnico», calendários, contratos).
2. **Aguardando aprovação**:
   - Técnico bloqueado aparece a cinzento, riscado, com «🏖️ Férias — bloqueado», e não pode ser escolhido.
   - O calendário recebe os técnicos escolhidos e desativa os dias em que estão bloqueados.
3. **Verificação ao gravar**, em todos os sítios onde se criam ou atualizam OTs com data e técnico (aprovar solicitação, agendar pendentes, criar, editar, detalhe da OT, «Sem técnico», criar OT de contrato): se algum técnico escolhido estiver bloqueado nesse dia, a gravação para e mostra «Duarte está em férias nesse dia — escolha outro técnico ou outra data.»
4. **Corrigir o bloqueio de novembro**: apagar o registo de 1–3 novembro do Duarte, já que o de dezembro está correto (precisa de aprovação para mexer nos dados).

## Detalhes técnicos
- `useUnavailabilities`: subscrição realtime a `profile_unavailabilities` (habilitar a tabela na publicação realtime via migração) + recarregar em `visibilitychange`/`focus`; `useBlockedLookup` e `SlotDateTimePicker` herdam.
- ManagerDashboard: badges de disponibilidade usam `labelFor` para o estilo bloqueado; `SlotDateTimePicker` recebe `blockedUserIds={orderTechs[request.id]}` nas solicitações e nos pendentes; `approveRequest` e o agendamento verificam `getBlockedUserIds(date)` contra os técnicos escolhidos (o `force` do horário cheio não contorna bloqueios).
- Helper partilhado `assertNoBlockedTechs(date, ids, names)` em `src/lib/unavailability.ts`, usado em CreateWorkOrderDialog, EditWorkOrderDialog, WorkOrderDetails, UnassignedWorkOrders, ContractScheduleFields; teste unitário para a regra.
- O assistente digital mantém o `force: true` (sem alteração).
