"""Run the director and its built-in Blender API on a single loopback port."""
import os
import sys
import webbrowser
from local_site import Site, StudioServer

URL = 'http://127.0.0.1:8764/'


if __name__ == '__main__':
    # pythonw has no console for HTTP request logging.
    if sys.stderr is None:
        sys.stderr = open(os.devnull, 'w')
    try:
        site = StudioServer(('127.0.0.1', 8764), Site)
    except OSError as error:
        from urllib.request import build_opener, ProxyHandler
        with build_opener(ProxyHandler({})).open(URL, timeout=2) as response:
            if b'director-studio/' not in response.read(512):
                raise error
        if '--no-browser' not in sys.argv:
            webbrowser.open(URL)
        sys.exit(0)
    with site:
        print('空间导演台', URL, '关闭窗口或按 Ctrl+C 停止服务。', flush=True)
        if '--no-browser' not in sys.argv:
            webbrowser.open(URL)
        try:
            site.serve_forever()
        except KeyboardInterrupt:
            pass
