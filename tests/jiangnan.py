"""Build the director example with Blender, test the arch and render a preview."""
from pathlib import Path
import sys, json, math
import bpy
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'blender'))
from xinghe_stage import process_job,register,unregister
from xinghe_stage.freeform import rebuild
out=Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(parents=True,exist_ok=True)
plan=json.loads((root/'director-studio/examples/jiangnan.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
register()
scene=bpy.context.scene
group=process_job(bpy.context,dict(kind='freeform',blueprint=plan),out/'江南石拱桥.glb')
bridge=group.objects['望月桥']
assert abs(bridge.dimensions.x-28)<.5
assert group.objects['地面'].location.z < -5
assert not bridge.ray_cast((0,-5,-3),(0,1,0))[0]
hit,pt,*_=bridge.ray_cast((0,0,3),(0,0,-1))
assert hit and abs(pt.z)<.001,pt
assert bridge.ray_cast((0,-5,-.4),(0,1,0))[0]
bridge['xh_width']=5.0
rebuild(bridge)
bpy.context.view_layer.update()
assert bridge.dimensions.y>5
bridge['xh_width']=4.0
rebuild(bridge)
bpy.context.view_layer.update()
print('ARCH TEST PASS',len(group.objects),'objects',sum(len(o.data.vertices) for o in group.objects),'vertices',flush=True)
def aim(obj,point):
    obj.rotation_euler=(Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()
def camera(name,position,point,lens):
    cam=bpy.data.objects.new(name,bpy.data.cameras.new(name))
    scene.collection.objects.link(cam)
    cam.location=position
    cam.data.lens=lens
    aim(cam,point)
    return cam
scene.camera=camera('桥侧全景',(3.15,-24.5,2.1),(0,0,.65),24)
camera('沿桥看水榭',(9.5,-1.3,.65),(-1,0,.45),31)
camera('低机位看拱券',(-2.6,-14,-4.1),(1.5,1,-1.9),23)
camera('俯瞰水乡',(19,-31,23),(0,0,-1),34)
sun=bpy.data.lights.new('日光','SUN')
sun.energy=3.25;sun.angle=.17
light=bpy.data.objects.new('日光',sun);scene.collection.objects.link(light)
light.location=(-12,-6,15);aim(light,(0,0,0))
water=group.objects['地面'].data.materials[0].copy()
water.name='白模 · 水面'
water.roughness=.21
group.objects['地面'].data.materials[0]=water
world=bpy.data.worlds.new('天光');scene.world=world
world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.75,.9,1)
world.node_tree.nodes['Background'].inputs[1].default_value=.63
scene.render.engine='CYCLES'
scene.cycles.samples=10
scene.cycles.use_denoising=True
scene.cycles.max_bounces=3
scene.render.resolution_x=1680;scene.render.resolution_y=945;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.filepath='//江南石拱桥.png'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.overlay.show_overlays=False
bridge.select_set(True);bpy.context.view_layer.objects.active=bridge
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'江南石拱桥.blend'),compress=True)
unregister()
if '--preview' in sys.argv:bpy.ops.render.render(write_still=True)
