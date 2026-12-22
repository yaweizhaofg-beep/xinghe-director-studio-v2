"""Manage the director's local service in the current macOS user's GUI domain."""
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
# Retire the legacy separate job on upgrade; the web server now owns Blender.
SERVICES = {'blender': None, 'web': 'server/local_site.py'}
HTTP = build_opener(ProxyHandler({}))


def ready():
    try:
        with HTTP.open(Request(URL + '/'), timeout=1) as response:
            return '<title>空间导演台'.encode() in response.read(2048)
    except OSError:
        return False


def launch(*args):
    return subprocess.run(['/bin/launchctl', *args], capture_output=True, text=True)


def manage(mode):
    if mode != 'stop':
        # launchd cannot rely on access to the user's Documents folder.
        (RUNTIME / 'server').mkdir(parents=True, exist_ok=True)
        for file in ['server/local_site.py', 'server/blender_link.py', 'server/blender_jobs.py', 'index.html']:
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
            if mode == 'stop' or script is None:
                if loaded:
                    result = launch('bootout', target)
                    if result.returncode:
                        raise SystemExit(result.stderr)
                login.unlink(missing_ok=True)
                continue
            config = dict(Label=label, ProgramArguments=['/usr/bin/python3', '-B', str(RUNTIME / script)],
                          StandardErrorPath=str(RUNTIME.parent / (name + '.log')),
                          RunAtLoad=True, KeepAlive=True, ThrottleInterval=3, ProcessType='Background')
            if os.environ.get('BLENDER_BIN'):
                config['EnvironmentVariables'] = {'BLENDER_BIN': os.environ['BLENDER_BIN']}
            if mode == 'login' or login.exists():
                login.parent.mkdir(parents=True, exist_ok=True)
                path = login
            else:
                path = Path(tmp) / login.name
            path.write_bytes(plistlib.dumps(config))
            if loaded:
                result = launch('bootout', target)
                if result.returncode:
                    raise SystemExit(result.stderr)
                time.sleep(.4)
            if not ready():
                result = launch('bootstrap', DOMAIN, str(path))
                if result.returncode:
                    raise SystemExit(result.stderr)

        if mode == 'stop':
            return
        for _ in range(35):
            if ready():
                print('导演台已启动，打开页面后将自动检查 Blender。可以关闭此窗口。')
                return
            time.sleep(.3)
        raise SystemExit('启动失败，请检查文件访问权限或端口占用。')


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'start'
    if mode not in ('start', 'login', 'stop'):
        raise SystemExit('start | login | stop')
    manage(mode)
