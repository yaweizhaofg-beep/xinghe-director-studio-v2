"""Run the Windows demo and optional Blender bridge in one process."""
import os
import sys
import threading
import webbrowser
from pathlib import Path
from http.server import ThreadingHTTPServer

from local_site import Site, ROOT

URL = 'http://127.0.0.1:8764/'


def start_bridge(standalone=False):
    sys.path.insert(0, str(ROOT / 'blender'))
    config = ROOT / '.env.blender'
    if config.is_file():
        os.environ.setdefault('BLENDER_BIN', config.read_text(encoding='utf-8-sig').strip())
    import bridge
    if not os.environ.get('BLENDER_BIN') and not Path(bridge.BLENDER).is_file():
        folder = Path(os.environ['ProgramFiles']) / 'Blender Foundation'
        for exe in sorted(folder.glob('Blender */blender.exe'), reverse=True):
            bridge.BLENDER = str(exe)
            break
    if not Path(bridge.BLENDER).is_file():
        print('未找到 Blender，仅启动网页编辑器。')
        return
    try:
        service = ThreadingHTTPServer(('127.0.0.1', 8765), bridge.Handler)
    except OSError as error:
        print('无法启动 Blender 联动', error)
        return
    threading.Thread(target=service.serve_forever, daemon=not standalone).start()
    print('Blender 联动已启动', bridge.BLENDER)


if __name__ == '__main__':
    # pythonw has no console for HTTP request logging.
    if sys.stderr is None:
        sys.stderr = open(os.devnull, 'w')
    try:
        site = ThreadingHTTPServer(('127.0.0.1', 8764), Site)
    except OSError as error:
        from urllib.request import urlopen
        with urlopen(URL, timeout=2) as response:
            if b'director-studio/' not in response.read(512):
                raise error
        start_bridge(True)
        if '--no-browser' not in sys.argv:
            webbrowser.open(URL)
        sys.exit(0)
    with site:
        start_bridge()
        print('空间导演台', URL, '关闭窗口或按 Ctrl+C 停止服务。', flush=True)
        if '--no-browser' not in sys.argv:
            webbrowser.open(URL)
        try:
            site.serve_forever()
        except KeyboardInterrupt:
            pass
