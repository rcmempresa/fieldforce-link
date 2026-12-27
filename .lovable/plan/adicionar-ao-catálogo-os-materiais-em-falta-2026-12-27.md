# Adicionar ao catálogo os materiais em falta

## Objetivo
Adicionar ao Catálogo de Materiais apenas os artigos do ficheiro exportado que ainda não existem, sem tocar nos materiais atuais, sem criar duplicados e deixando os casos duvidosos numa lista para rever.

## Ponto de partida (confirmado)
- O catálogo tem 962 materiais, todos ativos, com referências numéricas (a mais alta é 1773) e unidades `un`, `m` e `m2`.
- O ficheiro tem 906 linhas: 789 em «Uni.», 100 em «m» e 17 em «Hrs».
- As referências NR do ficheiro não correspondem às referências numéricas do programa, por isso a comparação é feita pelo nome.
- Na comparação por nome feita antes: 306 linhas já existem, 242 são parecidas com um material existente e 358 não têm nada parecido.

## Passos

1. Repetir a comparação por nome com os dados atuais
   - Ignorar maiúsculas, acentos e pontuação, mas manter medidas, modelos e potências (2,5 mm não é 25 mm).
   - Classificar cada linha em: já existe, novo, a rever, serviço, repetido no ficheiro.

2. Separar o que não é material
   - As 17 linhas em «Hrs» (mão de obra, deslocações, prestações de serviços) ficam de fora: são serviços e os seus preços já vivem nos preços por categoria.

3. Tratar os repetidos do próprio ficheiro
   - Seis designações aparecem duas vezes com referências NR diferentes; entra só uma de cada.

4. Preparar a lista «a rever» (não é adicionada)
   - Folha de cálculo nos seus Ficheiros com: referência NR, designação do ficheiro, material mais parecido do programa e a diferença encontrada.
   - Inclui as referências 897 e 899, que têm nomes diferentes no ficheiro e no programa.
   - Depois de a rever, diz-me quais são novos e adiciono-os numa segunda passagem.

5. Adicionar os artigos novos
   - Só as linhas sem nenhum material parecido (cerca de 357 designações, menos serviços e repetidos).
   - Nome tal como está no ficheiro; unidade «Uni.» passa a `un`, «m» fica `m`; ficam ativos.
   - Referência: o número livre seguinte, a partir de 1774, pela ordem do ficheiro, mantendo a regra das referências numéricas.
   - Mostro primeiro a lista e a contagem exata; só depois adiciono.

6. Verificar
   - Contagem antes e depois: o total deve subir exatamente o número de artigos adicionados.
   - Nenhum nome duplicado novo e nenhum material antigo alterado.
   - Confirmar na página Catálogo de Materiais que os novos aparecem e se podem escolher numa OT.

## Fora deste plano
- Preços, stock, resumo («prateleira») e imagens do ficheiro: o catálogo não guarda estes dados.
- Alterar ou apagar materiais existentes.

## Ideias opcionais
- Guardar também a referência NR original de cada material, para poder pesquisar por ela.
- Guardar a prateleira e o stock de cada material.

## Detalhes técnicos
- Tabela `public.material_catalog` (`name`, `default_unit`, `active`, `reference`, `created_by`); sem alteração de esquema.
- Inserção num único `INSERT ... SELECT` com `WHERE NOT EXISTS` sobre o nome normalizado, para que repetir a operação não crie duplicados; `created_by` = gerente existente.
- Ficheiro lido em Latin-1, separador `;`, linhas de artigo identificadas pela referência `NR`.
- Folha de revisão em `/mnt/documents/materiais_a_rever.xlsx`.
