"""Loopback-only web server for the director's public files."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import socket
import sys

import blender_link

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'blender'))
from bridge import Handler, ORIGINS


class StudioServer(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR can give two directors the same listening port.
    allow_reuse_address = sys.platform != 'win32'

    def server_bind(self):
        if sys.platform == 'win32':
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class Site(Handler, SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        SimpleHTTPRequestHandler.do_GET(self)

    def allowed(self):
        origin = self.headers.get('Origin')
        return origin in ORIGINS and origin == 'http://' + self.headers.get('Host', '')

    def do_POST(self):
        if not self.allowed():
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
        self.executable, _ = blender_link.discover()
        if not self.executable:
            return self.respond(503, '找不到可用的 Blender。请在 AI 对话中点「选择 Blender」。')
        super().do_POST()

    def send_head(self):
        if self.headers.get('Host') not in ('127.0.0.1:8764', 'localhost:8764'):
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
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    StudioServer(('127.0.0.1', 8764), Site).serve_forever()
