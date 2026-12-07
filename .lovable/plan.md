# Categoria do técnico definida por tipo de serviço

## Problema
Hoje a categoria escolhe-se **uma vez por técnico em cada OT**. Se o João é Oficial em «Reparação de bomba calor AQS» e Ajudante em «Reparação de equipamentos de refrigeração», a app não sabe sozinha qual usar. Se fizer as duas coisas na mesma OT, as horas não se separam.

## Solução
1. **Em Funcionários, por técnico: categoria para cada tipo de serviço.** Em vez de etiquetas soltas, cada técnico tem uma pequena tabela:
   ```text
   João
   Reparação de bomba calor AQS ............ Oficial Laboral
   Reparação de equipamentos de refrigeração  Ajudante Laboral
   Reparação de instalações elétricas ...... Oficial Laboral
   ```
   Só aparecem as categorias que têm preço para esse tipo de serviço.
2. **Na OT é automático.** A app sabe o tipo de serviço e o técnico, e vai buscar a categoria certa. Deixa de ser preciso escolher a categoria na OT (o campo fica só para casos excecionais).
3. **Mesmo técnico com dois tipos de serviço na mesma OT:** ao iniciar uma sessão de horas, se a OT tiver mais do que um tipo, o técnico escolhe em qual está a trabalhar. Por defeito fica o primeiro. O gerente pode corrigir ao editar as sessões. Assim as horas de bomba de calor (Oficial) e as de refrigeração (Ajudante) ficam separadas e com o preço certo.
4. O laboral e o pós-laboral continuam a vir de cada sessão.

```text
sessão de horas ─ técnico + tipo de serviço da sessão + regime
        ↓
categoria do técnico para esse tipo (Funcionários)
        ↓
preço da tabela (categoria + tipo + regime)
```

## Detalhes técnicos
- `employee_category_assignments`: nova coluna `service_type text null`; regra única passa a (user_id, service_type). Linhas existentes sem tipo continuam a valer como «categoria geral» (usada quando não há uma definida para o tipo).
- `time_entries.service_type text null`, escolhido ao iniciar a sessão quando a OT tem vários tipos; editável no diálogo de edição de sessões.
- `computeBilling` agrupa por técnico + tipo da sessão + regime. Categoria, por ordem: a escolhida na OT (exceção), a do técnico para esse tipo, a categoria geral do técnico. Se nenhuma servir, fica «Sem preço definido». Testes para o caso do João.
- Funcionários: editor «Categorias por tipo de serviço» por técnico. Quadro «Valorização» mostra uma linha por tipo/categoria/regime.
- Atualizar a regra no AGENTS.md.
