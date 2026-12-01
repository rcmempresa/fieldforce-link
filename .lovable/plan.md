# Novos tipos de serviço e vários tipos por OT

## O que muda
- A lista de tipos de serviço passa a ser: Garantia + os 9 novos (Cedência de mão de obra Laboral Oficial NR0754, Cedência de mão de obra Laboral Ajudante NR0755, Instalação de ar-condicionado NR0756, Instalação de bomba calor AQS NR0757, Reparação de eletrodomésticos NR0758, Reparação de equipamentos industriais NR0759, Reparação de equipamentos de refrigeração NR0760, Reparação de instalações elétricas NR0761, Reparação de bomba calor AQS NR0762). Sem preços por agora.
- Reparação, Manutenção e Instalação deixam de poder ser escolhidos.
- Ao criar/editar uma OT (gerente e cliente) escolhe-se um ou mais tipos (caixas de seleção, pelo menos um obrigatório).
- Listas, detalhe da OT, painel do gerente, Folha de OT em PDF e filtros mostram todos os tipos da OT.
- Estatísticas do painel: o gráfico por tipo de serviço conta cada tipo; uma OT com 2 tipos conta em ambos.
- OTs antigas mantêm «Reparação», «Instalação» ou «Manutenção» só para histórico e estatísticas; esses nomes não aparecem para escolher em OTs novas.
- Assistente digital passa a aceitar e devolver a lista de tipos.

## Detalhes técnicos
- Nova coluna `work_orders.service_types text[] not null default '{}'` com check de valores permitidos (códigos escolhíveis: warranty, labor_official, labor_helper, install_ac, install_heat_pump, repair_appliances, repair_industrial, repair_refrigeration, repair_electrical, repair_heat_pump; antigos só de histórico: repair, installation, maintenance); backfill copia o tipo antigo tal como está.
- `service_type` (enum) fica como está, marcado DEPRECATED; mantém-se preenchido com um valor compatível para não partir a versão publicada nem os RPCs de contratos.
- Lista única em `src/lib/serviceTypes.ts` (código, nome, referência) usada em todos os ecrãs, PDF e estatísticas; teste da conversão das OTs antigas.
- Ficheiros: CreateWorkOrderDialog, CreateClientWorkOrderDialog, EditWorkOrderDialog, CompleteWorkOrderDialog, ManagerDashboard, WorkOrders/filtros, WorkOrderDetails, generateWorkOrderPDF, regenerate-work-order-pdf, empregado-digital (+testes), RPC create_contract_work_order.
- OTs criadas pelos contratos de manutenção continuam com «Manutenção» (`service_types = {maintenance}`), atribuído automaticamente; não aparece para escolher.
