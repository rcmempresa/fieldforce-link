# Corrigir o erro ao fechar OTs (técnico)

## O que se passa
Quando o técnico conclui a OT, ela passa a «A faturar». Pela regra já combinada, o técnico deixa de ter acesso aos detalhes de OTs fechadas. Logo a seguir a concluir, a página tenta recarregar a OT; como ele já não tem acesso, aparece «Erro ao carregar detalhes da ordem de trabalho». A OT fica bem fechada — o erro é só o recarregamento.

## O que vai mudar
- Depois de concluir com sucesso, o técnico vê «OT concluída com sucesso» e volta automaticamente para a sua lista de OTs, sem o aviso de erro.
- O gerente continua na página da OT, que recarrega normalmente.
- Se um técnico abrir uma OT que já foi fechada (por exemplo um link antigo), vê uma mensagem clara: «Esta OT já foi concluída e já não está disponível», em vez do erro genérico.

## Detalhes técnicos
- `src/pages/WorkOrderDetails.tsx`: no `onSuccess` do diálogo de conclusão (≈ linha 1074), se não for gerente, navegar para a lista em vez de chamar `fetchWorkOrderDetails()`.
- Em `fetchWorkOrderDetails`, quando o erro é "nenhuma linha" (PGRST116) para não gerente, mostrar a mensagem de OT fechada/sem acesso.
- Rever também o fluxo de concluir a partir do `EmployeeDashboard` para garantir que não recarrega detalhes da OT fechada.
- Verificar no ecrã com conta de técnico a concluir uma OT de teste.
