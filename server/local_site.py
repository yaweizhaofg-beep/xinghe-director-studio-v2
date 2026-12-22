"""One loopback server for the director's public files and local Blender API."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import socket
import sys

import blender_jobs
import blender_link

ROOT = Path(__file__).resolve().parents[1]
ADDRESS = ('127.0.0.1', 8764)
HOSTS = {f'{host}:{ADDRESS[1]}' for host in (ADDRESS[0], 'localhost')}


class StudioServer(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR can give two directors the same listening port.
    allow_reuse_address = sys.platform != 'win32'

    def server_bind(self):
        if sys.platform == 'win32':
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class Site(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def respond(self, code, data=b'', mime='text/plain; charset=utf-8'):
        if isinstance(data, str):
            data = data.encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        host = self.headers.get('Host')
        if host not in HOSTS or self.headers.get('Origin') != 'http://' + host:
            return self.respond(403)
        if self.path in ('/api/blender/status', '/api/blender/reconnect', '/api/blender/choose'):
            if self.headers.get_content_type() != 'application/json' or self.headers.get('Content-Length', '0') != '0':
                return self.respond(400)
            if self.path.endswith('/choose'):
                result = blender_link.choose()
            else:
                _, result = blender_link.discover(refresh=self.path.endswith('/reconnect'))
            result['picker'] = sys.platform in ('win32', 'darwin')
            return self.respond(200, json.dumps(result), 'application/json')
        if self.path not in ('/api/blender/build', '/api/blender/convert'):
            return self.respond(404)
        convert = self.path.endswith('/convert')
        expected = 'application/octet-stream' if convert else 'application/json'
        if self.headers.get_content_type() != expected:
            return self.respond(403)
        executable, _ = blender_link.discover()
        if not executable:
            return self.respond(503, '找不到可用的 Blender。请在 AI 对话中点「选择 Blender」。')
        try:
            length = int(self.headers.get('Content-Length', 0))
        except ValueError:
            return self.respond(400, '请求长度无效')
        self.connection.settimeout(30)
        code, data = blender_jobs.process(executable, self.rfile, length, convert=convert)
        return self.respond(code, data, 'model/gltf-binary' if code == 200 else 'text/plain; charset=utf-8')

    def send_head(self):
        if self.headers.get('Host') not in HOSTS:
            return self.send_error(403)
        path = Path(self.translate_path(self.path)).resolve()
        try:
            rel = path.relative_to(ROOT)
        except ValueError:
            return self.send_error(403)
        if any(part.startswith('.') for part in rel.parts):
            return self.send_error(404)
        if rel.as_posix() not in ('.', 'index.html', 'blender/xinghe-stage.zip') and rel.parts[0] not in ('director-studio', 'guide', 'vendor'):
            return self.send_error(404)
        return super().send_head()

    def log_request(self, code, size=None):
        pass

    def list_directory(self, path):
        return self.send_error(404)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store' if self.command == 'POST' else 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    StudioServer(ADDRESS, Site).serve_forever()
