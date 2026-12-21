"""Trusted Blender background entry point. Only a validated JSON job is read."""
from pathlib import Path
import sys
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from xinghe_stage import process_job, read_job

request, output = map(Path, sys.argv[sys.argv.index('--')+1:])
job = read_job(request)
bpy.ops.wm.read_factory_settings(use_empty=True)
process_job(bpy.context, job, output)
