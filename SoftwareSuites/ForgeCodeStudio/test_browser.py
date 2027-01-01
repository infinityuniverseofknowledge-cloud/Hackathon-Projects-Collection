from pathlib import Path
import json
from playwright.sync_api import sync_playwright

html = Path(__file__).with_name('index.html').resolve().as_uri()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
    errors=[]
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(html, wait_until='load')
    assert page.locator('#fileCount').inner_text() == '3 files'
    page.locator('#editor').fill('<html><head></head><body><h1 id="title">Browser check</h1></body></html>')
    page.locator('#checkpointBtn').click()
    page.locator('#editor').fill('<html><body>Changed</body></html>')
    page.get_by_role('button', name='Restore').click()
    page.locator('#modalConfirm').click()
    assert 'Browser check' in page.locator('#editor').input_value()
    page.locator('#runPreviewBtn').click()
    page.locator('#modalConfirm').click()
    page.frame_locator('#previewFrame').locator('#title').wait_for()
    assert page.frame_locator('#previewFrame').locator('#title').inner_text()=='Browser check'
    page.locator('#inventoryBtn').click()
    assert '3' in page.locator('#automationResult').inner_text()
    page.locator('#safetyBtn').click()
    assert page.locator('#automationResult').inner_text().strip()
    page.select_option('#templateSelect','utility')
    page.locator('#loadTemplateBtn').click(); page.locator('#modalConfirm').click()
    assert page.locator('#previewFrame').is_hidden()
    page.locator('#runPreviewBtn').click(); page.locator('#modalConfirm').click()
    frame=page.frame_locator('#previewFrame')
    page.locator('#previewFrame').scroll_into_view_if_needed()
    page.wait_for_timeout(500)
    frame.locator('#words').fill('abc')
    assert frame.locator('#count').inner_text()=='3'
    with page.expect_download() as info: page.locator('#exportBtn').click()
    download=info.value
    exported=json.loads(Path(download.path()).read_text())
    assert exported['format']=='ForgeProject' and 'counter.js' in exported['files']
    page.locator('#newProjectBtn').click(); page.locator('#modalConfirm').click()
    assert page.locator('#fileCount').inner_text()=='1 file'
    page.locator('#importInput').set_input_files({'name':'project.json','mimeType':'application/json','buffer':json.dumps(exported).encode()})
    page.locator('#modalConfirm').click()
    assert page.locator('#projectName').inner_text()=='Text Counter'
    page.locator('#endpoint').fill('https://example.test/v1/chat/completions')
    page.locator('#model').fill('test-model')
    page.locator('#apiKey').fill('test-key-not-real')
    page.locator('#chatPrompt').fill('Explain this')
    seen=[]
    def mock(route):
        seen.append(route.request.post_data_json)
        route.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin':'*'}, body=json.dumps({'choices':[{'message':{'content':'Suggestion: test result'}}]}))
    page.route('https://example.test/**',mock)
    page.locator('#sendChatBtn').click()
    page.wait_for_function("document.getElementById('chatLog').textContent.includes('Suggestion: test result')")
    assert seen and seen[0]['model']=='test-model'
    assert not errors, errors
    print('PASS mobile-width Chromium: editor/checkpoint restore, sandbox preview, inventory/safety tools, template, working local JS, export/import, and mocked LLM response; no page errors.')
    browser.close()
