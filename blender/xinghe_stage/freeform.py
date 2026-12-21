"""Bounded scene description. All geometry is built by Blender, never by model code."""
from .parametric import check_ops, make
from math import cos, sin, pi, radians, isfinite


def validate(plan):
    def number(n, lo, hi):
        return type(n) in (int, float) and lo <= n <= hi and isfinite(n)

    def label(s):
        return isinstance(s, str) and s.strip() and len(s) <= 64 and all(ord(c) >= 32 for c in s)

    if not isinstance(plan, dict) or not label(plan.get('name')) or not all(
            number(plan.get(k), 2, 160) for k in ('width', 'depth')):
        raise ValueError('场景名称或尺寸无效')
    ops=check_ops(plan)
    parts = plan.get('parts',[])
    if not isinstance(parts, list) or len(parts)>100 or not (parts or ops):
        raise ValueError('场景部件数量无效')
    total = 0
    for i, row in enumerate(parts):
        if (not isinstance(row, list) or len(row) not in (8, 9, 13) or
                row[0] not in 'box cylinder cone sphere wedge roof arch frame stairs column tree table chair sofa shelf lamp'.split()
                or not label(row[1]) or not all(number(v, -200, 200) for v in row[2:5]+row[10:])
                or not all(number(v, .001, 200) for v in row[5:8])
                or (len(row) >= 9 and not number(row[8], -3600, 3600))):
            raise ValueError(f'部件 {i+1} 无效')
        n = row[9] if len(row) == 13 else 1
        if not number(n, 1, 32) or int(n) != n or any(
                abs(a + (n-1)*b) > 200 for a, b in zip(row[2:5], row[10:])):
            raise ValueError('阵列参数无效')
        total += n
        if total > 320:
            raise ValueError('场景超过 320 个物件')
    return plan


def geometry(kind, w, d, h):
    # One editable mesh per named component, origin at its bottom centre.
    verts, faces = [], []

    def solid(rings):
        base, size = len(verts), len(rings[0])
        for ring in rings:
            verts.extend(ring)
        faces.append(tuple(range(base+size-1, base-1, -1)))
        for j in range(len(rings)-1):
            for a in range(size):
                i, k = base+j*size+a, base+j*size+(a+1)%size
                faces.append((i, k, k+size, i+size))
        top = base+(len(rings)-1)*size
        faces.append(tuple(range(top, top+size)))

    def box(x, y, z, a, b, c):
        solid([[(x+i*a/2,y+j*b/2,t) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
               for t in (z,z+c)])

    def lathe(x,y,z,a,b,c,profile):
        solid([[(x+a*r*cos(i*pi/12)/2,y+b*r*sin(i*pi/12)/2,z+c*t)
                for i in range(24)] for t,r in profile])

    def prism(points):
        solid([[(x,y,z) for x,z in points] for y in (d/2,-d/2)])

    if kind == 'box':
        box(0,0,0,w,d,h)
    elif kind in ('sphere','cone','cylinder','column'):
        profiles = {'sphere': [((1-cos(j*pi/12))/2,max(.001,sin(j*pi/12))) for j in range(13)],
                    'cone': [(0,1),(1,.001)], 'cylinder': [(0,1),(1,1)],
                    'column': [(0,1),(.06,1),(.09,.7),(.89,.61),(.94,1),(1,1)]}
        lathe(0,0,0,w,d,h,profiles[kind])
    elif kind == 'roof':
        prism([(-w/2,0),(w/2,0),(0,h)])
    elif kind == 'wedge':
        solid([[(x,-d/2,0),(x,d/2,0),(x,d/2,h)] for x in (-w/2,w/2)])
    elif kind == 'arch':
        r=min(h*.55,w/2)
        for sign in (-1,1):
            box(sign*w*.45,0,0,w*.1,d,h-r)
        for i in range(16):
            a,b=i*pi/16,(i+1)*pi/16
            prism([(w*.5*f*cos(t),h-r+r*f*sin(t)) for f,t in ((.8,a),(1,a),(1,b),(.8,b))])
    elif kind == 'stairs':
        n=max(2,min(32,round(h/.17)))
        for j in range(n):
            box(0,d*((j+.5)/n-.5),0,w,d/n,h*(j+1)/n)
    elif kind in ('frame','shelf'):
        t=min(.08,w*.08,h*.08)
        for sign in (-1,1):
            box(sign*(w-t)/2,0,0,t,d,h)
        n=1 if kind=='frame' else min(10,max(2,round(h/.42)))
        for j in range(n+1):
            box(0,0,(h-t)*j/n,w-2*t,d,t)
    elif kind in ('table','chair','sofa'):
        level=h*(1 if kind=='table' else .5)
        thick=level*(.12 if kind=='table' else .27 if kind=='chair' else .75)
        box(0,0,level-thick,w,d,thick)
        leg=min(w,d)*.095
        for side in (-1,1):
            for end in (-1,1):
                box(side*w*.4,end*d*.4,0,leg,leg,level-thick)
            if kind=='sofa':
                box(side*w*.45,0,level,w*.1,d,h*.24)
        if kind!='table':
            box(0,d*.43,level,w,d*.14,h-level)
    elif kind in ('tree','lamp'):
        pole=.16 if kind=='tree' else .085
        lathe(0,0,0,w*pole,d*pole,h*.8,[(0,1),(.1,.85),(1,.55)])
        if kind=='tree':
            lathe(0,0,h*.27,w,d,h*.73,[(0,.28),(.21,.91),(.48,1),(.78,.7),(1,.09)])
        else:
            lathe(0,0,h*.78,w,d,h*.22,[(0,.4),(.12,.83),(.74,1),(.82,1),(1,.1)])
    return verts,faces


def build_freeform(context, plan):
    import bpy
    validate(plan)
    if context.mode != 'OBJECT':
        raise ValueError('请先切到物体模式')
    # Compute and bound all custom geometry before changing the active collection.
    models=[(op,make(op,geometry)) for op in plan.get('ops',[])]
    if sum(len(mesh[0]) for _,mesh in models)>650000:
        raise ValueError('几何体过于复杂，请拆分或减少重复数量')
    parent=context.scene.collection
    old=[c for c in parent.children if c.get('xinghe_stage')]
    collection=bpy.data.collections.new('导演台 · '+plan['name'])
    collection['xinghe_stage']=True
    parent.children.link(collection)
    material=bpy.data.materials.new('导演台 · 白模')
    material.diffuse_color=(.78,.8,.83,1)
    material.roughness=.9
    floor=['box','地面',0,0,plan.get('floorZ',0)-.1,plan['width'],plan['depth'],.1]
    for part in [floor]+plan.get('parts',[]):
        kind,name,x,y,z,w,d,h=part[:8]
        angle=part[8] if len(part)>=9 else 0
        n,dx,dy,dz=part[9:] if len(part)==13 else (1,0,0,0)
        vertices,faces=geometry(kind,w,d,h)
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(vertices,[],faces)
        mesh.materials.append(material)
        mesh.update()
        for j in range(int(n)):
            obj=bpy.data.objects.new(name,mesh)
            collection.objects.link(obj)
            obj.location=(x+j*dx,y+j*dy,z+j*dz)
            obj.rotation_euler.z=radians(angle)
    for op,geo in models:
        mesh=make_mesh(op['name'],geo,material)
        obj=bpy.data.objects.new(op['name'],mesh)
        collection.objects.link(obj)
        obj.location=op.get('at',(0,0,0))
        obj.rotation_euler.z=radians(op.get('yaw',0))
        obj['xh_op']=op['op']
        import json
        obj['xh_definition']=json.dumps(op,ensure_ascii=False)
        for key in ('length','width','rise','span','radius','count'):
            if key in op and type(op[key]) in (int,float):
                obj['xh_'+key]=int(op[key]) if key=='count' else float(op[key])
    for c in old:
        c.hide_viewport=c.hide_render=True
    context.view_layer.update()
    return collection


def make_mesh(name,geo,material):
    import bpy, bmesh
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(geo[0],[],geo[1])
    mesh.validate()
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    mesh.update()
    return mesh


def rebuild(obj):
    import bpy, json
    op=json.loads(obj['xh_definition'])
    for k in ('length','width','rise','span','radius','count'):
        if 'xh_'+k in obj:
            op[k]=obj['xh_'+k]
    check_ops({'ops':[op]})
    old=obj.data
    obj.data=make_mesh(obj.name,make(op,geometry),old.materials[0])
    obj['xh_definition']=json.dumps(op,ensure_ascii=False)
    if not old.users:
        bpy.data.meshes.remove(old)
