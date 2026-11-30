# Bloquear dias de técnicos

Hoje, os dias bloqueados (Férias, Baixa médica, Folga, Feriado, Outro) já se registam em Funcionários → «Indisponibilidades», mas só mostram um aviso amarelo. O técnico continua a aparecer como disponível. Passa a funcionar como bloqueio a sério.

## O que muda para o gerente

- **Registar o bloqueio:** continua a ser feito no mesmo sítio (Funcionários → «Indisponibilidades»). Dá para bloquear um dia ou um período, com motivo e notas.
- **Escolher técnico numa OT (criar, editar, detalhe da OT, separador «Sem técnico»):** quem está bloqueado no dia da OT deixa de aparecer na lista para escolher. Um técnico que já estava atribuído antes do bloqueio continua visível, com a etiqueta «🏖️ Férias» a vermelho, para o gerente saber que tem de o trocar.
- **Escolher data e hora (horários 9/11/14/16…):** os técnicos bloqueados não contam como livres. Se todos os técnicos estiverem bloqueados ou ocupados, esse horário aparece como cheio.
- **Calendário do gerente:** os técnicos bloqueados nesse dia não aparecem como disponíveis. Em vez disso, surge uma linha «Ausentes: Eduardo (Férias)».
- **Calendário do técnico:** os seus dias bloqueados aparecem marcados a cinzento, com o motivo.
- **Assistente digital:** já recusa atribuir um técnico num dia bloqueado, a não ser que o gerente confirme. Fica como está.

## Detalhes técnicos

- `src/lib/unavailability.ts` (novo ou alargado): `getUnavailableUserIds(date)` e `getUnavailabilityMap(start, end)` leem `profile_unavailabilities` (start_date ≤ dia ≤ end_date, dias de Lisboa).
- `employeeAvailability.ts`: `getBusyEmployeeIds` junta os ids bloqueados. O cálculo de cheio/overbooking no SlotDateTimePicker conta os técnicos bloqueados como ocupados.
- CreateWorkOrderDialog, EditWorkOrderDialog, WorkOrderDetails e UnassignedWorkOrders filtram os técnicos bloqueados das listas para escolher e mantêm os já atribuídos, com etiqueta. O UnavailabilityWarning passa a vermelho para os que já estavam atribuídos.
- ManagerDashboard e EmployeeDashboard: os calendários carregam o mapa de indisponibilidades do mês visível.
- Sem alterações à base de dados: a tabela e as regras de acesso já existem. Antes de começar, confirmo que técnicos e gerentes conseguem ler a tabela.
- Teste: um técnico bloqueado num dia sai da lista de disponíveis e conta como ocupado no horário.
