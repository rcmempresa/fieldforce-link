# Ver OTs por local em cada cliente

## O que muda

Na página Clientes, cada cliente passa a ter uma ação «OTs por local», separada do botão «Locais» que já serve para criar e editar locais. A ação abre a área que já reúne o calendário, as OTs do dia e as estatísticas de horas, agora com um seletor de local.

O seletor terá:

- «Todas as OTs»: mostra todas as OTs do cliente, incluindo as que ainda não têm local;
- uma opção por cada local desse cliente, incluindo locais desativados quando têm OTs antigas;
- «Sem local definido»: mostra apenas as OTs que ainda não foram associadas a um local.

## Comportamento do filtro

- Ao escolher um local, o calendário só assinala os dias com OTs desse local.
- A lista «Ordens de Trabalho» do dia escolhido mostra apenas as OTs desse local.
- O resumo, as horas por mês, a divisão laboral/pós-laboral e a lista «Por OT» passam a contar apenas horas das OTs desse local.
- Ao voltar a «Todas as OTs», o calendário e todos os totais voltam a incluir o cliente inteiro.
- O nome do local escolhido fica visível na área filtrada e é reposto ao trocar de cliente.
- Clientes sem locais continuam a poder abrir o calendário e ver todas as suas OTs; nesse caso não aparece um seletor vazio.

Não serão alterados estados, horas, datas ou associações das OTs: esta funcionalidade apenas filtra a informação apresentada.

## Detalhes técnicos

- Em `Clients.tsx`, incluir `location_id` nas duas consultas de OTs e manter as OTs e sessões carregadas como fonte comum.
- Aplicar o mesmo conjunto de OTs filtradas ao calendário, à lista diária e a `computeClientHoursStats`, para calendário e horas nunca divergirem.
- Reutilizar `useClientLocations` e o aspeto de `LocationFilter`, incluindo locais inativos necessários ao histórico.
- Colocar a regra de correspondência entre OT e filtro numa função partilhada em `src/lib/locations.ts`.
- Não é necessária qualquer alteração à base de dados: serão usados os campos `work_orders.location_id` e `client_locations` já existentes.

## Verificação

- Testes da regra de filtro: «Todas as OTs» inclui todas, um local só inclui as suas OTs e «Sem local definido» só inclui OTs sem local.
- Num cliente com OTs em mais do que um local, confirmar no ecrã que mudar o local altera os dias assinalados, as OTs do dia e todas as estatísticas.
- Confirmar que «Todas as OTs» repõe os totais completos e que um cliente sem locais continua a abrir o calendário normalmente.
