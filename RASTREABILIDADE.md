# Regra de rastreabilidade

Toda tela, botão, formulário, menu ou ação criada no Mappa deve possuir um registro de rastreabilidade.

Essa regra é obrigatória para qualquer nova funcionalidade e deve ser aplicada junto com a implementação da interface, não posteriormente.

## Registro obrigatório

Cada ação deve informar:

- `screen`: tela ou contexto em que ocorreu;
- `button`: botão, menu ou controle acionado;
- `action`: ação realizada;
- `user_id`: preenchido automaticamente pelo Supabase quando houver sessão;
- `occurred_at`: preenchido automaticamente pelo banco;
- `success`: resultado da operação;
- `technical_error`: erro técnico, quando houver;
- `metadata`: identificadores e informações complementares sem dados sensíveis.

Quando a ação envolver o BFF, também deve registrar:

- `bff_request`: requisição sanitizada;
- `bff_action`: operação executada pelo BFF;
- `bff_response`: resposta sanitizada;
- `bff_status`: código HTTP;
- `duration_ms`: duração da chamada.

## Implementação

No frontend, use sempre `logAppEvent`:

```ts
logAppEvent({
  screen: 'Tela inicial',
  button: 'Criar mapa',
  action: 'Criar mapa',
  success: true,
  metadata: { mapId },
})
```

Operações com erro devem registrar o erro técnico e `success: false`. O registro de log não pode impedir a execução da ação principal.

## Checklist de revisão

- A nova tela tem um contexto identificável?
- Cada botão tem um nome de controle e uma ação registrada?
- Formulários registram sucesso e falha?
- Chamadas ao BFF registram requisição, operação e resposta sanitizadas?
- Identificadores sensíveis, senhas e tokens foram removidos dos metadados?
- A retenção de 100 registros continua preservada?
