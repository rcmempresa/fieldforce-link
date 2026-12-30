# Substituir o catálogo de materiais pela lista do ficheiro

## O que encontrei

- O catálogo atual tem 1218 materiais (incluindo os 256 adicionados há pouco).
- O ficheiro tem 908 artigos, todos com referência única do tipo NR (ex.: NR0180). Dois deles (tubos de cobre NR0116 e NR0117) têm aspas no nome que partem a linha; serão corrigidos na leitura.
- Unidades no ficheiro: 789 «Uni.», 100 «m» e 17 «Hrs» (serviços como mão de obra e reparações, mais um artigo de sapatos de segurança).
- 446 artigos têm resumo (ex.: «prateleira 27»), 638 têm preço e todos têm stock. Nenhum tem imagem.
- Há 6 nomes repetidos com referências diferentes.
- Os materiais já registados nas OTs (5 registos) guardam o nome em texto e não dependem do catálogo, por isso não se perdem.
- Hoje qualquer utilizador com sessão iniciada pode ler os materiais ativos, e só o gerente os pode alterar.

## O que vai ser feito

1. **Cópia de segurança**: guardar a lista atual (1218 materiais) numa folha de cálculo nos seus Ficheiros, para poder ser consultada ou reposta.
2. **Novos campos no catálogo**: stock e resumo em cada material.
3. **Preços só para o gerente**: preço sem IVA, valor do IVA e preço com impostos ficam guardados à parte, com acesso exclusivo do gerente. Os técnicos e clientes nunca os recebem.
4. **Apagar todos os materiais atuais** e **inserir os 908 artigos do ficheiro**, tal como estão: nome, referência NR, unidade, resumo, stock e preços. Todos ficam ativos.
   - «Uni.» passa a Unidade(s), «m» a Metro(s) e «Hrs» a uma nova unidade Hora(s).
   - As 17 linhas em horas entram também, porque pediu a lista completa.
5. **Ecrã «Catálogo de Materiais» (gerente)**: mostrar referência, resumo, stock e preços em cada material; permitir editá-los e preenchê-los ao criar um material; a pesquisa passa a encontrar também pelo resumo.
6. **Escolha de material na OT (técnicos)**: mostrar a referência e o resumo junto ao nome, para distinguir os nomes repetidos e saber a prateleira; pesquisa por nome ou referência. Sem preços.
7. **Verificação**: confirmar 908 materiais, referências únicas, valores iguais aos do ficheiro, e no ecrã que o gerente vê os preços e o técnico não.
8. Atualizar a regra guardada: as referências passam a ser as NR do ficheiro (antes eram numéricas).

## Detalhes técnicos

- Migração: `material_catalog` ganha `stock numeric` e `summary text`; nova tabela `material_prices` (`material_id` PK com FK e eliminação em cascata, `price_excl_vat`, `vat_amount`, `price_incl_vat`), com RLS apenas para gerente (`has_role`) e `service_role`.
- Primeiro passo da construção: confirmar que os clientes não usam o catálogo; se assim for, limitar a leitura de `material_catalog` a gerentes e funcionários, para o stock e a prateleira não ficarem visíveis a clientes.
- Dados: `DELETE` com confirmação sua, depois `COPY` dos 908 artigos (ficheiro em Latin-1, separador `;`, números com vírgula decimal), `created_by` = gerente Nuno Robinson.
- `src/lib/materialCatalog.ts`: leitura paginada mantém-se; os preços são lidos à parte só no ecrã do gerente. Testes atualizados.
- `MaterialCatalog.tsx` e `WorkOrderMaterials.tsx`: novos campos, unidade `h`.
- O assistente digital não usa o catálogo, por isso não muda.

## Ideias opcionais

- Impedir referências repetidas no catálogo.
- Descontar o stock automaticamente quando um material é usado numa OT.
