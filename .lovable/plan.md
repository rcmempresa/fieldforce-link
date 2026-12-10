# Corrigir erro ao criar OTs

## O que já verifiquei
- A última OT criada com sucesso foi a WO-2026-0790 (ontem, 11:33). Os registos do servidor não mostram nenhum erro de criação recente.
- As regras da base de dados (tipos de serviço permitidos, referência automática, bloqueio de horas do cliente) estão corretas e não explicam o erro sozinhas.
- O ecrã mostra sempre «Erro ao criar ordem de trabalho» e esconde a razão verdadeira, por isso não consigo ver a causa daqui.

## Passos
1. Mostrar no aviso de erro a razão verdadeira (ex.: horas do cliente esgotadas, permissão, campo em falta), na janela de criação do gerente (e também na do cliente, por prevenção), e registá-la na consola.
2. Pedir para repetir a criação de uma OT e, com a mensagem real, corrigir a causa no mesmo passo.
3. Confirmar no ecrã que a OT é criada, com equipamentos e técnicos associados.

## Detalhes técnicos
- `CreateWorkOrderDialog.tsx` e `CreateClientWorkOrderDialog.tsx`: usar `workOrderError.message` no toast, traduzir `CLIENT_HOURS_EXHAUSTED`, e garantir `setLoading(false)` quando não há utilizador.
- Verificar também os erros de ligação de equipamentos/técnicos (hoje só vão para a consola).
