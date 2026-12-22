"""Local Blender discovery. HTTP callers can never supply an executable path."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import threading

ROOT = Path(__file__).resolve().parents[1]
HOME = Path.home()
if sys.platform == 'darwin':
    DATA = HOME / 'Library/Application Support'
else:
    DATA = Path(os.environ.get('LOCALAPPDATA', HOME / '.config'))
SAVED = DATA / 'XingheDirector' / 'blender-path.txt'
LOCK = threading.Lock()
PICKING = threading.Lock()
_cached = None
_selected = None


def read_path(file):
    try:
        return file.read_text(encoding='utf-8-sig').strip().strip('"')
    except (OSError, UnicodeError):
        return ''


def candidates():
    yield _selected
    yield read_path(SAVED)
    yield os.environ.get('BLENDER_BIN')
    yield read_path(ROOT / '.env.blender')
    yield shutil.which('blender')
    if sys.platform == 'win32':
        import winreg
        for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            try:
                yield winreg.QueryValue(hive, r'Software\Microsoft\Windows\CurrentVersion\App Paths\blender.exe')
            except OSError:
                pass
        for base in (os.environ.get('ProgramFiles'), DATA / 'Programs', os.environ.get('ProgramFiles(x86)')):
            if not base:
                continue
            folder = Path(base)
            yield from sorted(folder.glob('Blender Foundation/Blender */blender.exe'), reverse=True)
            yield folder / 'Steam/steamapps/common/Blender/blender.exe'
    elif sys.platform == 'darwin':
        for folder in (Path('/Applications'), HOME / 'Applications'):
            yield folder / 'Blender.app/Contents/MacOS/Blender'
            yield from sorted(folder.glob('Blender*.app/Contents/MacOS/Blender'), reverse=True)


def probe(path, refresh):
    global _cached
    stat = path.stat()
    signature = (path, stat.st_mtime_ns, stat.st_size)
    if not refresh and _cached and signature == _cached[0]:
        return _cached[1]
    result = subprocess.run([str(path), '--version'], cwd=str(path.parent), capture_output=True,
                            timeout=8, check=True, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    version = re.search(rb'^Blender (\d+\.\d+(?:\.\d+)?)', result.stdout, re.M)
    if not version:
        raise ValueError('Unexpected Blender version')
    _cached = signature, version[1].decode('ascii')
    return _cached[1]


def discover(refresh=False, choice=None):
    global _selected, _cached
    with LOCK:
        if refresh:
            _cached = None
        seen = set()
        problem = 'missing'
        if not refresh and not choice and _cached:
            path = _cached[0][0]
            try:
                return str(path), dict(state='ready', version=probe(path, False))
            except (OSError, ValueError, subprocess.SubprocessError):
                pass
        for entry in ([choice] if choice else candidates()):
            if not entry:
                continue
            try:
                path = Path(entry)
                if path.suffix.lower() == '.app':
                    path = path / 'Contents/MacOS/Blender'
                name = 'blender.exe' if sys.platform == 'win32' else 'blender'
                if not path.is_absolute() or path.name.lower() != name or path in seen or not path.is_file():
                    continue
                seen.add(path)
                version = probe(path, refresh or bool(choice))
            except (OSError, ValueError, subprocess.SubprocessError):
                problem = 'unusable'
                continue
            result = dict(state='ready', version=version)
            if choice:
                _selected = path
                try:
                    SAVED.parent.mkdir(parents=True, exist_ok=True)
                    SAVED.write_text(str(path), encoding='utf-8')
                except OSError:
                    result['temporary'] = True
            return str(path), result
        return None, dict(state='unusable' if choice else problem)


def choose():
    if not PICKING.acquire(False):
        return dict(state='picking')
    try:
        if sys.platform == 'win32':
            # Keep the dialog on the desktop even with pythonw or embedded Python.
            script = """
Add-Type -AssemblyName System.Windows.Forms
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$picker = New-Object System.Windows.Forms.OpenFileDialog
$picker.Title = '选择本机安装的 Blender 程序'
$picker.Filter = 'Blender|blender.exe'
if ($picker.ShowDialog() -eq 'OK') { [Console]::Write($picker.FileName) }
"""
            powershell = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
            command = [str(powershell), '-NoProfile', '-STA', '-Command', script]
        elif sys.platform == 'darwin':
            command = ['/usr/bin/osascript', '-e', 'try', '-e',
                       'POSIX path of (choose file of type {"com.apple.application-bundle"} with prompt "选择 Blender.app")',
                       '-e', 'end try']
        else:
            return dict(state='unsupported')
        result = subprocess.run(command, timeout=120, check=True, capture_output=True,
                                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        path = result.stdout.decode('utf-8-sig').strip()
        return discover(choice=path)[1] if path else dict(state='cancelled')
    except (OSError, ValueError, subprocess.SubprocessError):
        return dict(state='pickerError')
    finally:
        PICKING.release()
