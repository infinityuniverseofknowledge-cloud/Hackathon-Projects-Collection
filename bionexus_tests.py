from pathlib import Path
import re
import subprocess
import tempfile
import unittest

HTML = Path(__file__).with_name('BioNexus.html')


def function_source(source, name):
    match = re.search(r'^function ' + re.escape(name) + r'\([^)]*\)\s*\{.*?^\}', source, re.M | re.S)
    if not match:
        raise AssertionError(f'Function not found: {name}')
    return match.group(0)


class BioNexusSafetyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = HTML.read_text()

    def test_inline_javascript_parses(self):
        scripts = re.findall(r'<script\b[^>]*>(.*?)</script>', self.source, re.S | re.I)
        self.assertTrue(scripts)
        with tempfile.NamedTemporaryFile('w', suffix='.js', encoding='utf-8') as f:
            f.write('\n'.join(scripts))
            f.flush()
            result = subprocess.run(['node', '--check', f.name], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_console_no_longer_executes_arbitrary_javascript(self):
        self.assertNotRegex(self.source, r'\beval\s*\(')
        fn = function_source(self.source, 'execConsole')
        self.assertNotRegex(fn, r'\beval\s*\(')
        harness = '''\nvar APP={currentTab:'dashboard',stats:{startTime:42}};\nvar AA={A:{mw:1}}, CODONS={AUG:'M'};\nvar input={value:'globalThis.pwned=true'}; var logs=[];\nfunction $(id){return id==='console-input'?input:null;}\nfunction logTerm(id,msg,cls){logs.push(String(msg));}\n''' + fn + '''\nexecConsole();\nif(globalThis.pwned) throw new Error('arbitrary command executed');\nif(!logs.join(' ').includes('Arbitrary JavaScript is disabled')) throw new Error('rejection not logged');\ninput.value='aa'; execConsole();\nif(!logs.join(' ').includes('"mw":1')) throw new Error('read-only AA command unavailable');\n'''
        result = subprocess.run(['node', '-e', harness], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_sequence_validation_and_single_record_fasta(self):
        fn = function_source(self.source, 'parseNucleotideInput')
        harness = fn + '''\nfunction check(input, ok, expected){var r=parseNucleotideInput(input);if((!r.error)!==ok)throw new Error('unexpected result: '+JSON.stringify(r));if(expected!==undefined&&r.sequence!==expected)throw new Error('sequence mismatch');}\ncheck('>sample\\n acgt\\n AC ',true,'ACGTAC');\ncheck('ACGTU',false); check('ATGU',false); check('ACGN',false);\ncheck('>a\\nACGT\\n>b\\nTGCA',false); check('  ',false);\n'''
        result = subprocess.run(['node', '-e', harness], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('parseNucleotideInput($(', self.source)
        self.assertIn('var parsed = parseNucleotideInput(seqEl.value);', self.source)

    def test_clear_only_removes_bionexus_owned_keys(self):
        self.assertNotRegex(self.source, r'localStorage\.clear\s*\(')
        fn = function_source(self.source, 'clearAllData')
        harness = '''\nvar data={'bionexus-notebook':'a','bionexus-labnotes':'b','bionexus-inventory':'c','bionexus-waste':'d','bionexus-cal':'e','other-app':'keep'};\nvar localStorage={removeItem:function(k){delete data[k];}}; var reloaded=0;\nfunction confirm(){return true;} var location={reload:function(){reloaded++;}};\n''' + fn + '''\nclearAllData();\nif(Object.keys(data).length!==1||data['other-app']!=='keep'||reloaded!==1)throw new Error('storage scope failure');\n'''
        result = subprocess.run(['node', '-e', harness], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_nonclinical_disclosure_is_visible(self):
        self.assertIn('Educational/demo software only.', self.source)
        self.assertIn('Do not enter real patient data', self.source)
        self.assertIn('illustrative placeholders', self.source)
        self.assertIn('Do not enter identifiable, real, or sensitive health information.', self.source)
        self.assertIn('not independently validated research methods', self.source)
        self.assertNotIn('All data stays local', self.source)
        self.assertNotIn('No data leaves your device', self.source)
        self.assertNotIn('Complete biological research platform', self.source)


if __name__ == '__main__':
    unittest.main(verbosity=2)
