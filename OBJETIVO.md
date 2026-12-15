# Objetivo da Aplicação

## Mappa

O Mappa é uma aplicação para criar, organizar e visualizar a estrutura de sistemas e aplicações de uma organização.

Seu objetivo principal é transformar informações dispersas sobre produtos, funcionalidades, APIs e bancos de dados em um mapa visual, navegável e fácil de compreender.

## Problema que a aplicação resolve

Em organizações com várias aplicações, é comum ser difícil entender:

- Quais aplicações existem;
- Como os produtos estão organizados;
- Quais funcionalidades pertencem a cada aplicação;
- Quais APIs e fontes de dados estão envolvidas;
- Como os diferentes componentes se relacionam;
- Onde uma alteração pode gerar impacto.

O Mappa centraliza essas informações em uma visão estrutural única, reduzindo a dependência de documentos espalhados, diagramas desatualizados e conhecimento concentrado em poucas pessoas.

## Objetivo principal

Permitir que equipes criem um mapa vivo do seu ecossistema tecnológico, explorando a organização dos sistemas por diferentes níveis de detalhe.

O usuário pode começar por uma visão geral do portfólio e navegar progressivamente até aplicações, funcionalidades, APIs e bancos de dados relacionados.

## Modelo de organização

A aplicação utiliza uma estrutura hierárquica organizada por níveis:

1. **Aplicação**: produto ou sistema utilizado pela organização ou por seus clientes.
2. **Funcionalidade**: capacidade, módulo ou área funcional de uma aplicação.
3. **API**: serviço ou interface responsável pela comunicação entre sistemas.
4. **Banco de dados**: fonte de dados utilizada por uma aplicação ou serviço.

Cada item pode conter elementos relacionados abaixo dele, formando uma representação organizada da composição dos sistemas.

## Principais capacidades

- Criar diferentes mapas para representar contextos distintos;
- Adicionar novos itens à estrutura;
- Selecionar elementos e consultar seus detalhes;
- Navegar entre níveis de relacionamento;
- Visualizar a árvore estrutural do mapa;
- Registrar descrição, contexto e links das aplicações;
- Excluir elementos e seus itens dependentes;
- Importar mapas existentes em formato JSON;
- Exportar mapas para compartilhamento ou backup.

## Público-alvo

O Mappa é destinado principalmente a:

- Arquitetos de software;
- Times de engenharia e desenvolvimento;
- Product managers;
- Analistas de negócio;
- Times de infraestrutura e operações;
- Gestores responsáveis pelo portfólio de sistemas;
- Novos integrantes que precisam entender o ecossistema tecnológico.

## Benefícios esperados

Com o uso do Mappa, a organização pode:

- Melhorar a compreensão do portfólio de aplicações;
- Facilitar discussões de arquitetura e planejamento;
- Acelerar o onboarding de novos integrantes;
- Identificar dependências e possíveis impactos de mudanças;
- Manter uma referência visual da estrutura tecnológica;
- Apoiar decisões de evolução, modernização ou substituição de sistemas.

## Estado atual

Atualmente, o Mappa funciona como um protótipo de mapeamento visual com armazenamento em memória durante a sessão. Os mapas podem ser importados e exportados manualmente em JSON.

As próximas evoluções naturais incluem persistência de dados, colaboração entre usuários, controle de permissões, histórico de alterações, relacionamentos visuais entre elementos e monitoramento da saúde dos serviços.
