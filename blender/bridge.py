"""Run alongside the director at http://127.0.0.1:8764/ for local Blender builds."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import shutil
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parent
BLENDER = os.environ.get('BLENDER_BIN') or shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender'
ORIGINS = {'http://127.0.0.1:8764', 'http://localhost:8764'}
busy = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    executable = BLENDER
    def allowed(self):
        return (self.path in ('/build','/convert') and self.headers.get('Origin') in ORIGINS and
                self.headers.get('Host') == '127.0.0.1:8765')

    def respond(self, code, data=b'', mime='text/plain; charset=utf-8'):
        if isinstance(data, str):
            data=data.encode()
        self.send_response(code)
        if self.allowed():
            self.send_header('Access-Control-Allow-Origin', self.headers['Origin'])
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.respond(204 if self.allowed() else 403)

    def do_GET(self):
        self.respond(200,'xinghe-blender-1') if self.allowed() else self.respond(403)

    def convert(self, length):
        if not busy.acquire(False):
            return self.respond(409,'Blender 正在处理其他任务，请稍后重试。')
        try:
            with tempfile.TemporaryDirectory(prefix='xinghe-import-') as tmp:
                source,output=Path(tmp)/'source.blend',Path(tmp)/'model.glb'
                self.connection.settimeout(30)
                with source.open('wb') as stream:
                    while length:
                        chunk=self.rfile.read(min(length,1024*1024))
                        if not chunk:
                            return self.respond(400,'文件传输不完整')
                        stream.write(chunk)
                        length-=len(chunk)
                subprocess.run([self.executable,'--background','--factory-startup','--disable-autoexec',
                    '--python-exit-code','1','--python',str(ROOT/'convert.py'),'--',str(source),str(output)],
                    timeout=100,check=True,cwd=tmp,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
                if output.stat().st_size>128*1024*1024:
                    return self.respond(413,'转换后模型超过 128 MB，请精简网格或纹理。')
                self.respond(200,output.read_bytes(),'model/gltf-binary')
        except (subprocess.SubprocessError,OSError):
            self.respond(422,'Blender 无法转换，请检查版本和可见网格，或导出 GLB 再导入。')
        finally:
            busy.release()

    def do_POST(self):
        convert=self.path.endswith('/convert')
        mime='application/octet-stream' if convert else 'application/json'
        if not self.allowed() or self.headers.get_content_type()!=mime:
            return self.respond(403)
        try:
            length=int(self.headers.get('Content-Length',0))
            if convert:
                if not 0<length<=128*1024*1024:
                    return self.respond(413,'请选择不超过 128 MB 的 Blender 文件。')
                return self.convert(length)
            if not 0<length<=32768:
                return self.respond(413,'搭建单过大')
            body=self.rfile.read(length)
            job=json.loads(body)
            if not isinstance(job,dict) or job.get('kind')!='freeform' or job.get('format')!='xinghe-stage-1':
                raise ValueError()
        except (ValueError,RecursionError):
            return self.respond(400,'搭建单无效')
        if not busy.acquire(False):
            return self.respond(409,'Blender 正在建模，请稍后重试。')
        try:
            with tempfile.TemporaryDirectory(prefix='xinghe-set-') as tmp:
                request,output=Path(tmp)/'job.json',Path(tmp)/'scene.glb'
                request.write_bytes(body)
                subprocess.run([self.executable,'--background','--factory-startup','--disable-autoexec',
                    '--python-exit-code','1','--python',str(ROOT/'render_job.py'),'--',str(request),str(output)],
                    timeout=100,check=True,cwd=tmp,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
                self.respond(200,output.read_bytes(),'model/gltf-binary')
        except subprocess.TimeoutExpired:
            self.respond(504,'Blender 生成超时，请简化场景。')
        except (subprocess.CalledProcessError,OSError):
            self.respond(500,'Blender 未能导出场景，请检查本地联动服务。')
        finally:
            busy.release()


if __name__=='__main__':
    if not Path(BLENDER).is_file():
        raise SystemExit('请安装 Blender 或设置 BLENDER_BIN 指向 Blender 可执行文件。')
    print('Blender 联动已启动 · 127.0.0.1:8765',flush=True)
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
