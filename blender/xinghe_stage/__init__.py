bl_info = {
    "name": "星核耀火 · 空间导演台",
    "author": "星核耀火",
    "version": (1, 2, 2),
    "blender": (4, 5, 0),
    "location": "3D View > Sidebar > 导演台",
    "category": "3D View",
}

import json
import os
from pathlib import Path
import re
import uuid

import bpy
from .freeform import validate, build_freeform, rebuild
from bpy.props import StringProperty, EnumProperty, IntProperty
from bpy_extras.io_utils import ImportHelper, ExportHelper

TYPES = [('station', '车站大厅', ''), ('office', '办公室', ''), ('palace', '宫殿正厅', '')]
LABELS = {key: label for key, label, _ in TYPES}
watch = {}


def read_job(path):
    if path.stat().st_size > 32768:
        raise ValueError('搭建单过大')
    job = json.loads(path.read_text(encoding='utf8'))
    if not isinstance(job, dict) or job.get('format') != 'xinghe-stage-1':
        raise ValueError('请选择导演台下载的搭建单')
    if not re.fullmatch('[0-9a-f]{32}', str(job.get('id', ''))):
        raise ValueError('任务编号无效')
    if job.get('kind') == 'freeform':
        validate(job.get('blueprint'))
        return job
    if job.get('kind') not in LABELS:
        raise ValueError('未知场景')
    for key, low, high in [('width', 12, 60), ('depth', 14, 80), ('rows', 2, 10)]:
        if type(job.get(key)) is not int or not low <= job[key] <= high:
            raise ValueError('场景参数无效：' + key)
    return job


def build(context, kind, width, depth, rows):
    if context.mode != 'OBJECT':
        raise ValueError('请先切到物体模式')
    previous = [c for c in context.scene.collection.children if c.get('xinghe_stage')]
    collection = bpy.data.collections.new('导演台 · ' + LABELS[kind])
    collection['xinghe_stage'] = True
    context.scene.collection.children.link(collection)
    materials = {}

    def block(label, center, size, color):
        if color not in materials:
            material = bpy.data.materials.new('导演台 · ' + label)
            material.diffuse_color = (*color, 1)
            materials[color] = material
        mesh = bpy.data.meshes.new(label)
        x, y, z = (n / 2 for n in size)
        vertices = [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),
                    (-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
        mesh.from_pydata(vertices, [], [(3,2,1,0),(4,5,6,7),(0,1,5,4),
                                       (1,2,6,5),(2,3,7,6),(3,0,4,7)])
        mesh.materials.append(materials[color])
        mesh.update()
        obj = bpy.data.objects.new(label, mesh)
        collection.objects.link(obj)
        obj.location = center
        return obj

    wood = (.34, .14, .055)
    ink = (.045, .075, .105)
    glass = (.48, .68, .79)
    gold = (.83, .48, .13)
    red = (.46, .045, .028)
    stone = (.37, .39, .41)
    cream = (.85, .79, .67)
    half = width / 2
    back = depth / 2
    royal = kind == 'palace'
    office = kind == 'office'
    height = 4 if office else 7
    block('地面', (0,0,-.09), (width,depth,.16), stone)
    block('后墙', (0,back,height/2), (width,.16,height), wood if royal else glass)
    for i in range(13):
        block('窗框', ((i/12-.5)*width,back-.12,height/2), (.12,.12,height), gold if royal else ink)
    if royal:
        block('红毯', (0,0,0), (4,depth,.012), red)
        for i in range(3):
            block('台阶', (0,back-1.6,i*.17+.085), (5-i*.4,3-i*.5,.17), wood)
        block('御座', (0,back-1.4,.85), (1.7,1,.68), gold)
        block('靠背', (0,back-1,1.52), (1.7,.2,1.64), gold)
    for side in [-1, 1]:
        x = side * half * .65
        block('侧墙', (side*half,0,height/2), (.12,depth,height), cream if royal else glass)
        block('通道边线', (side*2.25,0,.003), (.05,depth,.01), gold)
        for i in range(rows):
            y = (i+.5)*depth/rows-back
            if office:
                block('桌面', (x,y,.75), (2,.85,.08), wood)
                for dx in [-.85,.85]:
                    block('桌腿', (x+dx,y,.35), (.09,.7,.7), ink)
                block('屏幕', (x,y+.2,1.12), (.85,.1,.66), ink)
                block('椅子', (x,y-.77,.24), (.5,.5,.48), ink)
                block('椅背', (x,y-1,.7), (.5,.08,.6), ink)
            else:
                block('立柱', (x,y,height/2), (.42,.42,height), red if royal else ink)
                block('柱基', (x,y,.29), (.75,.75,.58), stone)
                block('柱头', (x,y,height-.42), (.72,.72,.26), gold)
                if not royal:
                    block('长椅', (x,y-.55,.4), (2.5,.52,.16), wood)
                    block('靠背', (x,y-.32,.72), (2.5,.1,.56), wood)
                    for dx in [-1,1]:
                        block('椅脚', (x+dx,y-.55,.17), (.1,.4,.34), ink)
            block('顶梁', (x/2,y,height), (abs(x)+.35,.24,.22), wood if royal else ink)
    # Keep older editable versions in the outliner without stacking sets.
    for old in previous:
        old.hide_viewport = True
        old.hide_render = True
    context.view_layer.update()
    return collection


def export_glb(path, collection=None):
    options = {'export_format':'GLB', 'export_cameras':False, 'export_lights':False,
               'export_animations':False, 'check_existing':False}
    if collection:
        options['collection'] = collection.name
    else:
        options['use_selection'] = True
    temp = path.with_name('.stage-' + uuid.uuid4().hex + '.glb')
    try:
        result = bpy.ops.export_scene.gltf(filepath=str(temp), **options)
        if 'FINISHED' not in result:
            raise RuntimeError('GLB 导出失败')
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def process_job(context, job, output=None):
    if job['kind'] == 'freeform':
        group = build_freeform(context, job['blueprint'])
    else:
        group = build(context, job['kind'], job['width'], job['depth'], job['rows'])
    if output:
        export_glb(output, group)
    return group


def poll():
    if not watch:
        return None
    if bpy.context.mode != 'OBJECT' or bpy.context.scene != watch['scene']:
        return 1
    path = watch['folder'] / 'xinghe-request.json'
    try:
        if path.is_file():
            job = read_job(path)
            if job['id'] != watch['last']:
                watch['last'] = job['id']
                output = path.parent / ('xinghe-' + job['id'] + '.glb')
                if not output.exists():
                    group = process_job(bpy.context, job, output)
                    watch['status'] = '已回传 ' + group.name
    except Exception as error:
        watch['status'] = str(error)[:100]
    return 1


class XH_OT_watch(bpy.types.Operator):
    bl_idname = "xinghe.link"
    bl_label = "选择联动文件夹"
    directory: StringProperty(subtype='DIR_PATH')

    def invoke(self, context, event):
        if watch:
            stop()
            return {'FINISHED'}
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}

    def execute(self, context):
        folder = Path(bpy.path.abspath(self.directory))
        if not folder.is_dir():
            return {'CANCELLED'}
        stop()
        watch.update(folder=folder, scene=context.scene, last=None, status='等待网页发送')
        bpy.app.timers.register(poll, first_interval=1)
        return {'FINISHED'}


class XH_OT_build(bpy.types.Operator):
    bl_idname = "xinghe.build"
    bl_label = "搭建到新集合"
    bl_options = {'REGISTER','UNDO'}

    def execute(self, context):
        wm = context.window_manager
        group = build(context, wm.xh_kind, wm.xh_width, wm.xh_depth, wm.xh_rows)
        self.report({'INFO'}, '已创建 ' + group.name)
        return {'FINISHED'}


class XH_OT_read(bpy.types.Operator, ImportHelper):
    bl_idname = "xinghe.read"
    bl_label = "打开搭建单"
    bl_options = {'UNDO'}
    filename_ext = '.json'
    filter_glob: StringProperty(default='*.json', options={'HIDDEN'})

    def execute(self, context):
        try:
            process_job(context, read_job(Path(self.filepath)))
            return {'FINISHED'}
        except Exception as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}


class XH_OT_export(bpy.types.Operator, ExportHelper):
    bl_idname = "xinghe.send"
    bl_label = "导出所选布景"
    filename_ext = '.glb'

    def execute(self, context):
        if not any(o.type == 'MESH' for o in context.selected_objects):
            self.report({'ERROR'}, '请先选择需要导出的模型')
            return {'CANCELLED'}
        export_glb(Path(self.filepath))
        return {'FINISHED'}


class XH_OT_rebuild(bpy.types.Operator):
    bl_idname = 'xinghe.rebuild'
    bl_label = '重建选中构件'
    bl_options = {'REGISTER','UNDO'}

    def execute(self, context):
        try:
            rebuild(context.active_object)
            return {'FINISHED'}
        except Exception as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}


class XH_PT_panel(bpy.types.Panel):
    bl_label = '星核耀火 · 空间导演台'
    bl_idname = 'XH_PT_stage'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = '导演台'

    def draw(self, context):
        layout = self.layout
        layout.enabled = context.mode == 'OBJECT'
        obj=context.active_object
        if obj and obj.type=='MESH' and 'xh_definition' in obj:
            box=layout.box()
            box.label(text='参数建模 · '+obj.name)
            for key,label in [('length','长度'),('width','宽度'),('rise','高度'),('span','净跨'),('radius','半径'),('count','数量')]:
                if 'xh_'+key in obj:
                    box.prop(obj,'["xh_'+key+'"]',text=label)
            box.operator('xinghe.rebuild')
        layout.operator('xinghe.link', text='停止联动' if watch else '选择联动文件夹')
        if watch:
            layout.label(text=watch['folder'].name)
            layout.label(text=watch['status'])
        for name in ['kind','width','depth','rows']:
            layout.prop(context.window_manager, 'xh_'+name)
        layout.operator('xinghe.build')
        layout.operator('xinghe.read')
        layout.operator('xinghe.send')


classes = (XH_OT_watch, XH_OT_build, XH_OT_read, XH_OT_export, XH_OT_rebuild, XH_PT_panel)


def stop():
    if bpy.app.timers.is_registered(poll):
        bpy.app.timers.unregister(poll)
    watch.clear()


@bpy.app.handlers.persistent
def on_file_load(_):
    stop()


def register():
    bpy.app.handlers.load_pre.append(on_file_load)
    for cls in classes:
        bpy.utils.register_class(cls)
    wm = bpy.types.WindowManager
    wm.xh_kind = EnumProperty(name='场景', items=TYPES)
    wm.xh_width = IntProperty(name='宽度（米）', default=20, min=12, max=60)
    wm.xh_depth = IntProperty(name='进深（米）', default=24, min=14, max=80)
    wm.xh_rows = IntProperty(name='排数', default=4, min=2, max=10)


def unregister():
    stop()
    bpy.app.handlers.load_pre.remove(on_file_load)
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)
    for key in ('kind','width','depth','rows'):
        delattr(bpy.types.WindowManager, 'xh_'+key)
