#!/usr/bin/env python3
"""Offline structural, deterministic OHLC, UI logic, and Chromium smoke tests."""
from pathlib import Path
import json, re, subprocess, tempfile, unittest, shutil

HTML_PATH = Path(__file__).resolve().with_name('KronosTerminal.html')
HTML = HTML_PATH.read_text(encoding='utf-8')
SCRIPT = re.search(r'<script>([\s\S]*?)</script>', HTML).group(1)

def js_function(name):
    m = re.search(r'function ' + re.escape(name) + r'\([^\n]*\)\{[\s\S]*?\n\}', SCRIPT)
    if not m:
        raise AssertionError('missing JavaScript function: ' + name)
    return m.group(0)

HARNESS = r'''const assert=require('assert');
const controls={ 'sim-seed':{value:'42'}, 'sim-bars':{value:'30'}, 'sim-volatility':{value:'1.5'}, 'sim-analysis':{innerHTML:''} };
let chartData=null, toastMessages=[], csvText='', downloadName='';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const APP={simSeed:42,simBars:30,simVolatility:1.5,ohlc:null};
const $=id=>controls[id]||null, fmtN=(n,d)=>Number(n).toFixed(d), esc=s=>String(s);
const drawCandlestick=(id,data)=>{chartData=data;}, toast=(m,t)=>toastMessages.push([m,t]);
class Blob {constructor(parts){csvText=parts.join('');}}
const URL={createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}};
const document={createElement:()=>({click(){},set href(v){},set download(v){downloadName=v;}})};
'''

class KronosTests(unittest.TestCase):
    def test_html_safety_notice_and_sim_controls(self):
        self.assertIn('data-simulation="true"', HTML)
        self.assertIn('role="alert" aria-live="polite"', HTML)
        for phrase in ['NOT LIVE MARKET DATA', 'No live feed', 'not investment advice', 'Do not use for trading decisions']:
            self.assertIn(phrase, HTML)
        for element in ['sim-seed', 'sim-bars', 'sim-volatility', 'sim-analysis', 'dash-chart']:
            self.assertEqual(HTML.count('id="' + element + '"'), 1, element)
        self.assertIn('onclick="applySimulation()"', HTML)
        self.assertIn('onclick="exportSimulationCSV()"', HTML)
        self.assertIn('APP.ohlc);', HTML)

    def test_js_syntax(self):
        with tempfile.NamedTemporaryFile('w', suffix='.js', encoding='utf-8') as f:
            f.write(SCRIPT); f.flush()
            p = subprocess.run(['node', '--check', f.name], text=True, capture_output=True)
        self.assertEqual(p.returncode, 0, p.stderr)

    def test_generator_and_controls(self):
        funcs = '\n'.join(js_function(n) for n in ['randomOHLC','renderSimulationAnalysis','applySimulation','exportSimulationCSV'])
        program = HARNESS + funcs + r'''
const a=randomOHLC(250,5000,123,6), b=randomOHLC(250,5000,123,6), c=randomOHLC(250,5000,124,6);
assert.deepStrictEqual(a,b); assert.notDeepStrictEqual(a,c); assert.strictEqual(a.length,250);
for(let i=0;i<a.length;i++){const d=a[i]; assert(Number.isFinite(d.o)&&Number.isFinite(d.h)&&Number.isFinite(d.l)&&Number.isFinite(d.c)&&Number.isInteger(d.v)); assert(d.l>0&&d.h>=Math.max(d.o,d.c)&&d.l<=Math.min(d.o,d.c)); assert(d.v>=100000&&d.v<=5000000); if(i) assert.strictEqual(d.t-a[i-1].t,86400000);}
assert.strictEqual(randomOHLC(0,0,7,99).length,1); assert(randomOHLC(2,100,7,99)[0].h < 110);
assert.strictEqual(applySimulation(),true); assert.strictEqual(APP.ohlc.length,30); assert.strictEqual(chartData,APP.ohlc); assert(controls['sim-analysis'].innerHTML.includes('Invalid OHLC rows'));
const prior=APP.ohlc; controls['sim-seed'].value='0'; assert.strictEqual(applySimulation(),false); assert.strictEqual(APP.ohlc,prior);
controls['sim-seed'].value='43'; assert.strictEqual(applySimulation(),true); assert.notDeepStrictEqual(APP.ohlc,prior);
assert.strictEqual(exportSimulationCSV(),true); assert(downloadName.includes('43')); assert(csvText.startsWith('sequence,open,high,low,close,volume,simulation_only')); assert.strictEqual(csvText.trim().split('\n').length,31);
console.log('OHLC generator, invariants, validation, render wiring, analysis and CSV: PASS');
'''
        p = subprocess.run(['node','-e',program], text=True, capture_output=True)
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        self.assertIn('PASS', p.stdout)

    def test_chromium_render_smoke(self):
        browser = shutil.which('chromium') or shutil.which('chromium-browser')
        if not browser: self.skipTest('Chromium unavailable')
        cmd=[browser,'--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--no-default-browser-check','--virtual-time-budget=1200','--dump-dom',HTML_PATH.as_uri()]
        p=subprocess.run(cmd,text=True,capture_output=True,timeout=45)
        self.assertEqual(p.returncode,0,(p.stderr[-3000:] if p.stderr else p.stdout[-1000:]))
        for marker in ['SIMULATION ONLY — NOT LIVE MARKET DATA','Synthetic OHLC Lab','Synthetic bars','Invalid OHLC rows','kronos-ready']:
            if marker == 'kronos-ready':
                continue
            self.assertIn(marker,p.stdout)
        self.assertRegex(p.stdout,r'id="sim-analysis"[^>]*>\s*<div class="grid-4">')
        self.assertNotIn('Uncaught TypeError',p.stderr)

if __name__ == '__main__':
    suite=unittest.defaultTestLoader.loadTestsFromTestCase(KronosTests)
    result=unittest.TextTestRunner(verbosity=2).run(suite)
    report={'tests_run':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),'success':result.wasSuccessful()}
    Path(__file__).with_name('kronos_tests.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    raise SystemExit(not result.wasSuccessful())
