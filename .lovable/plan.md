# Tabela de preços por tipo de serviço e categoria do técnico

## A ideia (como fica a funcionar)
O preço de uma hora depende de três coisas, tal como na tabela enviada:
1. **Tipo de serviço** da OT (ex.: Reparação de bomba calor AQS)
2. **Categoria do técnico** (Oficial ou Ajudante) — já atribuída pelo gerente em Funcionários
3. **Regime da sessão** (laboral ou pós-laboral) — já registado em cada sessão de horas

Em vez de pôr preços dentro das categorias ou dentro dos tipos de serviço, cria-se uma **Tabela de Preços** que cruza os dois: cada linha diz "este tipo de serviço + esta categoria = referência NR + preço/hora". Assim:
- As categorias dos funcionários continuam simples (Oficial, Ajudante).
- Cada tipo de serviço passa a mostrar as categorias que tem preço (ex.: Reparação de refrigeração → Oficial NR0760 35,50 € / Ajudante NR0896 28,95 €).
- As sessões pós-laborais usam as linhas "Prestação de serviços pós laboral" (Oficial NR0915 36,50 €, Ajudante NR0916 30,50 €), seja qual for o tipo de serviço.

```text
Sessão de horas do técnico
   ├─ técnico → categoria (Oficial/Ajudante)
   ├─ regime  → laboral / pós-laboral
   └─ OT      → tipo(s) de serviço
            ↓
   Tabela de Preços → referência NR + preço/h
            ↓
   Linha no relatório: NR0760 · 3h 30min × 35,50 € = 124,25 €
```

## O que o gerente vai ver
- **Funcionários → Categorias**: ficam "Oficial" e "Ajudante" (criadas automaticamente se não existirem).
- **Dentro de cada categoria** (ao editar): o gerente escolhe os tipos de serviço que essa categoria faz e, para cada um, indica referência NR e preço/h **laboral** e **pós-laboral**. Ex.: Oficial → Reparação de refrigeração: laboral NR0760 35,50 €, pós-laboral NR0915 36,50 €.
- Já vem preenchido com os valores do ficheiro enviado.
- Na OT, ao escolher tipo de serviço e técnico, a app vai buscar o preço à categoria do técnico conforme cada sessão seja laboral ou pós-laboral.
- **Folha de OT / resumo da OT (só gerente)**: quadro de valorização com horas por técnico, referência, preço/h, subtotal, IVA e total, mais deslocação.
- Técnicos e clientes não veem preços.

## Regras de cálculo
- Laboral: preço do par (tipo de serviço, categoria do técnico).
- Pós-laboral: preço "pós laboral" da categoria do técnico.
- OT com vários tipos de serviço: o gerente escolhe na OT qual o tipo usado para faturar (por defeito o primeiro).
- Técnico sem categoria ou combinação sem preço: aparece "Sem preço definido" em vez de valor, para o gerente corrigir.
- Deslocação (NR0763 laboral / NR0905 pós-laboral): uma por OT, conforme o regime da primeira sessão; gerente pode retirar.
- Garantia e Instalações sem preço na tabela: aparecem sem valor até o gerente definir.

## Linhas do ficheiro sem tipo de serviço correspondente
"Prestação de serviços mensal Lido Sol II", "CCTV & Alarmes" ficam na tabela mas só são usadas se forem criados esses tipos de serviço (podem ser adicionados depois).

## Detalhes técnicos
- Nova tabela `service_rates`: id, designation, reference, service_type (text, nullable = qualquer), category_id → employee_categories, regime (`labor`/`after`/null), unit (`hour`/`unit`), price_excl_vat numeric, vat_rate numeric default 23, active, timestamps. RLS: só gerente lê/escreve; GRANTs para authenticated/service_role.
- Nova coluna `work_orders.billing_service_type text null` (tipo usado para faturar).
- Seed: categorias Oficial/Ajudante e as 18 linhas do CSV.
- `src/lib/billing.ts`: função pura `computeBilling(entries, assignments, rates, serviceType)` + testes (casos: oficial laboral refrigeração 35,50; ajudante pós-laboral 30,50; sem categoria → sem preço).
- Quadro na página de detalhe da OT (gerente) e secção opcional na Folha de OT PDF (ASCII).
- `employee_categories.hourly_rate` deixa de ser usado (marcado deprecated).
