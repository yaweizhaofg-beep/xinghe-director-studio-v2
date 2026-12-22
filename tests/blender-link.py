"""Run with python -B tests/blender-link.py [--real] from a local checkout."""
import http.client
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'server'))
from local_site import Site, StudioServer, blender_link as link

REAL = '--real' in sys.argv
if REAL:
    sys.argv.remove('--real')


class TestLink(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = StudioServer(('127.0.0.1', 0), Site)
        threading.Thread(target=cls.site.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.site.shutdown()
        cls.site.server_close()

    def post(self, route, body=b'', origin='http://127.0.0.1:8764', mime='application/json'):
        client = http.client.HTTPConnection(*self.site.server_address, timeout=115)
        try:
            client.request('POST', '/api/blender/'+route, body, {
                'Origin': origin, 'Host': '127.0.0.1:8764', 'Content-Type': mime})
            response = client.getresponse()
            return response.status, response.read()
        finally:
            client.close()

    def test_origin_and_no_browser_paths(self):
        with patch.object(link, 'choose') as choose:
            for origin in ('https://example.org', 'null', 'http://localhost:8764'):
                self.assertEqual(self.post('choose', origin=origin)[0], 403)
            self.assertEqual(self.post('choose', b'{"path":"blender.exe"}')[0], 400)
            choose.assert_not_called()

    def test_job_routing(self):
        with patch.object(link, 'discover', return_value=('blender', {})), \
                patch('blender_jobs.run') as run:
            self.assertEqual(self.post('unknown')[0], 404)
            self.assertEqual(self.post('convert', b'{}')[0], 403)
            self.assertEqual(self.post('convert', mime='application/octet-stream')[0], 413)
            self.assertEqual(self.post('build', b'{}')[0], 400)
            self.assertEqual(self.post('build', b'x' * 32769)[0], 413)
            run.assert_not_called()

    def test_single_listener(self):
        with self.assertRaises(OSError):
            with StudioServer(self.site.server_address, Site):
                self.fail('Duplicate server took the same port')

    def test_missing_and_reconnect(self):
        with patch.object(link, '_cached', None), patch.object(link, 'candidates', return_value=[]):
            self.assertEqual(json.loads(self.post('status')[1])['state'], 'missing')
            self.assertEqual(self.post('build')[0], 503)
            with patch.object(link, 'discover', return_value=('blender', dict(state='ready', version='5.3'))) as find:
                self.assertEqual(json.loads(self.post('reconnect')[1])['version'], '5.3')
                find.assert_called_once_with(refresh=True)

    def test_native_selection_and_stale_path(self):
        with tempfile.TemporaryDirectory() as base, patch.object(link, '_cached', None), \
                patch.object(link, '_selected', None), patch.object(link, 'SAVED', Path(base)/'saved'), \
                patch.object(link.subprocess, 'run') as run:
            exe = Path(base) / ('blender.exe' if sys.platform == 'win32' else 'blender')
            exe.touch()
            run.return_value.stdout = b'Blender 5.3.1\n'
            self.assertEqual(link.discover(choice=exe)[1]['version'], '5.3.1')
            self.assertEqual(link.read_path(link.SAVED), str(exe))
            self.assertEqual(link.discover()[0], str(exe))
            self.assertEqual(run.call_count, 1)
            run.side_effect = subprocess.CalledProcessError(1, 'blender')
            with patch.object(link, 'candidates', return_value=[exe]):
                self.assertEqual(link.discover(refresh=True)[1]['state'], 'unusable')
                exe.unlink()
                self.assertEqual(link.discover()[1]['state'], 'missing')

    @unittest.skipUnless(REAL, 'Pass --real to convert a local Blender file')
    def test_real_conversion(self):
        executable, state = link.discover()
        self.assertTrue(executable, state)
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'sample.blend'
            subprocess.run([executable, '--background', '--factory-startup', '--disable-autoexec',
                            '--python-exit-code', '1', '--python-expr',
                            "import bpy, sys; bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])",
                            '--', str(source)], check=True, cwd=tmp, timeout=60,
                           stdout=subprocess.DEVNULL, creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            code, data = self.post('convert', source.read_bytes(), mime='application/octet-stream')
        self.assertEqual(code, 200, data[:120])
        self.assertEqual(data[:4], b'glTF')
        self.assertEqual(int.from_bytes(data[8:12], 'little'), len(data))

    @unittest.skipUnless(REAL, 'Pass --real to run a local Blender build')
    def test_real_build(self):
        result = json.loads(self.post('reconnect')[1])
        self.assertEqual(result['state'], 'ready', result)
        job = dict(format='xinghe-stage-1', kind='freeform', id='a'*32,
                   blueprint=json.loads((ROOT/'director-studio/examples/jiangnan.json').read_text(encoding='utf-8')))
        code, data = self.post('build', json.dumps(job, ensure_ascii=False).encode())
        self.assertEqual(code, 200, data[:120])
        self.assertEqual(data[:4], b'glTF')
        self.assertEqual(int.from_bytes(data[8:12], 'little'), len(data))
        print('Blender', result['version'], 'GLB bytes', len(data))


if __name__ == '__main__':
    unittest.main()
