# Corrigir "Erro ao carregar histórico: not allowed" para técnicos

## Causa
A função que carrega o histórico do equipamento só deixa entrar um técnico se ele estiver **atribuído diretamente** a uma OT desse equipamento. Um técnico que consegue abrir a OT por outra via (por exemplo, antigo técnico da OT retirado por "Sem material", ou que só registou horas) é recusado com "not allowed", embora veja a OT.

## Correção
- Alinhar a verificação de acesso do histórico com a regra usada nos anexos de equipamento: o técnico pode ver o histórico se tiver acesso a **qualquer OT aberta** desse equipamento (mesma regra de acesso às OTs que já existe).
- Gerentes e o próprio cliente continuam com acesso como hoje.
- No ecrã da OT, se mesmo assim não houver acesso, mostrar uma mensagem simples ("Sem histórico disponível") em vez do erro vermelho.

## Verificação
- Teste nos dados: técnico atribuído → vê; antigo técnico com acesso à OT → vê; técnico sem relação → recusado.
- Abrir a OT com a conta de um técnico e confirmar que o histórico aparece.

## Detalhes técnicos
- Migração: em `get_equipment_history`, substituir o ramo de employee por `public.can_access_equipment(_equipment, auth.uid())`.
- `EquipmentHistory.tsx`: tratar erro "not allowed" como estado vazio.
