# Importação de sala 3D: falha de cleanup pós-commit (2026-12-26T2)

## Falha reproduzida
Em RoomStudio3D.html, applyRoomData() reconstruía a sala e então chamava clearRoomSilent() antes de atualizar APP.objects. Se a remoção ou o descarte de um objeto antigo lançasse exceção, a sala nova já estava instalada, mas a lista de objetos permanecia antiga e o chamador recebia erro. O controle negativo com o código de PR #12 (d7cbdc72767ed37f6f6c56193a3dd8ad3e4ff093) falha na asserção que exige que essa importação concluída não propague a falha de descarte.

## Correção
A branch evolution/room-import-cleanup-resilience-20261226t2, filha do head de PR #12, agora confirma a lista staged após rebuild bem-sucedido. Limpeza de objetos anteriores é best-effort; referências não resolvidas ficam em APP.pendingRoomImportCleanup, geram aviso e são retentadas na importação seguinte. Falhas anteriores ao commit continuam cobertas pelo rollback existente.

## Evidências
- Commit da suíte de regressão transacional 3D: 34af69ddb5105e7458ef7028688915ca5e33dc09.
- Node v20.19.2: node tools/test_room_import_transaction.js passou 9/9 grupos; inclui erros de remoção antes/depois de detach, erro de dispose e retry.
- node --check tools/test_room_import_transaction.js passou.
- FEN, sem mudança nesta branch: tools/test_fen_room_import.js no head da PR #16 75302ed84ff60eb66d4a0b0ce904e8d97babf095 passou 23 grupos offline.

## Limites
Não executei CI, browser do produto, FileReader real, runtime Three.js nem avaliação de acessibilidade. A suíte usa harness Node/VM; não certifica comportamento em todos os navegadores. Esta branch está empilhada sobre PR #12 e não deve ser integrada isoladamente em main antes da revisão/integração da base.

## Revalidação posterior (commit 4dd8443b8fb901486bd933fe18ca0849f6090306)
- Em Node v20.19.2, node tools/test_fen_room_import.js passou 26 grupos offline: 3 FEN parser, 10 importação JSON/arquivo, 4 handlers FEN e 9 transação 3D.
- node --check passou nos 5 scripts de teste.
- A suíte FEN separada no head da PR #16 (75302ed84ff60eb66d4a0b0ce904e8d97babf095) passou 23 grupos; nenhum arquivo de PR #16 foi alterado.
- tools/test_room_import.js foi ajustado para verificar descarte/estado efetivo, não a chamada interna clearRoomSilent.

## Controle negativo FEN
- No Node v20.19.2, test_fen_parser.js da PR #16 (75302ed84ff60eb66d4a0b0ce904e8d97babf095) com ChessStudio.html da PR #11 (3e7064bcd51590047f07b646825348d74b5699e5) saiu 1 como esperado: Missing expected exception para FEN sem rei. Isso confirma que o teste da PR #16 detecta a lacuna do parser anterior; nenhuma das duas branches foi alterada.
