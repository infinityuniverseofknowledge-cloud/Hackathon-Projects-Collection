# Forge Code Studio — Improved Copy

This folder contains a standalone HTML copy of Forge with additional safeguards for manually evaluated LLM requests. It keeps the existing local editor, project import/export, templates, checkpoints, sandbox preview, and local checks. It does not apply model suggestions to project files.

## LLM request flow

- The default model is `gpt-6-luna` and the default endpoint is OpenAI Chat Completions. `reasoning_effort` defaults to `none`; custom `temperature` is omitted.
- The active file is **not** included unless “Include active file” is checked. Before sending, Forge opens a confirmation showing the endpoint origin and path, that the API key will be sent from the browser in an Authorization header, whether query parameters exist (their values are hidden in the dialog but are still sent), model, active file name, whether its contents are included, output token limit, and an approximate reference cost.
- A prompt is limited to 24,000 characters. An included file over 24,000 characters is rejected rather than silently truncated. Nothing is sent until the user clicks **Confirm & send**.
- The API key is held in the page's memory and cleared after a request attempt or cancellation. The app does not save it to browser storage. The page still handles the secret and sends it directly to the configured endpoint. OpenAI says not to expose API keys in client-side code such as browsers/apps and recommends loading them on a server. Do not use a long-lived personal key here or load this page in a shared/public deployment; for production, put a server-side proxy between the app and provider. Use only an endpoint you trust.

## Limits and safety caveats

- The response is aborted after 45 seconds. A timeout does **not** prove the provider stopped processing or billing the request; check provider usage before retrying.
- The response reader checks `Content-Length` when available, then enforces a 128 KiB cumulative streamed-byte limit. `Content-Length` is advisory and may be unavailable or inaccurate. A browser can hand JavaScript one already-buffered stream chunk before the app checks its size, so this is not an OS-level memory-allocation guarantee. Assistant text also has a 65,536-character display limit. The app does not use unbounded `response.text()` as a legacy fallback: if `ReadableStream` or `TextDecoder` is unavailable, it rejects the response without reading it. This may affect older Android/Chrome builds.
- Output-token and per-call cost settings are client-side request/estimate controls only. They are **not** provider-enforced financial caps. Token counts are heuristic, not tokenizer output; actual usage, pricing, cache/processing mode, taxes, and endpoint behavior may differ.
- Cost figures are reference estimates for the official OpenAI API using `gpt-6-luna` standard uncached list rates only: $0.10 per million input and $0.50 per million output tokens through 272K input tokens; above that, $0.20/$0.75 per million. Other providers or models can charge more, so the displayed estimate may not describe their bill. See the [official GPT-6 Luna documentation](https://developers.openai.com/api/docs/models/gpt-6-luna).
- File contents, comments, and strings are treated as untrusted data in the agent instruction, but prompt-injection defenses are imperfect and cannot guarantee the model ignores embedded instructions. Treat agent output as untrusted; review it before use.
- A user-configured endpoint may include query parameters. Their values are hidden in the confirmation to avoid exposing secrets on screen, but the URL including those parameters is sent. Do not put secrets in the endpoint URL.
- No request to a real API, real key, or payment was used by the tests.

## Local mock tests

`test_forge.py` uses the existing Python Playwright package and system Chromium, plus an ephemeral local HTTP server. It does not install packages or contact a model provider. Run from this folder:

```sh
python test_forge.py
```

The test covers confirmation details and cancellation, default privacy behavior, request payload, prompt/file limits, estimated-cost blocking, oversized-response rejection (including a 200 KB mock), safe refusal when streaming decode support is absent, timeout handling, and regressions for the editor, local checks, checkpoints, preview, and templates.
