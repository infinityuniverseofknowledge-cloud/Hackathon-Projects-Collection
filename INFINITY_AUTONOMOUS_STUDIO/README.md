# Infinity Autonomous Studio

Aplicativo estático local, independente e sem dependências externas para desenhar e executar fluxos determinísticos em um grafo acíclico. Interface em português; motor ES modules compatível com Node.js 20+ e navegadores modernos.

## Executar

- Abra `index.html` em navegador moderno. Se o navegador bloquear módulos em `file://`, inicie um servidor local dentro desta pasta, por exemplo `python3 -m http.server 8000`, e abra `http://localhost:8000`.
- Os testes do motor usam apenas recursos nativos do Node: `node --test tests/*.test.mjs` (ou `npm test`; não requer `npm install`).

## O que faz

- Editor visual responsivo: acrescentar, selecionar, mover, configurar e remover nós; criar/remover conexões com portas nomeadas.
- Validação de IDs e tipos, endpoints, portas de entrada exclusivas e ciclos. Execução em ordem topológica estável, respeitando a ordem do projeto nos empates.
- Tipos: `input`, `constant`, `add`, `multiply`, `concat`, `compare` (`eq`, `gt`, `gte`), `state.read`, `state.write` e `output`.
- Cenário manual em JSON para entradas e estado inicial; saída por nó, estado final e trilha de valores/estado após cada nó. Gravações de estado seguem a ordem topológica do grafo.
- Importar/exportar JSON versionado; validação antes de importar; salvamento local automático no `localStorage` do navegador. “Novo” substitui o projeto salvo localmente após confirmação.
- Limites explícitos do formato: 300 nós, 1.000 conexões e 1 MB por arquivo importado.

## Formato mínimo

```json
{
  "version": 1,
  "name": "Exemplo",
  "nodes": [
    {"id":"x","type":"constant","config":{"value":2}},
    {"id":"out","type":"output","config":{}}
  ],
  "edges": [{"from":"x","to":"out","toPort":"value"}]
}
```

Valores e configurações são dados JSON declarativos, não código. `input` lê `config.name` (ou o ID) do cenário e usa `config.default` como fallback. Nós aritméticos exigem números finitos; concatenação exige ambos os operandos; `output` precisa de conexão `value` ou `config.value`. `state.write` exige `config.key` e valor ligado à porta `value` (ou `config.value`); chaves perigosas de protótipo são recusadas. `state.read` consulta a chave configurada; conecte sua porta `trigger` a um nó anterior se precisar ordenar a leitura depois de uma gravação. O estado fornecido pelo cenário não é persistido.

## Segurança, privacidade e limites

- Não usa `eval`, `Function`, execução de scripts do projeto, rede, backend, conta ou telemetria. JSON importado é validado e executa somente os tipos de nó implementados aqui.
- O fluxo salvo fica no armazenamento local do navegador nesse perfil/origem. Exportar um arquivo é ação do usuário; apagar dados do navegador remove o salvamento.
- Não é um orquestrador de processos/serviços externos nem uma plataforma de execução de Python, SQL ou Rust. Sem tarefas assíncronas, integrações, autenticação, colaboração ou sincronização. `state.read`/`state.write` modelam apenas estado de cenário em memória.
- Trata-se de ferramenta experimental local; não reivindica certificação, isolamento de segurança de nível empresarial nem garantia de execução para dados arbitrários.

## Verificação

O relatório `TEST_REPORT.md` registra a execução dos testes automatizados. Licença de distribuição do código original pendente de decisão do titular.
