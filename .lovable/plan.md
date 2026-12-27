# Adicionar os 256 materiais autorizados

## Objetivo
Adicionar exclusivamente os 256 artigos da folha «A adicionar» de `materiais_comparacao.xlsx`, ativos e disponíveis para os técnicos nas OTs, conforme autorizado.

## Confirmações
- A folha contém 256 artigos, com referências numéricas de 1774 a 2029.
- O catálogo tem atualmente 962 materiais, todos ativos; a maior referência numérica é 1773.
- Nenhuma referência entre 1774 e 2029 está ocupada na consulta realizada.

## Execução
1. Voltar a verificar referências e designações imediatamente antes da importação, para evitar duplicados caso o catálogo entretanto mude. Se houver conflitos, parar e apresentar os artigos afetados, sem alterar materiais existentes.
2. Importar os 256 artigos com a designação e unidade da folha, referências 1774 a 2029 e estado ativo. Associar a criação a um gerente existente e confirmado.
3. Manter intactos todos os materiais atuais. Não importar as folhas «A rever», «Já existem» ou «Fora», nem preços ou serviços.
4. Confirmar que foram acrescentados exatamente 256 materiais ativos, com referências únicas e nomes/unidades iguais aos da folha. Sem alterações concorrentes, o catálogo passa de 962 para 1218 materiais.
5. Verificar no Catálogo de Materiais e no seletor de uma OT que os novos materiais estão disponíveis, sem criar nem alterar uma OT real. Informar se a sessão disponível impedir esta verificação.

## Detalhes técnicos
- Destino: tabela existente `public.material_catalog` na Lovable Cloud; sem mudança à estrutura da aplicação.
- Validar os campos obrigatórios e as unidades antes de gravar.
- Fazer a importação em conjunto, evitando importações parciais, e verificar o resultado por consulta à Lovable Cloud.
