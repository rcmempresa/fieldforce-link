# Várias categorias por técnico, escolhidas por OT

## Como fica a funcionar
- Em **Funcionários**, o gerente pode dar **várias categorias** a cada técnico (ex.: Oficial Laboral e Ajudante Laboral).
- Em cada **OT**, junto de cada técnico atribuído, o gerente associa:
  - a **categoria** em que ele trabalha nesta OT (só aparecem as categorias desse técnico);
  - o **tipo de serviço** que ele faz, quando a OT tem mais do que um (só aparecem os tipos da OT com preço nessa categoria).
- Exemplo: OT com «Reparação de refrigeração» e «Reparação de instalações elétricas». O João fica como Oficial na refrigeração (NR0760) e o Pedro como Ajudante na elétrica (NR0899). Cada um é valorizado com o seu preço.
- Se o técnico só tiver uma categoria, ela é escolhida automaticamente. Se tiver várias e ninguém escolher, a app usa a categoria que tiver preço para o tipo de serviço da OT. Se ainda assim houver dúvida, o quadro de valorização mostra «Escolher categoria» em vez de um valor.
- O laboral e o pós-laboral continuam a vir de cada sessão de horas. Cada categoria já tem os dois preços.

```text
OT ── técnico atribuído ── categoria nesta OT (Oficial / Ajudante)
                │
       sessões de horas (laboral / pós-laboral)
                ↓
   preço = categoria + tipo de serviço + regime
```

## O que muda no ecrã
- Funcionários: a categoria passa a permitir escolher várias (com etiquetas).
- Detalhe da OT (só gerente): seletor de categoria por técnico atribuído, e o quadro «Valorização» atualiza logo.
- Técnicos e clientes continuam sem ver preços nem categorias.

## Detalhes técnicos
- Remover a regra que limita cada funcionário a uma categoria (`employee_category_assignments_user_id_key`) e substituí-la por uma regra que impede repetir a mesma categoria (user_id, category_id).
- Novas colunas `work_order_assignments.category_id uuid null` → employee_categories e `work_order_assignments.service_type text null`. Atualizada só pelo gerente, com as permissões que já existem nas atribuições.
- `computeBilling`: usar o tipo de serviço da atribuição quando existir (senão o primeiro da OT com preço) e escolher a categoria por técnico nesta ordem: a da atribuição → a única que ele tem → a primeira das suas categorias com preço para o tipo de serviço → nenhuma (fica sem preço). Juntar testes para cada caso.
- `Employees.tsx`: selector múltiplo; `WorkOrderBilling` + secção de técnicos da OT: seletor por atribuição.
- Atualizar a regra de categorias no AGENTS.md.
