"""Convert a user-selected local Blender scene to static GLB."""
import sys
import bpy

source, output = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.open_mainfile(filepath=source, load_ui=False, use_scripts=False)
if any(lib.filepath for lib in bpy.data.libraries):
    raise ValueError('Pack linked objects before import')
result = bpy.ops.export_scene.gltf(
    filepath=output, export_format='GLB', use_visible=True, use_active_scene=True,
    export_cameras=False, export_lights=False, export_animations=False,
    export_apply=True, export_extras=False)
if 'FINISHED' not in result:
    raise RuntimeError('Export failed')
