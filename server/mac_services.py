"""Manage the web and Blender services in the current macOS user's GUI domain."""
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = Path.home() / 'Library/Application Support/XingheDirector/runtime'
DOMAIN = 'gui/' + str(os.getuid())
URL = 'http://127.0.0.1:8764'
SERVICES = {'web': 'server/local_site.py', 'blender': 'blender/bridge.py'}
HTTP = build_opener(ProxyHandler({}))


def ready(name):
    url = URL + '/' if name == 'web' else 'http://127.0.0.1:8765/build'
    try:
        with HTTP.open(Request(url, headers={'Origin': URL}), timeout=1) as response:
            marker = '<title>空间导演台'.encode() if name == 'web' else b'xinghe-blender-1'
            return marker in response.read(2048)
    except OSError:
        return False


def launch(*args):
    return subprocess.run(['/bin/launchctl', *args], capture_output=True, text=True)


def manage(mode):
    if mode != 'stop':
        # launchd cannot rely on access to the user's Documents folder.
        (RUNTIME / 'server').mkdir(parents=True, exist_ok=True)
        for file in ['server/local_site.py', 'index.html']:
            shutil.copy2(ROOT / file, RUNTIME / file)
        for folder in ['blender', 'director-studio', 'vendor', 'guide']:
            shutil.copytree(ROOT / folder, RUNTIME / folder, dirs_exist_ok=True,
                            ignore=shutil.ignore_patterns('.*', '__pycache__'))
    with tempfile.TemporaryDirectory() as tmp:
        for name, script in SERVICES.items():
            label = 'local.xinghe.director.' + name
            target = DOMAIN + '/' + label
            login = Path.home() / 'Library/LaunchAgents' / (label + '.plist')
            loaded = launch('print', target).returncode == 0
            if mode == 'stop':
                if loaded:
                    result = launch('bootout', target)
                    if result.returncode:
                        raise SystemExit(result.stderr)
                login.unlink(missing_ok=True)
                continue
            config = dict(Label=label, ProgramArguments=['/usr/bin/python3', '-B', str(RUNTIME / script)],
                          StandardErrorPath=str(RUNTIME.parent / (name + '.log')),
                          RunAtLoad=True, KeepAlive=True, ThrottleInterval=3, ProcessType='Background')
            if name == 'blender' and os.environ.get('BLENDER_BIN'):
                config['EnvironmentVariables'] = {'BLENDER_BIN': os.environ['BLENDER_BIN']}
            if mode == 'login' or login.exists():
                login.parent.mkdir(parents=True, exist_ok=True)
                path = login
            else:
                path = Path(tmp) / login.name
            path.write_bytes(plistlib.dumps(config))
            if loaded and (mode == 'login' or not ready(name)):
                result = launch('bootout', target)
                if result.returncode:
                    raise SystemExit(result.stderr)
                loaded = False
                time.sleep(.4)
            if not loaded and not ready(name):
                result = launch('bootstrap', DOMAIN, str(path))
                if result.returncode:
                    raise SystemExit(result.stderr)

        if mode == 'stop':
            return
        for _ in range(35):
            if all(ready(name) for name in SERVICES):
                print('导演台和 Blender 已就绪。可以关闭此窗口。')
                return
            time.sleep(.3)
        raise SystemExit('启动失败，请检查 Blender 安装、文件访问权限或端口占用。')


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'start'
    if mode not in ('start', 'login', 'stop'):
        raise SystemExit('start | login | stop')
    manage(mode)
