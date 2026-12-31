# OMEGA Native Neural — Aira-2 PT-BR integrado

**Preview de investigación.** Este archivo incorpora el modelo preentrenado Aira-2 Portuguese 124M, cuantizado Q4_K_M, y el runtime de inferencia local wllama 4.1.0 con WASM dentro de un único HTML. No llama a APIs ni carga archivos remotos al ejecutarse.

## Archivo

- `OMEGA_AIRA2_STANDALONE.html` — aproximadamente 164037257 bytes; contiene el modelo, el runtime JS y WASM.
- SHA-256: `3f1e4d83be439c4394376db266f60ccd8ac8ce205a19da0fe1a8ab5ca0b1dd9e`

## Estado y límites comprobables

- El artefacto anterior de 14.044 parámetros produjo salidas incoherentes. Este HTML contiene otra cosa: la conversión preentrenada/ajustada Aira-2 PT-BR de 124.441.344 parámetros.
- O repositório do conversor mostra um teste simples com uma pergunta, mas diz que isso não é uma avaliação. Não fiz benchmark próprio do modelo neste ambiente.
- **A inferência real não foi verificada em navegador** neste ambiente; validei a estrutura, os bytes embutidos, a procedência e a ausência de referências externas de execução.
- El modelo puede alucinar, repetir y responder con verbosidad; no uses sus respuestas como fuente de verdad.
- O download do arquivo (164 MB) e a carga inicial exigem memória significativa. Depois de baixar o HTML, a inferência pode funcionar sem conexão.
- El archivo se incluye como asset de una GitHub Release porque excede el límite de un blob Git normal. La rama principal no se modifica.

## Procedencia

- Modelo base y ajuste: [nicholasKluge/Aira-2-portuguese-124M](https://huggingface.co/nicholasKluge/Aira-2-portuguese-124M), Apache-2.0.
- Conversión GGUF Q4_K_M: [guicybercode/Aira-2-portuguese-124M-GGUF](https://huggingface.co/guicybercode/Aira-2-portuguese-124M-GGUF). SHA-256 del modelo descargado: `c4a6f6ce47eb53f09dfd9b43aedcb7256a1d09bd97e3453f1967abbf7b5fa746`.
- Runtime: wllama 4.1.0, MIT; WebAssembly de wllama/llama.cpp. Se incluyen avisos y licencias requeridos dentro del HTML.
- SHA-256 WASM principal original: `4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5`.

Branch de aislamiento: `omega/ptbr-neural-experimental`; commit base de esa rama: `04034754be4078aa5a32a66d19d03ebd9da57999`. No se ha hecho merge a `main`.
