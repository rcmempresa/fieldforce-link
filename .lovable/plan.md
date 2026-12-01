# Categorias de funcionários

## O que muda
- Em Funcionários, novo botão «Categorias» (só gerente): criar, renomear, desativar categorias (ex.: Oficial, Ajudante).
- Cada funcionário ganha um campo «Categoria» escolhido numa lista, visível como etiqueta no cartão do funcionário e editável pelo gerente.
- Cada categoria já guarda um campo opcional «Valor/hora (€)», escondido por agora, para ligar mais tarde ao custo das horas.
- Uma categoria em uso não é apagada, apenas desativada (deixa de aparecer para escolher).

## Detalhes técnicos
- Nova tabela `employee_categories` (name único, hourly_rate numeric nulo, active boolean, created_at). Gerentes gerem; funcionários e gerentes leem. GRANTs + RLS com has_role.
- Nova tabela `employee_category_assignments` (user_id único → profiles, category_id). Gerentes escrevem; leitura para gerentes e o próprio. Evita pôr dados geridos pelo gerente em `profiles`, que o utilizador pode editar.
- UI em `src/pages/Employees.tsx`: diálogo de gestão de categorias e seletor por funcionário.
