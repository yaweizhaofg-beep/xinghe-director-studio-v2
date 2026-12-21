"""Run with Blender --background --factory-startup --python-exit-code 1 --python tests/blender-freeform.py"""
import sys
import tempfile
from pathlib import Path
import bpy

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'blender'))
from xinghe_stage import process_job
from xinghe_stage.freeform import validate

kinds='box cylinder cone sphere wedge roof arch frame stairs column tree table chair sofa shelf lamp'.split()
parts=[[kind,kind,2*(i%4),2*(i//4),0,1,1,2,45] for i,kind in enumerate(kinds)]
parts.append(['chair','row',0,-2,0,.6,.6,1,0,5,1,0,0])
plan={'name':'几何测试','width':20,'depth':20,'parts':parts}
for bad in [[],[['other','unknown',0,0,0,1,1,1]],[['box','invalid',0,0,0,-1,1,1]], [parts[-1]]*70]:
    try:
        validate(dict(plan, parts=bad))
    except ValueError:
        continue
    raise AssertionError('invalid plan accepted')
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'build.glb'
    group=process_job(bpy.context,{'kind':'freeform','blueprint':plan},path)
    assert len(group.objects)==len(kinds)+6
    assert all(obj.type=='MESH' and len(obj.data.polygons)>0 for obj in group.objects)
    assert path.read_bytes()[:4]==b'glTF'
    assert 'Cube' not in group.objects
    print('Blender freeform PASS')
