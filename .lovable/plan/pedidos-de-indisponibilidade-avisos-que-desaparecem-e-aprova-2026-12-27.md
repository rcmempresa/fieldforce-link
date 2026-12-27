# Pedidos de indisponibilidade: avisos que desaparecem e aprovação pelo gerente

## O que verifiquei

- Neste momento não há nenhum pedido por decidir. Os últimos pedidos feitos por funcionários (Duarte, 11 de dezembro) foram decididos no dia seguinte, e não há erros registados na aprovação.
- Desde 11 de dezembro não chegou nenhum pedido novo de funcionários. Os dias do Eduardo de 21 e 22 de dezembro foram criados diretamente pelo gerente a 23 de dezembro, não por pedido.
- O cartão amarelo «Pedidos de indisponibilidade», com os botões Aprovar e Recusar, só existe no painel do gerente e só aparece enquanto há pedidos por decidir.
- O aviso «X pediu indisponibilidade» aparece na lista «Notificações», que só existe no painel de funcionário e no do cliente. O gerente Nuno Robinson também é funcionário, por isso vê o aviso nesse painel.
- Essa lista mostra apenas os 5 avisos mais recentes. Depois do último pedido chegaram 19 avisos de OTs ao gerente, que empurraram o aviso do pedido para fora da lista.
- Carregar num aviso de pedido não faz nada: só os avisos ligados a uma OT abrem alguma coisa, e não há botão para aceitar.
- Se a leitura dos pedidos falhar, o cartão amarelo esconde-se sem mostrar qualquer erro.

Conclusão: o aviso desaparece porque é empurrado pelos avisos de OTs, e não se consegue aceitar a partir dele porque não tem ação. Não encontrei nenhum pedido preso nem falha na aprovação em si; se o gerente viu uma mensagem de erro ao carregar em «Aprovar», preciso do texto dessa mensagem.

## O que vou alterar

1. Pedidos por decidir sempre visíveis para o gerente
   - O cartão «Pedidos de indisponibilidade» (com Aprovar e Recusar) passa a aparecer também no painel de funcionário quando quem está a ver é gerente, no topo.
   - Continua no topo do painel do gerente.

2. Avisos de pedidos deixam de desaparecer
   - Na lista «Notificações», os avisos de pedidos ainda por decidir ficam fixos no topo, fora do limite dos 5 mais recentes.
   - Cada um desses avisos ganha os botões «Aprovar» e «Recusar» (com motivo obrigatório na recusa), visíveis apenas para o gerente.
   - Depois de decidido, o aviso passa a mostrar «Aprovado» ou «Recusado» e volta a comportar-se como um aviso normal.
   - A lista atualiza sozinha quando um pedido é criado, alterado, cancelado ou decidido.

3. Lista de notificações no painel do gerente
   - Acrescentar a lista «Notificações» ao painel do gerente, que hoje não a tem.

4. Erros visíveis
   - Se os pedidos não puderem ser carregados, o cartão mostra «Não foi possível carregar os pedidos» com um botão para tentar de novo, em vez de se esconder.

5. Verificação
   - Criar um pedido de teste como funcionário, confirmar que aparece nos dois painéis e na lista, aprovar, e confirmar que o dia fica bloqueado; apagar o pedido de teste no fim.

## Detalhes técnicos

- `src/components/Notifications.tsx`: segunda consulta a `notifications` com `type = 'unavailability_request'`, cruzada por `payload.request_id` com `profile_unavailabilities` em `status = 'pending'`; juntar aos 5 mais recentes sem duplicar; subscrever também `UPDATE` de `notifications` e o evento `UNAVAILABILITY_CHANGED`.
- Reutilizar `PendingUnavailabilityRequests` (RPC `review_unavailability`) para os botões; marcar o aviso como lido após decidir.
- `src/hooks/useUnavailabilities.ts`: devolver `error` e não limpar a lista quando a leitura falha.
- `ManagerUnavailabilityRequests.tsx`: estado de erro com «Tentar de novo».
- `EmployeeDashboard.tsx`: mostrar `ManagerUnavailabilityRequests` quando o utilizador tem a função de gerente; `ManagerDashboard.tsx`: acrescentar `Notifications`.
- Sem alterações à base de dados: as regras e a RPC atuais já permitem tudo isto.
