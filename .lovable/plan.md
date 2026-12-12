# Horas corretas, nomes dos técnicos e estado «Pausado» no painel do cliente

## O que encontrei
- **N/A**: o cliente não tem permissão para ler o nome dos técnicos nem a lista de técnicos atribuídos à OT. Por isso, no detalhe da OT, cada técnico aparece como «N/A», e no calendário do cliente os nomes não aparecem.
- **Sempre «Pausado»**: no detalhe da OT, qualquer técnico que já registou horas e não tem sessão aberta é marcado «Pausado», mesmo numa OT já «A faturar» ou «Faturada». Ninguém está de facto pausado nesses casos.
- **Horas**: o cliente lê as horas, mas mostra-as em decimal (ex.: «2.5h»), e os técnicos sem nome ficam agrupados como «N/A", o que confunde as horas por técnico.

## O que vou mudar
1. **Nomes dos técnicos para o cliente**: o cliente passa a ver o nome (só o nome) dos técnicos que trabalharam ou estão atribuídos às suas OTs. Nunca vê preços, categorias nem dados de outros clientes.
2. **Estado de cada técnico na OT**, trocado assim:
   - Sessão aberta → «Ativo»
   - OT «A faturar», «Faturada» ou «Aguarda Nota de Encomenda» → «Terminado»
   - OT aberta, com última sessão terminada por um motivo de pausa → «Pausado» (com o motivo)
   - OT aberta, já trabalhou e terminou a sua parte sem pausa registada → «Terminado»
   - Nunca trabalhou → «Novo»
3. **Horas iguais às do gerente** no painel do cliente: por OT, por técnico (laboral/pós-laboral) e por mês, no formato «Xh Ymin», com o mesmo cálculo da vista do gerente.
4. O estado «Pausada» da OT passa a ter nome e cor próprios no painel do cliente (hoje aparece o código em inglês).

## Detalhes técnicos
- Função SECURITY DEFINER `client_work_order_team(_wo_ids uuid[])` que devolve user_id, nome, horas laborais/pós-laborais e se está atribuído, só para OTs com `client_id = auth.uid()`; usada em `ClientDashboard.tsx` e em `WorkOrderDetails.tsx` quando o utilizador é cliente. Não abre RLS de `profiles`.
- Estado por técnico calculado numa função em `src/lib` com testes (`Terminado` em OTs fechadas, `Pausado` só com `pause_reason`).
- Formatação de horas com o helper existente `formatHoursDetailed`.
