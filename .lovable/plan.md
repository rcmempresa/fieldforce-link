# Indisponibilidades por dias específicos e bloqueio visível nas OTs

## 1. Adicionar indisponibilidade (Funcionários → «Indisponibilidades»)
Dois modos à escolha no formulário:
- **Período:** de um dia a outro dia, como hoje.
- **Dias específicos:** um calendário onde se clicam um ou vários dias soltos (ex.: 3, 7 e 12). Cada dia escolhido fica guardado como bloqueio de um dia, com o mesmo motivo e as mesmas notas.

A lista de períodos já marcados mostra os dias soltos como «03/12/2026» (sem «–»). Cada um pode ser removido à parte.

## 2. OTs pendentes, por aceitar, sem técnico, criar e editar
Onde se escolhe data e técnico:
- **Técnico primeiro, depois a data:** no calendário de escolha da data, os dias em que algum dos técnicos escolhidos está bloqueado aparecem riscados e não se podem escolher. Por baixo aparece a explicação, ex.: «🏖️ Eduardo em férias: 3–7 dez».
- **Data primeiro, depois o técnico:** os técnicos bloqueados nesse dia passam a aparecer na lista, mas a cinzento, com a etiqueta «🏖️ Férias — bloqueado», e não se podem selecionar. Hoje simplesmente desaparecem.
- Um técnico já atribuído antes do bloqueio continua com o aviso vermelho para o trocar.

## Detalhes técnicos
- EmployeeUnavailabilityDialog: alternador Período/Dias; no modo Dias, `Calendar mode="multiple"` e inserção de uma linha por dia (start_date = end_date). Sem alterações à base de dados.
- SlotDateTimePicker: nova prop opcional `blockedUserIds: string[]`. Usa useBlockedLookup para desativar (`disabled`) os dias bloqueados desses técnicos e mostra o resumo. É passada por CreateWorkOrderDialog, EditWorkOrderDialog, ManagerDashboard (pedidos e pendentes) e UnassignedWorkOrders, com os técnicos selecionados.
- Listas de técnicos: trocar `hideBlocked` por renderização desativada com etiqueta do motivo (novo helper `blockReasonFor`). O teste é atualizado para «bloqueado não selecionável».
- Atualizar a regra do AGENTS.md: os técnicos bloqueados aparecem desativados, em vez de escondidos.
