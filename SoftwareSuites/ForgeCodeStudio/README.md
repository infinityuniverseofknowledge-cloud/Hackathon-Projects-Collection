# Forge Code Studio

A small, original, single-file browser workspace for drafting code and working with an optional external language model. The application is `index.html`; it has no external libraries and its local editing tools work without a network connection. No model is included.

## Start

Open `index.html` in a browser. Create or edit files, use a template, and export the project as a Forge JSON file before closing the tab. Individual files can also be downloaded. Projects, checkpoints, and conversation are held in the current tab, not saved automatically. Import accepts this app's Forge JSON format, up to 5 MB.

## Agent

Configure an OpenAI-compatible chat completions HTTPS endpoint, model name, and API key. The prompt and key, and the active file if the checkbox is selected, are sent to that endpoint. API providers may charge fees and their privacy terms apply. The key is kept in page memory during the session; never use an untrusted page or share confidential code without authorization. Network access, provider compatibility and browser CORS permission are required. The agent offers text suggestions only; it does not apply changes, install code, access GitHub, or run commands.

## Preview and safety

Preview runs HTML/JavaScript only after explicit confirmation in a sandboxed iframe. A restrictive Content Security Policy blocks ordinary fetch/XHR, remote assets, forms and embedded frames, but script-driven navigation inside the frame may still contact a site. Only run code you trust; the preview is not a complete security boundary. Local files referenced by script tags are inlined for preview; other resources and full build systems are not supported. Local checks are simple heuristics, not a security audit or compiler.

## Validation

`test_browser.py` is an optional test script requiring Python Playwright and Chromium. It exercised editing, in-memory checkpoint restore, sandbox preview, a working local script, inventory/safety buttons, templates, JSON export/import and a mocked LLM response in Chromium at a 390px viewport. The JavaScript syntax was also checked with Node. This is not a test on an Android 9 device; no live LLM provider was tested. Provider availability, costs and CORS must be checked separately.
