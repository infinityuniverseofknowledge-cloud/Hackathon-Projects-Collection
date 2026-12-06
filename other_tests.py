from pathlib import Path
import re, subprocess, unittest

OUT = Path(__file__).resolve().parent

class AscensionTests(unittest.TestCase):
    def test_neuralab_activation_ids_are_per_layer_and_unique(self):
        html = (OUT/'NeuraLab.html').read_text()
        ids = re.findall(r'<select\s+id="(layer\d+-act)"', html)
        self.assertGreaterEqual(len(ids), 10)
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(set(ids), {f'layer{i}-act' for i in range(1, len(ids)+1)})
        for i in range(1, len(ids)+1):
            self.assertRegex(html, rf'<input\b[^>]*id="layer{i}-units"')

    def test_console_code_is_allowlisted_and_safe(self):
        html = (OUT/'OmniForge.html').read_text()
        a = html.index('function execSysConsole(){')
        b = html.index('function initSysConsole(){', a)
        fn = html[a:b]
        self.assertNotIn('eval(', fn)
        for command in ("normalized === 'help'", "normalized === 'app.stats.toollaunches'", "normalized === 'document.title'", 'Unsupported command'):
            self.assertIn(command, fn)
        js = "const assert=require('assert');\n" + "const input={value:''}, term={children:[],appendChild(x){this.children.push(x)},scrollHeight:1};\n" + "const document={title:'Test title',createElement(){return {textContent:'',className:''}}}; const APP={stats:{toolLaunches:9}};\n" + "function $(id){return id==='sys-console-input'?input:id==='sys-console-term'?term:null}\n" + fn + "\nfunction run(s){input.value=s;execSysConsole();return term.children[term.children.length-1].textContent}\n" + "assert(run('help').includes('Read-only')); assert.strictEqual(run('APP.stats.toolLaunches'),'9'); assert.strictEqual(run('document.title'),'Test title'); assert(run('window.alert(1)').startsWith('Unsupported command')); assert.strictEqual(input.value,'');\n"
        p = subprocess.run(['node','-e',js],capture_output=True,text=True)
        self.assertEqual(p.returncode,0,p.stderr)

    def test_inline_scripts_parse(self):
        for name in ('NeuraLab.html','OmniForge.html'):
            scripts = re.findall(r'<script\b[^>]*>(.*?)</script\s*>',(OUT/name).read_text(),re.S|re.I)
            self.assertTrue(scripts,name)
            for i,script in enumerate(scripts):
                p = subprocess.run(['node','--check','-'],input=script,text=True,capture_output=True)
                self.assertEqual(p.returncode,0,f'{name} script {i}: {p.stderr}')

if __name__ == '__main__':
    unittest.main(verbosity=2)
