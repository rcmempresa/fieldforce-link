# Cliente: técnicos de cada OT e horas por mês iguais às do gerente

## O que encontrei
- **Técnicos não aparecem:** o painel do cliente pede ao sistema a lista de técnicos de cada OT, mas o cliente não tem permissão para a ler, e a resposta vem sempre vazia. Também não tem permissão para ler os nomes. Por isso o cartão da OT, a lista do dia e o resumo «Horas por técnico» ficam sem nomes, e o detalhe da OT mostra «N/A».
- **Correção anterior não ficou ativa:** a alteração feita fora daqui no dia 12 (permitir ao cliente ler os perfis dos técnicos) nunca chegou a ser aplicada. Mesmo que fosse aplicada, não resolvia o problema, porque o cliente continuaria sem ver as atribuições. Além disso daria ao cliente acesso ao telefone, à morada e ao NIF dos técnicos.
- **Horas:** o cliente e o gerente contam as horas pela data real do trabalho, mas o painel do cliente não tem a lista mês a mês que o gerente vê em Clientes. Em alguns sítios as horas ainda aparecem como «2.5h» e não no formato «Xh Ymin».

## O que muda
1. **Nomes dos técnicos no painel do cliente:** em cada OT aparecem os técnicos atribuídos e os que registaram horas, cada um com as suas horas (laboral e pós-laboral). O cliente vê só o nome, nunca outros dados.
2. **Detalhe da OT para o cliente:** o «N/A» passa a mostrar o nome do técnico, e o estado continua «Terminado» quando a OT está fechada.
3. **Horas por mês iguais às do gerente:** o cliente passa a ter o mesmo quadro de horas que o gerente vê na ficha do cliente: hoje, semana, mês, os últimos 12 meses (total, laboral e pós-laboral) e as horas por OT. As contas são as mesmas, por isso os números ficam iguais nos dois lados.
4. **Formato:** todas as horas do painel do cliente passam a aparecer como «Xh Ymin» ou «X min».

## Como vou confirmar
- Comparar, para um cliente real, os totais de cada mês calculados diretamente nos dados com o que o gerente vê em Clientes e com o que o cliente vê.
- Abrir a app como cliente e confirmar que aparecem os nomes dos técnicos numa OT com horas registadas.

## Detalhes técnicos
- `ClientDashboard.tsx`: deixar de embutir `work_order_assignments`/`profiles` na consulta de `work_orders`; depois de carregar as OTs, chamar a RPC `work_order_people_names(_wo_ids)` (migração 0045, já aplicada, só nome, SECURITY DEFINER e valida `client_id = auth.uid()`) e construir `nameMap` + lista de atribuídos por OT. Manter `time_entries` embutido (a política RLS do cliente já permite ler todas as sessões das suas OTs).
- `WorkOrderDetails.tsx`: quando o utilizador é cliente, preencher os nomes em `fetchEmployeeHours` com a mesma RPC, em vez de depender de `profiles!..._fkey` e da lista de funcionários (que o cliente não carrega).
- Extrair o cálculo de `fetchClientHours` em `Clients.tsx` para `src/lib/clientHours.ts` (`computeClientHoursStats(workOrders, timeEntries, now)`), usado pelo gerente e pelo cliente; adicionar o quadro de 12 meses ao painel do cliente. Teste em `src/lib/clientHours.test.ts` (agrupamento por `start_time`, divisão laboral/pós-laboral, OT sem data incluída).
- Paginar as `time_entries` na ficha do gerente (`.in(...)` corta a 1000 linhas) para os dois lados não divergirem em clientes com muitas sessões.
- Não aplicar `supabase/migrations/20261212000000_clients_view_assigned_profiles.sql` (exporia campos privados dos técnicos); registar em AGENTS.md que os nomes de técnicos para clientes vêm só da RPC `work_order_people_names`.
