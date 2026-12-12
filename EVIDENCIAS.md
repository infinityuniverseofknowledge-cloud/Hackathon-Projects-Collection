# Evidências reproduzíveis deste branch

Commit-base auditado: `8c00ca5d36a3ad334782fc35f4e08b0e071b46d5` (Node.js `v20.19.2`).

## Executado nesta cópia isolada

```sh
node --test INFINITY_AUTONOMOUS_STUDIO/tests/engine.test.mjs
node --check INFINITY_AUTONOMOUS_STUDIO/app.mjs
node --check INFINITY_AUTONOMOUS_STUDIO/engine.mjs
```

Resultado após a correção de `compare`: **8 testes, 8 aprovados, 0 falhas**; os dois comandos `node --check` também passaram. O teste novo confirma que operandos ausentes não são considerados iguais e que objetos JSON equivalentes não dependem da ordem das chaves.

## Alegações anteriores ainda não reproduzíveis

A contagem anterior de 30 testes e as verificações de runner/Chromium não podem ser reconciliadas com o conteúdo deste branch. Os diretórios e scripts de teste de Polyglot Lab, Quantum Science e Data Intelligence não estão presentes; o comando histórico de Autonomous Studio reproduz apenas a suíte acima. Não inferir que 30 testes foram reproduzidos por este snapshot.

O teste executado cobre o motor, não a UI em navegador, integração entre produtos, Polyglot, Quantum Science, Python/SQL/Rust, CI multiplataforma, ZIP, licenças comerciais ou publicação.
