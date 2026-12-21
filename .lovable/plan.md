# Locais por cliente (Grupo Sousa)

## O que muda

Cada cliente passa a poder ter vários locais (por exemplo, hotéis ou empresas do mesmo grupo). Em cada OT e em cada equipamento escolhe-se o local, e esse local aparece nas listas, nos detalhes, na Folha de OT em PDF e nos emails.

## 1. Locais dentro do cliente

- Na página Clientes, cada cliente ganha o botão «Locais»: lista, adicionar, editar (nome, morada, notas) e desativar.
- Um local desativado deixa de poder ser escolhido, mas continua visível nas OTs antigas.
- O cliente vê os seus locais e pode adicionar novos; só o gerente edita ou desativa.

## 2. Escolher o local

- Criar e editar OT (gerente e cliente): novo campo «Local», que só aparece se o cliente tiver locais. Ao escolher, a «Morada do Local» é preenchida com a morada desse local (continua editável).
- Com um local escolhido, a lista de equipamentos mostra os desse local e os que ainda não têm local.
- Ficha do equipamento: novo campo «Local» (o texto livre «Localização / Morada» mantém-se para indicar a sala, piso, etc.).
- O local aparece nas listas de OTs, nos detalhes da OT, no calendário, na página de Equipamentos, na Folha de OT e nos emails de OT.
- Painel do cliente e lista de OTs do gerente: filtro por local.
- Clientes sem locais continuam exatamente como hoje.

## 3. Passar clientes para locais do Grupo Sousa

Na página Clientes, o gerente ganha a ação «Converter em local de outro cliente». Ao converter:

- é criado um local no cliente de destino com o nome e a morada do cliente antigo;
- as OTs, equipamentos, contratos e orçamentos do cliente antigo passam para o cliente de destino, já com esse local;
- os emails adicionais do cliente antigo passam para o cliente de destino;
- o cliente antigo sai da lista de clientes e a sua conta deixa de poder entrar.

Conversões feitas logo na entrega, para o Grupo Sousa, limitadas aos quatro locais confirmados:

| Cliente atual | OTs | Equipamentos | Conta com acesso real |
|---|---|---|---|
| Hotel Torre Praia | 0 | 0 | não |
| Hotel Praia Dourada | 0 | 0 | não |
| Porto Santo Line Transportes Marítimos | 1 | 0 | não |
| RESO Actividades Turísticas | 7 | 7 | sim (rfernandes@gruposousa.pt) |

As 5 OTs e os 3 equipamentos que o Grupo Sousa já tem ficam sem local até o gerente os atribuir.

Atenção à RESO: é a única com uma pessoa que já entrou na app (em setembro). Depois da conversão esse acesso deixa de funcionar; o email fica como contacto adicional do Grupo Sousa para continuar a receber os avisos. Quem entra passa a ser a conta do Grupo Sousa.

Não serão convertidos outros clientes nesta alteração. No futuro, o gerente poderá usar a mesma ação para acrescentar outros locais.

## 4. Assistente digital

- As consultas de OTs e equipamentos passam a devolver o nome do local.
- Criar OT e criar equipamento aceitam um local opcional pelo nome; se o nome não existir ou for ambíguo, o assistente responde com a lista de locais do cliente.

## Detalhes técnicos

- Nova tabela `client_locations` (client_id, name, address, notes, active), índice em client_id. RLS: gerente tudo; cliente lê e insere os seus; funcionário aprovado lê.
- Novas colunas opcionais `work_orders.location_id` e `equipments.location_id` (FK, indexadas). Alteração só aditiva.
- RPC `convert_client_to_location(_source uuid, _target uuid)` SECURITY DEFINER, só gerente, numa transação: cria o local, move `work_orders`, `equipments`, `maintenance_contracts`, `quotes`, `client_emails`, copia o email de login real para `client_emails` do destino (ignora os `@placeholder`), e remove a função `client` do antigo. Recusa se a origem tiver contratos de horas (`client_hour_quotas`) ou se origem = destino. Não apaga a conta nem o histórico de notificações/emails.
- Frontend: `ClientLocationsDialog.tsx`, `LocationSelect.tsx` partilhado, alterações em `Clients.tsx`, `CreateWorkOrderDialog.tsx`, `CreateClientWorkOrderDialog.tsx`, `EditWorkOrderDialog.tsx`, `EquipmentFormFields.tsx`, `EquipmentPicker.tsx`, `WorkOrders.tsx`, `WorkOrderDetails.tsx`, `ClientDashboard.tsx`, `Equipments.tsx`, `generateWorkOrderPDF.ts`.
- Funções: `empregado-digital`, `regenerate-work-order-pdf` e a função de emails de OT passam a incluir o local.
- Regra de filtragem de equipamentos por local em `src/lib/locations.ts` com teste; teste do assistente para local ambíguo/inexistente.
- `AGENTS.md`: regra de que locais vivem em `client_locations` e a fusão de clientes é feita só pela RPC.

## Verificação

- Depois da conversão, confirmar por consulta que as 8 OTs e 7 equipamentos estão no Grupo Sousa com o local certo e que os quatro clientes saíram da lista.
- No ecrã, como gerente: criar uma OT do Grupo Sousa escolhendo «Hotel Torre Praia» e confirmar morada, equipamentos filtrados e local na Folha de OT.
