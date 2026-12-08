# Tipo de serviço por técnico na OT, com categoria automática

## Objetivo
Na OT, o gerente escolhe para cada técnico **o tipo de serviço** que ele vai fazer (terceiro campo). A app descobre sozinha a categoria do técnico para esse serviço (ex.: Oficial na bomba de calor, Ajudante na refrigeração) e calcula as horas × preço correto no relatório final.

```text
Técnico  +  Tipo de serviço (gerente escolhe)
        -> categoria que o técnico tem para esse serviço (Funcionários)
        -> preço laboral / pós-laboral dessa categoria e serviço
        -> horas das sessões x preço = valor no relatório
```

## 1. Funcionários: ligar cada serviço à categoria
- No funcionário, uma tabela "Tipo de serviço -> Categoria": para cada serviço que ele faz, escolhe-se Oficial Laboral, Ajudante Laboral, etc.
- Um técnico pode ter categorias diferentes em serviços diferentes.
- Mantém-se uma categoria "geral" opcional, usada quando o serviço não tem categoria própria.

## 2. OT: terceiro campo por técnico
- Ao atribuir técnicos (criar/editar OT e quadro «Valorização»), cada técnico tem o campo **Tipo de serviço**, com a lista dos tipos da OT.
- Ao escolher o técnico e o serviço, a categoria aparece preenchida automaticamente (só leitura, com opção do gerente forçar outra).
- Se o técnico não tiver categoria para esse serviço, aparece aviso «Sem categoria para este serviço».

## 3. Cálculo
- Cada sessão de horas é valorizada pelo serviço do técnico nessa OT (ou pelo serviço indicado na própria sessão, se existir).
- Laboral/pós-laboral continua a vir de cada sessão; usa o preço pós-laboral da categoria (NR0915/NR0916 quando aplicável).
- Total por técnico e total da OT no quadro «Valorização» e no relatório final (Folha de OT), visível só para o gerente.

## 4. Preços do ficheiro
- Confirmar/atualizar os preços do novo ficheiro por categoria e serviço (ex.: Refrigeração Oficial NR0760 35,50 € / Ajudante NR0896 28,95 €).

## Detalhes técnicos
- Usa `employee_category_assignments.service_type` (já existe) para resolver categoria = assignment com (user, service_type), senão a geral.
- `work_order_assignments.service_type` passa a ser o campo principal; `category_id` fica como override manual.
- `computeBilling` (src/lib/billing.ts): prioridade sessão.service_type > assignment.service_type > primeiro tipo da OT; categoria = override > por serviço > geral. Testes atualizados.
- Folha de OT PDF: secção de valorização apenas na versão do gerente (ASCII).

## Fora de âmbito
- Deslocação (NR0763/NR0905), Lido Sol II e CCTV & Alarmes.
