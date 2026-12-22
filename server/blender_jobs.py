"""Run one Blender build or file conversion for the local director."""
import json
from pathlib import Path
import subprocess
import tempfile
import threading

SCRIPTS = Path(__file__).resolve().parents[1] / 'blender'
MAX_MODEL = 128 * 1024 * 1024
MAX_JOB = 32768
BUSY = threading.Lock()


def run(executable, source, output, script):
    subprocess.run([
        executable, '--background', '--factory-startup', '--disable-autoexec',
        '--python-exit-code', '1', '--python', str(SCRIPTS / script),
        '--', str(source), str(output)
    ], timeout=100, check=True, cwd=source.parent,
        creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))


def process(executable, stream, length, *, convert):
    if convert:
        if not 0 < length <= MAX_MODEL:
            return 413, '请选择不超过 128 MB 的 Blender 文件。'
    else:
        if not 0 < length <= MAX_JOB:
            return 413, '搭建单过大'
        body = stream.read(length)
        try:
            job = json.loads(body)
        except (ValueError, RecursionError):
            return 400, '搭建单无效'
        if (len(body) != length or not isinstance(job, dict) or
                job.get('kind') != 'freeform' or job.get('format') != 'xinghe-stage-1'):
            return 400, '搭建单无效'

    if not BUSY.acquire(False):
        return 409, 'Blender 正在处理其他任务，请稍后重试。'
    try:
        with tempfile.TemporaryDirectory(prefix='xinghe-') as tmp:
            output = Path(tmp) / 'scene.glb'
            if convert:
                source = Path(tmp) / 'source.blend'
                with source.open('wb') as file:
                    while length:
                        chunk = stream.read(min(length, 1024 * 1024))
                        if not chunk:
                            return 400, '文件传输不完整'
                        file.write(chunk)
                        length -= len(chunk)
                run(executable, source, output, 'convert.py')
                if output.stat().st_size > MAX_MODEL:
                    return 413, '转换后模型超过 128 MB，请精简网格或纹理。'
            else:
                source = Path(tmp) / 'job.json'
                source.write_bytes(body)
                run(executable, source, output, 'render_job.py')
            return 200, output.read_bytes()
    except subprocess.TimeoutExpired:
        return 504, 'Blender 处理超时，请简化场景。'
    except (subprocess.SubprocessError, OSError):
        if convert:
            return 422, 'Blender 无法转换，请检查版本和可见网格，或导出 GLB 再导入。'
        return 500, 'Blender 未能导出场景，请检查本地联动服务。'
    finally:
        BUSY.release()
