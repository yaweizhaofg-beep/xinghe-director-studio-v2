"""Loopback-only web server for the director's public files."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class Site(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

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
    ThreadingHTTPServer(('127.0.0.1', 8764), Site).serve_forever()
