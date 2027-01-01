from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading
import time
from playwright.sync_api import sync_playwright

HTML = Path(__file__).with_name('index.html').resolve()
MODE = {'value': 'normal'}
REQUESTS = []

class MockHandler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *_args):
        pass
    def _cors(self, expose_length=True):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'authorization,content-type')
        if expose_length:
            self.send_header('Access-Control-Expose-Headers', 'Content-Length')
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.send_header('Content-Length', '0'); self.end_headers()
    def do_POST(self):
        data = self.rfile.read(int(self.headers.get('Content-Length', '0')))
        REQUESTS.append({'path': self.path, 'headers': dict(self.headers), 'body': json.loads(data or b'{}')})
        mode = MODE['value']
        if mode == 'timeout':
            time.sleep(2.0)
        if mode in ('large', 'large-header'):
            payload = json.dumps({'choices': [{'message': {'role': 'assistant', 'content': 'Z' * 200_000}}]}).encode()
        elif mode == 'bad-json':
            payload = b'{ not JSON'
        else:
            payload = json.dumps({'choices': [{'message': {'role': 'assistant', 'content': 'Mock suggestion only.'}}],
                                  'usage': {'prompt_tokens': 120, 'completion_tokens': 24, 'total_tokens': 144}}).encode()
        try:
            self.send_response(200); self._cors(expose_length=(mode != 'large')); self.send_header('Content-Type', 'application/json')
            if mode == 'large':
                # Chunked response deliberately has no Content-Length, exercising the stream byte cap.
                self.send_header('Transfer-Encoding', 'chunked'); self.end_headers()
                for offset in range(0, len(payload), 8192):
                    chunk = payload[offset:offset + 8192]
                    self.wfile.write(('%X\r\n' % len(chunk)).encode() + chunk + b'\r\n'); self.wfile.flush()
                self.wfile.write(b'0\r\n\r\n'); self.wfile.flush()
            else:
                self.send_header('Content-Length', str(len(payload))); self.end_headers(); self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError):
            pass  # expected after browser aborts a timed-out request

server = ThreadingHTTPServer(('127.0.0.1', 0), MockHandler)
server.daemon_threads = True
threading.Thread(target=server.serve_forever, daemon=True).start()
TARGET = f'http://127.0.0.1:{server.server_port}/v1/chat/completions?token=mock-secret'


def main():
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
            page = browser.new_page()
            # Keep normal browser timing for every test. Enable the short timeout only in the dedicated timeout case.
            page.add_init_script("""(() => { window.__testOriginalTextDecoder = window.TextDecoder; const real = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...args) => real(fn, window.__forgeTestShortTimeout && ms === 45000 ? 80 : ms, ...args); })();""")
            page.goto(HTML.as_uri())
            assert page.locator('#model').input_value() == 'gpt-6-luna'
            assert not page.locator('#includeCode').is_checked()
            page.locator('#endpoint').fill(TARGET)
            page.locator('#apiKey').fill('mock-key-not-real')
            page.locator('#chatPrompt').fill('Explain this project briefly.')
            page.locator('#sendChatBtn').click()
            modal = page.locator('#modalText').inner_text()
            assert page.locator('#confirmOverlay').is_visible() and not REQUESTS
            assert f'127.0.0.1:{server.server_port}/v1/chat/completions' in modal
            assert 'Query parameters: present; values hidden' in modal and 'mock-secret' not in modal
            assert 'Active file: index.html' in modal and 'File contents included: NO' in modal
            assert 'Approx. reference cost' in modal and 'not a billing cap' in modal
            assert 'official OpenAI gpt-6-luna rates only' in modal
            page.locator('#modalCancel').click()
            assert not REQUESTS and page.locator('#apiKey').input_value() == ''

            # Explicit confirm sends one mocked completion request with expected parameters.
            page.locator('#apiKey').fill('mock-key-not-real')
            page.locator('#sendChatBtn').click(); page.locator('#modalConfirm').click()
            page.get_by_text('Mock suggestion only.', exact=False).wait_for(timeout=10000)
            assert len(REQUESTS) == 1
            sent = REQUESTS[-1]
            assert sent['path'].endswith('?token=mock-secret')  # query is sent, but its value was not revealed in confirmation
            assert sent['headers'].get('Authorization') == 'Bearer mock-key-not-real'
            body = sent['body']
            assert body['model'] == 'gpt-6-luna' and body['reasoning_effort'] == 'none'
            assert body['max_completion_tokens'] == 512 and 'temperature' not in body
            assert all('untrusted_file_data' not in m.get('content', '') for m in body['messages'])
            assert page.locator('#apiKey').input_value() == ''
            assert 'Mock suggestion only.' in page.locator('#chatLog').inner_text()

            # Above-estimate ceiling and overlong prompts are rejected before confirmation/network.
            page.locator('#chatPrompt').fill('This request should exceed the estimated cap.')
            page.locator('#maxOutputTokens').fill('128000')
            page.locator('#apiKey').fill('mock-key-not-real'); page.locator('#sendChatBtn').click()
            assert not page.locator('#confirmOverlay').is_visible() and len(REQUESTS) == 1
            assert 'exceeds your per-call ceiling' in page.locator('#toast').inner_text()
            page.locator('#maxOutputTokens').fill('128')
            page.locator('#chatPrompt').fill('x' * 24001)
            assert '24,001 / 24,000' in page.locator('#promptCount').inner_text()
            page.locator('#sendChatBtn').click()
            assert not page.locator('#confirmOverlay').is_visible() and len(REQUESTS) == 1
            assert '24,000-character limit' in page.locator('#costEstimate').inner_text()

            # Included file over limit refuses; content is never silently truncated or sent.
            page.locator('#chatPrompt').fill('Review file')
            page.locator('#editor').fill('x' * 24001)
            page.locator('#includeCode').check()
            page.locator('#apiKey').fill('mock-key-not-real'); page.locator('#sendChatBtn').click()
            assert not page.locator('#confirmOverlay').is_visible() and len(REQUESTS) == 1
            assert 'will not be truncated or sent' in page.locator('#costEstimate').inner_text()
            page.locator('#includeCode').uncheck()

            # Confirm that included code is clearly identified, explicitly untrusted, and sent only by consent.
            page.locator('#editor').fill('<p>local project</p>')
            page.locator('#includeCode').check()
            page.locator('#maxCallCost').fill('0.1')
            page.locator('#apiKey').fill('mock-key-not-real'); page.locator('#sendChatBtn').click()
            modal = page.locator('#modalText').inner_text()
            assert 'Active file: index.html' in modal and 'File contents included: YES' in modal
            page.locator('#modalConfirm').click(); page.get_by_text('Mock suggestion only.', exact=False).nth(1).wait_for(timeout=10000)
            assert len(REQUESTS) == 2
            body2 = REQUESTS[-1]['body']
            assert body2['max_completion_tokens'] == 128
            assert any('untrusted_file_data' in m.get('content', '') and '<p>local project</p>' in m.get('content', '') for m in body2['messages'])

            # A 200 KB response is bounded/rejected; never rendered as a huge agent bubble.
            MODE['value'] = 'large'
            page.locator('#chatPrompt').fill('Return a very long answer')
            page.locator('#apiKey').fill('mock-key-not-real'); page.locator('#sendChatBtn').click(); page.locator('#modalConfirm').click()
            page.get_by_text('streaming safety limit', exact=False).wait_for(timeout=5000)
            assert len(REQUESTS) == 3
            assert 'Z' * 1000 not in page.locator('#chatLog').inner_text()

            # An exposed Content-Length is only an early advisory check; it is not the byte limit itself.
            MODE['value'] = 'large-header'
            page.locator('#chatPrompt').fill('Test declared oversized response')
            page.locator('#apiKey').fill('mock-key-not-real'); page.locator('#sendChatBtn').click(); page.locator('#modalConfirm').click()
            page.get_by_text('Content-Length advisory', exact=False).wait_for(timeout=5000)
            assert len(REQUESTS) == 4

            # If stream decoding support is absent, fail closed instead of calling unbounded response.text().
            MODE['value'] = 'normal'
            page.evaluate("Object.defineProperty(window, 'TextDecoder', {value: undefined, configurable: true})")
            page.locator('#chatPrompt').fill('Test safe legacy fallback')
            page.locator('#apiKey').fill('mock-key-not-real'); page.locator('#sendChatBtn').click(); page.locator('#modalConfirm').click()
            page.get_by_text('Safe bounded response reading is unavailable', exact=False).wait_for(timeout=5000)
            assert len(REQUESTS) == 5
            assert 'Safe bounded response reading is unavailable' in page.locator('#chatLog').inner_text()

            # Timeout: abortable request is cut off in test time, with an explicit warning about possible billing.
            page.evaluate("Object.defineProperty(window, 'TextDecoder', {value: window.__testOriginalTextDecoder, configurable: true})")
            MODE['value'] = 'timeout'
            page.evaluate('window.__forgeTestShortTimeout = true')
            page.locator('#chatPrompt').fill('Test request timeout')
            page.locator('#apiKey').fill('mock-key-not-real'); page.locator('#sendChatBtn').click(); page.locator('#modalConfirm').click()
            page.get_by_text('Request timed out after 45 seconds', exact=False).wait_for(timeout=5000)
            page.evaluate('window.__forgeTestShortTimeout = false')
            assert len(REQUESTS) == 6
            assert 'Request timed out after 45 seconds' in page.locator('#chatLog').inner_text()
            assert 'may still have processed or billed' in page.locator('#chatLog').inner_text()

            # Existing local checks, checkpoints, preview sandbox and template replacement still work.
            MODE['value'] = 'normal'
            page.locator('#formatCheckBtn').click(); assert 'Format check:' in page.locator('#automationResult').inner_text()
            page.locator('#inventoryBtn').click(); assert 'Project inventory:' in page.locator('#automationResult').inner_text()
            page.locator('#safetyBtn').click(); assert 'HTML heuristic scan' in page.locator('#automationResult').inner_text()
            page.locator('#checkpointBtn').click(); assert 'Checkpoint 1' in page.locator('#historyList').inner_text()
            page.locator('#runPreviewBtn').click(); page.locator('#modalConfirm').click()
            assert page.locator('#previewFrame').is_visible()
            page.locator('#templateSelect').select_option('utility'); page.locator('#loadTemplateBtn').click(); page.locator('#modalConfirm').click()
            assert 'Text Counter' in page.locator('#projectName').inner_text() and page.locator('#fileCount').inner_text() == '3 files'

            # Real browser download + import round-trip, preserving project name and all three files.
            with page.expect_download() as download_info:
                page.locator('#exportBtn').click()
            exported = json.loads(Path(download_info.value.path()).read_text(encoding='utf-8'))
            assert exported['format'] == 'ForgeProject' and 'counter.js' in exported['files']
            assert exported['name'] == 'Text Counter' and len(exported['files']) == 3
            page.locator('#newProjectBtn').click(); page.locator('#modalConfirm').click()
            assert page.locator('#fileCount').inner_text() == '1 file'
            page.locator('#importInput').set_input_files({
                'name': 'roundtrip.forge.json', 'mimeType': 'application/json',
                'buffer': json.dumps(exported).encode('utf-8')
            })
            page.locator('#modalConfirm').click()
            assert page.locator('#projectName').inner_text() == 'Text Counter'
            assert page.locator('#fileCount').inner_text() == '3 files'
            assert page.locator('#editor').input_value() == exported['files']['index.html']
            assert len(REQUESTS) == 6, 'local editor/preview/export/import operations must not make external requests'
            browser.close()
        print('PASS: request destination/query privacy, explicit confirm, code opt-in and untrusted boundary, 24K prompt/file limits, estimate-only cost block, correct mock payload, 200KB response rejection, no unsafe text fallback, 45s abort timeout, and editor/automation/checkpoint/preview/template regressions.')
    finally:
        server.shutdown(); server.server_close()

if __name__ == '__main__':
    main()
