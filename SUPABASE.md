# Supabase

## Configuração local

1. Crie um projeto no Supabase.
2. Copie `.env.example` para `.env.local`.
3. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os valores do projeto.
4. Execute as migrations `0001_mappa_initial.sql`, `0002_map_description.sql`, `0003_health_check.sql`, `0004_user_profiles.sql`, `0005_map_sharing.sql`, `0006_authenticated_grants.sql`, `0007_create_personal_workspace.sql`, `0008_app_logs.sql`, `0009_menu_node_kind.sql` e `0010_node_ownership.sql` no SQL Editor do Supabase.

A aplicação usa a chave pública `sb_publishable_...` no navegador. A proteção dos dados é feita pelas políticas de Row Level Security (RLS). Chaves `sb_secret_...` e `service_role` são privadas e não devem ser colocadas neste projeto Vite ou em qualquer variável `VITE_*`.

## Modelo de dados

- `workspaces`: organizações ou espaços de trabalho.
- `workspace_members`: usuários e papéis dentro de um workspace.
- `maps`: mapas de arquitetura pertencentes a um workspace.
- `map_nodes`: aplicações, funcionalidades, APIs e bancos de dados em estrutura hierárquica.
- `map_connections`: conexões independentes da hierarquia, como chamadas, dependências e leitura/escrita de dados.

## Integração no código

- `src/lib/supabase.ts` cria o cliente Supabase somente quando as variáveis estão configuradas.
- `src/lib/mappa-data.ts` concentra as operações de leitura e escrita do domínio.
- `supabase/migrations/0003_health_check.sql` cria a função pública usada pelo indicador de saúde da conexão.
- `supabase/migrations/0004_user_profiles.sql` cria os perfis e o cadastro automático após a criação de um usuário no Supabase Auth.

## Associação dos mapas ao usuário

Ao criar um mapa com uma sessão autenticada, o Mappa:

1. Localiza o espaço de trabalho do usuário.
2. Cria um espaço de trabalho pessoal se ele ainda não existir.
3. Registra o usuário como proprietário em `workspace_members`.
4. Salva o mapa em `maps` com `created_by` e `workspace_id`.
5. Carrega somente os mapas permitidos pelas políticas RLS do usuário.

Sem uma sessão autenticada, a aplicação solicita o login antes de persistir um mapa.

Os elementos são persistidos em `map_nodes` com `map_id` e `created_by`. A leitura, criação, alteração e exclusão exigem que o usuário autenticado seja membro do workspace associado ao mapa. Usuários fora do workspace não conseguem acessar o mapa pelo identificador ou pela API. O acesso sem login somente ocorre quando alguém possui explicitamente o `share_token` de um mapa compartilhado.

## Compartilhamento

Cada mapa recebe automaticamente um `share_token` aleatório e não previsível. O link usa esse token para identificar o mapa. A função `get_shared_map` retorna somente o mapa correspondente ao token, sem abrir uma política de leitura pública para todos os mapas.

## Usuários e senhas

O cadastro usa `supabase.auth.signUp()`. O e-mail e a senha são enviados diretamente ao Supabase Auth. A senha não é armazenada na tabela `public.profiles` nem em uma tabela criada pela aplicação. O Supabase mantém a senha protegida em `auth.users.encrypted_password`, usando o mecanismo de hash do serviço.

A tabela `public.profiles` armazena somente `first_name` e `last_name`. A migration cria um trigger que preenche esse perfil a partir dos metadados enviados no cadastro.

Sem as variáveis de ambiente, a aplicação continua compilando e pode manter o modo local atual. A autenticação Supabase deverá ser adicionada antes de liberar criação de workspaces e dados persistidos para usuários finais.

## Rastreabilidade técnica

A tabela `app_logs` registra eventos da aplicação com os seguintes dados:

- `screen`: tela em que o evento ocorreu;
- `button`: botão ou controle acionado;
- `action`: ação executada;
- `user_id`: usuário autenticado, quando houver;
- `occurred_at`: data e hora do evento;
- `technical_error`: erro técnico ocorrido;
- `bff_request`: chamada enviada ao BFF, em JSON sanitizado;
- `bff_action`: operação executada pelo BFF;
- `bff_response`: retorno do BFF, em JSON sanitizado;
- `bff_status`: código HTTP retornado pelo BFF;
- `success`: indicação de sucesso ou falha;
- `duration_ms`: duração da operação;
- `metadata`: informações adicionais do contexto.

O trigger `app_logs_limit_100` mantém somente os 100 registros mais recentes. O logger do frontend usa `record_app_log` e não interrompe a operação principal caso o registro de log falhe. Senhas, tokens e chaves privadas nunca devem ser armazenados nesses campos.

A regra obrigatória para novas telas e ações está documentada em `RASTREABILIDADE.md`: toda tela, botão, formulário, menu ou ação deve ser mapeado para o log desde a sua criação.
