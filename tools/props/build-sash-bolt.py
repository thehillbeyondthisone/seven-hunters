"""Drawing-led AnyMachine construction study: Flannan lantern Sheet 4.

Run with Blender 5.2:
  blender -b --factory-startup --python-exit-code 1 --python tools/props/build-sash-bolt.py -- --size 2048 --spp 32 --review
Or exec this file through live Blender MCP; only a new isolated scene is used.

The sheet supports normalized outlines and visible construction. Its resized
fractional dimensions cannot establish a measured replica. Width, depth, alloy,
finish, glazing thickness and the 25 mm bolt demonstration remain estimates.
The parapet-door drift bolts are NOT sash locks. No optic is built here.
"""
import argparse
import array
import json
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from material_bake_pipeline import (prepare_bake_uvs, set_bake_target,
    make_pbr_atlas_material, export_baked_glb, review_mesh_part)

OUT = ROOT / 'public/asset-review/assets'
WORK = ROOT / 'artifacts/historical-review/sash-bolt'
KEY = 'sash-bolt'
PAIRS = []
GLASS = []
SCENE = None


def activate(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def mesh(name, vertices, faces, uvs=None, material=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    SCENE.collection.objects.link(obj)
    layer = data.uv_layers.new(name='SourceUV')
    for polygon in data.polygons:
        points = [Vector(vertices[data.loops[i].vertex_index]) for i in polygon.loop_indices]
        # Flat end faces use a physical planar projection. Swept side UVs below
        # use perimeter/arclength, avoiding a generic smart projection.
        normal = polygon.normal
        axes = sorted(range(3), key=lambda a: abs(normal[a]))[:2]
        values = uvs[polygon.index] if uvs else None
        for j, li in enumerate(polygon.loop_indices):
            layer.data[li].uv = values[j] if values else (points[j][axes[0]], points[j][axes[1]])
    if material:
        data.materials.append(material)
    return obj


def finish(obj, bevel=0, segments=1, smooth=False, max_edge=None):
    activate(obj)
    if bevel:
        mod = obj.modifiers.new('Physical edge radius', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bm = bmesh.new(); bm.from_mesh(obj.data)
    if max_edge:
        # Long, sub-millimetre bevel strips can produce zero Mikk tangents from
        # float corner-angle loss. Subdivide their real geometry/UVs before
        # triangulation; never substitute an invented tangent vector.
        for iteration in range(10):
            edges=[edge for edge in bm.edges if edge.calc_length()>max_edge]
            if not edges:break
            bmesh.ops.subdivide_edges(bm,edges=edges,cuts=1,use_grid_fill=True)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data); bm.free(); obj.data.update()
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def join(objects, name):
    objects = list(objects)
    if len(objects) == 1:
        objects[0].name = name
        return objects[0]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.object; obj.name = name
    return obj


def plate(name, points, depth, y=0, material=None):
    """Extrude an x/z outline; sides get perimeter/depth UV coordinates."""
    count = len(points)
    vertices = [(x, y+d, z) for d in (-depth/2, depth/2) for x, z in points]
    faces = [tuple(reversed(range(count))), tuple(range(count, count*2))]
    uv = [[(x,z) for x,z in reversed(points)], list(points)]
    length = 0
    for i in range(count):
        j = (i+1) % count
        span = math.dist(points[i], points[j])
        faces.append((i,j,j+count,i+count))
        uv.append([(length,0),(length+span,0),(length+span,depth),(length,depth)])
        length += span
    return mesh(name, vertices, faces, uv, material)


def sweep(name, path, profile, material=None, closed=False):
    """Mitered member: U is profile perimeter, V is path arclength, in m."""
    path = [Vector(p) for p in path]
    count, sides = len(path), len(profile)
    vertices, faces, uv = [], [], []
    lengths = [0]
    for a,b in zip(path,path[1:]): lengths.append(lengths[-1]+(b-a).length)
    p_lengths = [0]
    for a,b in zip(profile,profile[1:]): p_lengths.append(p_lengths[-1]+math.dist(a,b))
    perimeter = p_lengths[-1]+math.dist(profile[-1],profile[0])
    for i,p in enumerate(path):
        incoming = (p-path[(i-1)%count]).normalized() if i or closed else (path[1]-p).normalized()
        outgoing = (path[(i+1)%count]-p).normalized() if i<count-1 or closed else incoming
        a,b = Vector((-incoming.z,0,incoming.x)),Vector((-outgoing.z,0,outgoing.x))
        side = (a+b).normalized()
        factor = min(8,1/max(.125,side.dot(b)))
        for width,depth in profile:
            vertices.append(tuple(p+side*width*factor+Vector((0,depth,0))))
    for i in range(count if closed else count-1):
        j=(i+1)%count
        v0=lengths[i]; v1=lengths[j] if j else v0+(path[j]-path[i]).length
        for k in range(sides):
            n=(k+1)%sides; u0=p_lengths[k]; u1=p_lengths[n] if n else perimeter
            faces.append((i*sides+k,j*sides+k,j*sides+n,i*sides+n))
            uv.append([(u0,v0),(u0,v1),(u1,v1),(u1,v0)])
    if not closed:
        faces.extend([tuple(reversed(range(sides))),tuple((count-1)*sides+i for i in range(sides))])
        uv.extend([list(reversed(profile)),list(profile)])
    return mesh(name,vertices,faces,uv,material)


def inset_path(path, distance):
    """Offset a traced outer x/z contour inward, preserving mitered corners."""
    pts=[Vector(p) for p in path]
    area=sum(a.x*b.z-b.x*a.z for a,b in zip(pts,pts[1:]+pts[:1]))
    sign=1 if area<0 else -1
    result=[]
    for i,p in enumerate(pts):
        before=(p-pts[i-1]).normalized();after=(pts[(i+1)%len(pts)]-p).normalized()
        a=Vector((-before.z,0,before.x))*sign;b=Vector((-after.z,0,after.x))*sign
        normal=(a+b).normalized();factor=1/max(.125,normal.dot(b))
        result.append(tuple(p-normal*distance*factor))
    return result


def cylinder(name, a, b, radius, material, radial=24):
    a,b=Vector(a),Vector(b); axis=(b-a).normalized()
    ref=Vector((0,1,0)) if abs(axis.y)<.9 else Vector((1,0,0))
    u=axis.cross(ref).normalized();v=axis.cross(u).normalized()
    vertices=[]
    for point in (a,b):
        for i in range(radial):
            angle=2*math.pi*i/radial
            vertices.append(tuple(point+radius*(u*math.cos(angle)+v*math.sin(angle))))
    faces=[tuple(reversed(range(radial))),tuple(range(radial,radial*2))]
    uv=[]
    for end in range(2):
        indexes=range(radial-1,-1,-1) if end==0 else range(radial,radial*2)
        uv.append([((Vector(vertices[i])-a).dot(u),(Vector(vertices[i])-a).dot(v)) for i in indexes])
    for i in range(radial):
        j=(i+1)%radial; faces.append((i,j,j+radial,i+radial))
        uv.append([(i/radial*2*math.pi*radius,0),((i+1)/radial*2*math.pi*radius,0),((i+1)/radial*2*math.pi*radius,(b-a).length),(i/radial*2*math.pi*radius,(b-a).length)])
    obj=mesh(name,vertices,faces,uv,material)
    for polygon in obj.data.polygons:
        polygon.use_smooth=polygon.index>=2
    return obj


def torus(name, center, radius, wire, material, high=False):
    center=Vector(center); rings=72 if high else 40; sides=16 if high else 8
    vertices=[];faces=[];uv=[]
    for i in range(rings):
        theta=i/rings*2*math.pi; radial=Vector((math.cos(theta),0,math.sin(theta)))
        for j in range(sides):
            phi=j/sides*2*math.pi
            vertices.append(tuple(center+radial*(radius+wire*math.cos(phi))+Vector((0,wire*math.sin(phi),0))))
    for i in range(rings):
        for j in range(sides):
            faces.append((i*sides+j,((i+1)%rings)*sides+j,((i+1)%rings)*sides+(j+1)%sides,i*sides+(j+1)%sides))
            uv.append([(i/rings*2*math.pi*radius,j/sides*2*math.pi*wire),((i+1)/rings*2*math.pi*radius,j/sides*2*math.pi*wire),((i+1)/rings*2*math.pi*radius,(j+1)/sides*2*math.pi*wire),(i/rings*2*math.pi*radius,(j+1)/sides*2*math.pi*wire)])
    obj=mesh(name,vertices,faces,uv,material)
    for p in obj.data.polygons:p.use_smooth=True
    return obj


def difference(obj, cutter):
    activate(obj)
    mod=obj.modifiers.new('Source-visible aperture','BOOLEAN');mod.operation='DIFFERENCE';mod.object=cutter
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter,do_unlink=True)


def rectangular(name, center, size, material):
    x,y,z=center;w,d,h=size
    return plate(name,[(x-w/2,z-h/2),(x+w/2,z-h/2),(x+w/2,z+h/2),(x-w/2,z+h/2)],d,y,material)


def screw(name, x, z, material, high=False, y=-.012, radius=.005):
    obj=cylinder(name,(x,y+.001,z),(x,y-.003,z),radius,material,48 if high else 20)
    # The recessed drive slot exists on the high master; this local feature is
    # baked onto the runtime cap, while the cap silhouette remains geometry.
    if high:
        cut=rectangular('slot cutter',(x,y-.003,z),(radius*1.6,.0025,.00115),material)
        difference(obj,cut)
    return finish(obj,.00035,3 if high else 1)


def source_material(name, color, roughness, metallic=0):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Metallic'].default_value=metallic
    # Very low contrast reflection variation at a physical scale. There is no
    # noise/color connection and NO noise-to-normal or bump connection.
    uv=nodes.new('ShaderNodeUVMap');uv.uv_map='SourceUV'
    noise=nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=180
    noise.inputs['Detail'].default_value=2
    links.new(uv.outputs['UV'],noise.inputs['Vector'])
    remap=nodes.new('ShaderNodeMapRange')
    remap.inputs['To Min'].default_value=roughness-.018
    remap.inputs['To Max'].default_value=roughness+.018
    links.new(noise.outputs['Fac'],remap.inputs['Value']);links.new(remap.outputs['Result'],bs.inputs['Roughness'])
    return mat


def record(low,high,group,source,explode, motion=None):
    low.name=low.name.removeprefix('LOW / ')
    high.name='HIGH / '+low.name
    for obj in (low,high):
        obj['group']=group;obj['source']=source;obj['estimate']='Physical scale, hidden depth and finish are illustrative; see source register.'
    low['explode']=explode
    if motion:low['motion']=json.dumps(motion)
    PAIRS.append((low,high))


def build_geometry():
    paint=source_material('Inspection grey coating — colour not documented',(.19,.23,.225),.36,0)
    metal=source_material('Inspection clean metal — alloy not documented',(.44,.47,.46),.27,.92)
    # Section suggests a bulb/rebate with a narrow retaining stem. These depth
    # values are explicitly estimated rather than fabricated drawing dimensions.
    profile=[(w*(.0185/.014),d) for w,d in [(-.014,-.002),(-.012,-.009),(-.007,-.014),(0,-.016),(.007,-.014),(.012,-.009),(.014,-.002),(.012,.005),(.005,.008),(.004,.022),(-.004,.022),(-.005,.008),(-.012,.005)]]
    # Normalized trace landmarks: Sheet4 x519..761, y232..910. Width is set to
    # an illustrative 1m. The profile follows that ratio, not a guessed fraction.
    center_x=-.66; height=678/242
    upper=[(-.5,height),(.5,height),(.0455,351/242),(.0455,323/242),(.5,0),(-.5,0),(-.0455,323/242),(-.0455,351/242)]
    upper_outer=[(center_x+x,0,z+.08) for x,z in upper]
    upper_path=inset_path(upper_outer,.0185)
    lower_center=.64; lower_height=236/243
    lower_outer=[(lower_center-.5,0,.08),(lower_center+.5,0,.08),(lower_center,0,.08+lower_height)]
    lower_path=inset_path(lower_outer,.0185)
    for high in (False,True):
        tag='HIGH / ' if high else 'LOW / ';seg=4 if high else 1
        frame=finish(sweep(tag+'Upper hourglass / rebated perimeter',upper_path,profile,paint,True),.0006,seg)
        if high: upper_high=frame
        else: upper_low=frame
        frame=finish(sweep(tag+'Lower triangle / rebated perimeter',lower_path,profile,paint,True),.0006,seg)
        if high:lower_high=frame
        else:lower_low=frame
    record(upper_low,upper_high,'sash','upper-sash.png',[0,0,.08])
    record(lower_low,lower_high,'sash','lower-sash.png',[.13,0,.08])
    # Retaining fillets are real narrow members, visibly separate from the body.
    for label,path,source,ex in [('Upper sash / inset retaining fillets',upper_path,'upper-sash.png',[0,0,.15]),('Lower sash / inset retaining fillets',lower_path,'lower-sash.png',[.13,0,.15])]:
        copies=[]
        for high in (False,True):
            # The fillet follows the same trace; it remains visibly attached in
            # the assembled pose and separates along depth for review.
            small=[(-.003,-.019),(.003,-.019),(.003,-.016),(-.003,-.016)]
            copies.append(finish(sweep(('HIGH / ' if high else 'LOW / ')+label,path,small,paint,True),.00035,3 if high else 1,max_edge=.05))
        record(*copies,'sash',source,ex)
    # Raised ears are part of the flange outline, with drilled through holes.
    for label,xc,zbase,lugs,source,ex in [
        ('Upper head / two-ear fixing flange',center_x,height+.061,[-.43,.43],'upper-sash.png',[0,.13,-.05]),
        ('Lower foot / three-lug fixing strip',lower_center,.055,[-.43,0,.43],'lower-sash.png',[.13,-.10,-.05])]:
        copies=[]
        for high in (False,True):
            # Trace the upper boundary left-to-right with semicircular ears.
            top=[(-.5,.026)]
            for x in lugs:
                r=.022
                top.append((x-r,.026))
                for i in range(13):
                    angle=math.pi-i/12*math.pi
                    top.append((x+r*math.cos(angle),.026+r*math.sin(angle)))
            top.append((.5,.026))
            outline=[(-.5,-.008),(.5,-.008)]+list(reversed(top))
            obj=plate(label,[(xc+x,zbase+z) for x,z in outline],.005,.0245,paint)
            for x in lugs:
                hole=cylinder('fixing hole',(xc+x,-.02,zbase+.027),(xc+x,.06,zbase+.027),.006,paint,48 if high else 24)
                difference(obj,hole)
            copies.append(finish(obj,.0005,3 if high else 1))
        record(*copies,'sash',source,ex)
    # Sheet4 shows a middle horizontal astragal and central waist connection.
    waist_z=.08+height/2
    copies=[];caps=[]
    for high in (False,True):
        copies.append(finish(sweep('Middle astragal / profiled bar',[(center_x-.43,.003,waist_z),(center_x+.43,.003,waist_z)],profile,paint),.0006,3 if high else 1))
        components=[rectangular('Waist connection',(center_x,-.017,waist_z),(.055,.008,.064),paint)]
        caps.append(finish(join(components,'Middle astragal / waist connection'),.0003,3 if high else 1))
    record(*copies,'sash','astragal.png',[0,0,-.12])
    record(*caps,'sash','upper-sash.png',[0,0,.22])
    # Lower apex projection is visible; no invented pivot or hinge is added.
    copies=[]
    for high in (False,True):
        copies.append(finish(rectangular('Lower apex / projection',(lower_center,.006,.08+lower_height+.022),(.040,.029,.048),paint),.0007,3 if high else 1))
    record(*copies,'sash','lower-sash.png',[.13,.12,0])
    make_bolt('Horizontal parapet-door drift bolt',(.38,0,2.35),False,paint,metal)
    make_bolt('Vertical parapet-door drift bolt',(1.23,0,2.11),True,paint,metal)
    # Glazing volumes serve the inspection; exact thickness/retention unresolved.
    glass=bpy.data.materials.new('Inspection clear glazing — thickness estimated');glass.use_nodes=True
    bs=next(n for n in glass.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value=(.89,.96,.97,1)
    bs.inputs['Roughness'].default_value=.055;bs.inputs['Transmission Weight'].default_value=1
    bs.inputs['IOR'].default_value=1.52
    # Seat glass beneath the rebated rail, rather than tracing visible inset
    # lines as exposed/floating edges. The hidden 11mm overlap is estimated.
    pane_outlines=[('Upper inverted pane',[(center_x-.5,0,.08+height),(center_x+.5,0,.08+height),(center_x,0,.08+351/242)],'upper-sash.png'),
        ('Upper upright pane',[(center_x-.5,0,.08),(center_x+.5,0,.08),(center_x,0,.08+323/242)],'upper-sash.png'),
        ('Lower triangular pane',lower_outer,'lower-sash.png')]
    triangles=[(name,[(p[0],p[2]) for p in inset_path(outline,.026)],source) for name,outline,source in pane_outlines]
    for name,points,source in triangles:
        obj=finish(plate(name,points,.004,.004,glass),.0002,1,max_edge=.05)
        obj['group']='sash';obj['source']=source;obj['explode']=[0,0,.30]
        layout=obj.data.uv_layers.new(name='BakeUV',do_init=True)
        # All glass surfaces can share a constant swatch; normalize physical UVs.
        for value in layout.data:value.uv=(value.uv.x*.1+.3,value.uv.y*.1+.3)
        GLASS.append(obj)


def make_bolt(label,origin,vertical,paint,metal):
    group='vertical-bolt' if vertical else 'horizontal-bolt'
    # Assembly coordinates are local: +x is the shaft. The vertical variant is
    # rotated as a whole; ring and shaft slide together through fixed guides.
    length=.355 if vertical else .310
    transform=Matrix.Translation(Vector(origin)) @ Matrix.Rotation(math.pi/2 if vertical else 0,4,'Y')
    built=[]
    for high in (False,True):
        pieces={}; seg=4 if high else 1
        outline=[(-.014,-.025),(length-.025,-.025),(length-.025,.025),(-.014,.025),(-.025,.018),(-.029,0),(-.025,-.018)]
        pieces['shaped backing plate']=finish(plate(label+' / shaped backing plate',outline,.004,.010,paint),.0008,seg)
        shaft=[cylinder('Round shaft',(-.019,-.012,0),(length+.036,-.012,0),.0085,metal,64 if high else 24),
            cylinder('Shaft stop collar',(-.020,-.012,0),(-.011,-.012,0),.011,metal,64 if high else 24)]
        # The ring is near the upper part in the vertical detail, offset down in
        # front elevation for the horizontal one. It attaches to the slider.
        ring_x=-.029+.28*(length+.004) if vertical else .084
        shaft.append(cylinder('Ring attachment',(ring_x,-.012,-.002),(ring_x,-.012,-.024),.004,metal,32 if high else 12))
        shaft.append(torus('Operating ring',(ring_x,-.012,-.037),.018,.0035,metal,high))
        pieces['sliding shaft and operating ring']=finish(join(shaft,label+' / sliding shaft and operating ring'),.00035,seg)
        guides=[]
        guide_positions=[-.029+u*(length+.004) for u in ((.177,.578,.958) if vertical else (.245,.596,.94))]
        for i,x in enumerate(guide_positions):
            # U-shaped guide, with a genuine open bore. Section in y/z is swept
            # across x; feet touch the backing plate rather than floating.
            outer=[]
            for j in range(17 if high else 9):
                angle=math.pi-j/(16 if high else 8)*math.pi
                outer.append((-.012-.012*math.sin(angle),.012*math.cos(angle)))
            # Convert local y/z outline into a prism along shaft x.
            shape=[(.008,-.019),(.008,-.012)]+outer+[(.008,.012),(.008,.019),(-.0005,.019),(-.0005,.011)]
            for j in range(17 if high else 9):
                angle=j/(16 if high else 8)*math.pi
                shape.append((-.012-.0098*math.sin(angle),.0098*math.cos(angle)))
            shape.extend([(-.0005,-.011),(-.0005,-.019)])
            vertices=[(x+d,y,z) for d in (-.006,.006) for y,z in shape]
            n=len(shape);faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]
            for j in range(n):faces.append((j,(j+1)%n,(j+1)%n+n,j+n))
            guide=finish(mesh('Guide '+str(i+1),vertices,faces,material=paint),.0005,seg)
            guides.append(guide)
        pieces['three shaft guide straps']=join(guides,label+' / three shaft guide straps')
        # Source-pixel traces: four horizontal and FIVE vertical visible heads.
        # The vertical upper-left head is hidden by the ring, so it is omitted.
        fasteners=[]
        trace=[(.342,.0165),(.342,-.0175),(.846,.0165),(.846,-.0145)] if not vertical else [(.237,.016),(.634,.0155),(.634,-.0155),(.878,.0155),(.878,-.0155)]
        locations=[(-.029+u*(length+.004),z) for u,z in trace]
        for i,(x,z) in enumerate(locations):fasteners.append(screw('Visible mounting head '+str(i+1),x,z,metal,high,y=.007,radius=.0042))
        pieces['visible slotted mounting heads']=join(fasteners,label+' / visible slotted mounting heads')
        for kind,obj in pieces.items():
            obj.matrix_world=transform
        built.append(pieces)
    for kind,low in built[0].items():
        motion=None
        if kind=='sliding shaft and operating ring':
            motion={'axis':[0,-1,0] if vertical else [1,0,0],'distance':.025,'status':'Schematic 25 mm stroke; historical travel not measured'}
        ex=[.18,0,.10] if vertical else [.10,.14,.10]
        if 'guide' in kind:ex[2]=.18
        if 'shaft' in kind:ex[2]=.09
        if 'heads' in kind:ex[2]=.25
        if 'backing' in kind:ex[2]=-.10
        record(low,built[1][kind],group,'bolts.png',ex,motion)


def new_image(name,size,color,noncolor):
    image=bpy.data.images.new(name,width=size,height=size,alpha=False)
    image.generated_color=color
    image.colorspace_settings.name='Non-Color' if noncolor else 'sRGB'
    # Initialize explicitly: shared target bakes must not clear previous parts.
    pixels=array.array('f',color)*(size*size);image.pixels.foreach_set(pixels)
    return image


def pack_uvs(size):
    source={}
    for low,high in PAIRS:
        source[low.name]=[(v.uv.x,v.uv.y) for v in low.data.uv_layers['SourceUV'].data]
        prepare_bake_uvs(low,source='SourceUV')
    bpy.ops.object.select_all(action='DESELECT')
    for low,high in PAIRS:low.select_set(True)
    bpy.context.view_layer.objects.active=PAIRS[0][0]
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True,margin=8/size)
    bpy.ops.object.mode_set(mode='OBJECT')
    for low,high in PAIRS:
        assert source[low.name]==[(v.uv.x,v.uv.y) for v in low.data.uv_layers['SourceUV'].data],low.name+' source UV changed'
    triangles=0
    for obj in [p[0] for p in PAIRS]+GLASS:
        # The shared exporter verifies actual Mikk tangents. Check here too,
        # before an expensive bake, including the constant-glass UV destination.
        review_mesh_part(obj,'validation')
        for corner in obj.data.uv_layers['BakeUV'].data:
            assert all(-.000001<=value<=1.000001 for value in corner.uv),(obj.name,'UV outside atlas')
        triangles+=len(obj.data.loop_triangles)
    assert triangles<=30000,('Review triangle budget',triangles)
    print('PREBAKE VALIDATED',triangles,'triangles; finite unit tangents; source UV unchanged; destination in bounds',flush=True)
    return source


def bake(size,spp):
    SCENE.render.engine='CYCLES';SCENE.cycles.samples=spp
    SCENE.cycles.use_denoising=False
    SCENE.render.bake.use_clear=False;SCENE.render.bake.margin=8
    # Opt into an available compute device; CPU remains a supported fallback.
    try:
        preferences=bpy.context.preferences.addons['cycles'].preferences
        available={entry[0] for entry in preferences.get_device_types(bpy.context)}
        for candidate in ('OPTIX','CUDA','HIP','ONEAPI'):
            if candidate in available:
                preferences.compute_device_type=candidate
                preferences.get_devices()
                if any(d.type!='CPU' for d in preferences.devices):break
        preferences.get_devices()
        devices=[d for d in preferences.devices if d.type!='CPU']
        if devices:
            for device in preferences.devices:device.use=device in devices
            SCENE.cycles.device='GPU'
        print('BAKE DEVICE',SCENE.cycles.device,[(d.name,d.type,d.use) for d in preferences.devices],flush=True)
    except Exception:pass
    images={
        'basecolor':new_image('Sash base colour',size,(.12,.15,.15,1),False),
        'normal':new_image('Sash geometric normal',size,(.5,.5,1,1),True),
        'roughness':new_image('Sash roughness',size,(.36,.36,.36,1),True),
        'metallic':new_image('Sash metallic',size,(0,0,0,1),True),
        'ao':new_image('Sash assembled AO',size,(1,1,1,1),True)}
    for high in [p[1] for p in PAIRS]:high.hide_render=True
    for obj in GLASS:obj.hide_render=True
    for label,socket in [('basecolor','Base Color'),('roughness','Roughness'),('metallic','Metallic')]:
        for low,high in PAIRS:
            materials=list({s.material for s in low.material_slots})
            restore=[]
            for mat in materials:
                nodes,links=mat.node_tree.nodes,mat.node_tree.links
                bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED');out=next(n for n in nodes if n.type=='OUTPUT_MATERIAL')
                emission=nodes.new('ShaderNodeEmission')
                value=bs.inputs[socket]
                if value.is_linked:links.new(value.links[0].from_socket,emission.inputs['Color'])
                else:
                    v=value.default_value;emission.inputs['Color'].default_value=(v,v,v,1) if isinstance(v,(float,int)) else tuple(v)
                links.new(emission.outputs[0],out.inputs['Surface']);restore.append((mat,out,bs,emission))
            activate(low);set_bake_target(materials,images[label])
            SCENE.render.bake.use_selected_to_active=False
            bpy.ops.object.bake(type='EMIT')
            for mat,out,bs,emission in restore:
                mat.node_tree.links.new(bs.outputs[0],out.inputs['Surface']);mat.node_tree.nodes.remove(emission)
        print('BAKE CHANNEL',label,flush=True)
    for low,high in PAIRS:
        activate(low);high.select_set(True);high.hide_render=False
        set_bake_target([s.material for s in low.material_slots],images['normal'])
        SCENE.render.bake.use_selected_to_active=True
        SCENE.render.bake.cage_extrusion=.0025;SCENE.render.bake.max_ray_distance=.006
        bpy.ops.object.bake(type='NORMAL')
        high.hide_render=True
    print('BAKE CHANNEL normal — isolated high/low pairs',flush=True)
    SCENE.render.bake.use_selected_to_active=False
    for low,high in PAIRS:
        activate(low);set_bake_target([s.material for s in low.material_slots],images['ao'])
        bpy.ops.object.bake(type='AO')
    # AO belongs to its own channel, not the base colour or direct illumination.
    channels=[]
    for label in ('ao','roughness','metallic'):
        values=array.array('f',[0])*(size*size*4);images[label].pixels.foreach_get(values);channels.append(values)
    values=array.array('f',[0])*(size*size*4)
    for i in range(0,len(values),4):
        values[i],values[i+1],values[i+2],values[i+3]=channels[0][i],channels[1][i],channels[2][i],1
    images['orm']=new_image('Sash linear AO Roughness Metallic',size,(1,.36,0,1),True)
    images['orm'].pixels.foreach_set(values)
    for label,suffix in [('basecolor','basecolor'),('normal','normal'),('orm','metalrough')]:
        im=images[label];im.filepath_raw=str(OUT/('sash-atlas-'+suffix+'.png'));im.file_format='PNG';im.save()
    material=make_pbr_atlas_material('Sash / shared geometric bake',images)
    for low,high in PAIRS:
        low.data.materials.clear();low.data.materials.append(material)
        for p in low.data.polygons:p.material_index=0
    for obj in GLASS:obj.hide_render=False
    return images


def export_outputs(size,spp,source):
    objects=[p[0] for p in PAIRS]+GLASS
    # Portable flat glass swatches for the custom review; GLB uses actual
    # transmission/IOR material inputs, not those review alpha approximations.
    for suffix,color in [('basecolor',(.89,.96,.97,1)),('normal',(.5,.5,1,1)),('metalrough',(1,.055,0,1))]:
        im=new_image('Glass '+suffix,16,color,suffix!='basecolor')
        im.filepath_raw=str(OUT/('sash-glass-'+suffix+'.png'));im.file_format='PNG';im.save()
    SCENE.frame_start=1;SCENE.frame_end=96;SCENE.render.fps=24
    for obj in objects:
        if not obj.get('motion'):continue
        motion=json.loads(obj['motion']);axis=motion['axis']
        # Review coordinates are Y-up; Blender authoring coordinates are Z-up.
        direction=Vector((axis[0],-axis[2],axis[1]))*motion['distance']
        closed=obj.location.copy()
        for frame,offset in [(1,0),(48,1),(96,0)]:
            obj.location=closed+direction*offset;obj.keyframe_insert(data_path='location',frame=frame,group='Schematic drift bolt / unverified stroke')
        obj.location=closed
    SCENE.frame_set(1)
    gltf=export_baked_glb(objects,OUT/(KEY+'.glb'))
    opaque=[m for m in gltf['materials'] if m.get('normalTexture')]
    assert opaque and all(m.get('occlusionTexture') for m in opaque),'Missing glTF AO binding'
    assert all('TANGENT' in p['attributes'] for m in gltf['meshes'] for p in m['primitives']),'Missing tangent'
    parts=[]
    for obj in objects:
        is_glass=obj in GLASS
        part=review_mesh_part(obj,'sash-glass' if is_glass else 'sash-atlas')
        part.update(group=obj['group'],source=obj['source'],explode=list(obj['explode']))
        if obj.get('motion'):part['motion']=json.loads(obj['motion'])
        if is_glass:part.update(alpha=.16,transmission=1,ior=1.52)
        parts.append(part)
    bounds=[[],[],[]]
    for part in parts:
        for i,v in enumerate(part['p']):bounds[i%3].append(v)
    dimensions=[round(max(a)-min(a),6) for a in bounds]
    report={'id':KEY,'parts':len(parts),'triangles':sum(len(p['p'])//9 for p in parts),'sizeMetres':dimensions,
        'resolution':size,'invalidUVs':0,'uvPolicy':'Construction-aligned source UVs in metres; distinct globally packed BakeUV; shared consistent atlas density; source UV preservation asserted.',
        'normalPolicy':'MikkTSpace tangent normal from isolated high/low pairs, 2.5mm cage, 6mm max ray. Fine recessed screw slots and edge rounding; no noise bump.',
        'physicalScale':'Illustrative 1 m upper-frame width. Fractional dimensions cannot be read securely; not a measured replica.',
        'finish':'Neutral coating and clean metal inspection proposal; alloy and paint are not documented.',
        'glbBytes':(OUT/(KEY+'.glb')).stat().st_size,'cyclesSamples':spp}
    payload={'units':'metres','parts':parts,'size':dimensions,'provenance':'Normalized visible outlines traced from Flannan lantern Sheet4, archive identity pending.',
        'unknowns':['Exact physical dimensions and profile depth','Metal alloy and paint colour','Hidden fasteners and glazing retention','Installed/as-built revision and bolt stroke'],
        'references':[{'label':'Sheet 4 — original details','path':'references/sash-bolt-sheet-04.jpg','detail':'Original scan; no generated reference views.'},
            {'label':'Upper sash','path':'references/upper-sash.png','detail':'Two opposed triangular openings and central waist.'},
            {'label':'Door drift bolts','path':'references/bolts.png','detail':'Separate parapet-door hardware, not sash locks.'}],
        'quality':report}
    (OUT/(KEY+'.json')).write_text(json.dumps(payload,separators=(',',':')),encoding='utf-8')
    quality_path=OUT/'quality.json';quality=json.loads(quality_path.read_text(encoding='utf-8'))
    quality['assets']=[a for a in quality['assets'] if a['id']!=KEY]+[report]
    quality['materials']=[m for m in quality['materials'] if m['id'] not in ('sash-atlas','sash-glass')]
    quality['materials'] += [{'id':'sash-atlas','label':'Sash and drift bolts / shared geometry bake','resolution':size,'maps':['basecolor','normal','metalrough'],'normalConvention':'MikkTSpace OpenGL +Y; exported tangent xyzw','metalRoughChannels':'R=AO, G=roughness, B=metallic','seamless':False},
        {'id':'sash-glass','label':'Clear glazing inspection swatch','resolution':16,'maps':['basecolor','normal','metalrough'],'normalConvention':'Flat +Y','metalRoughChannels':'R=1, G=roughness, B=metallic','seamless':True}]
    quality_path.write_text(json.dumps(quality,indent=2),encoding='utf-8')
    (WORK/'build-report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    return report


def review_export(report):
    """Re-import the delivered GLB, validate it and render the exported material."""
    scene=bpy.data.scenes.new('Sash bolt / delivered GLB verification');bpy.context.window.scene=scene
    bpy.ops.import_scene.gltf(filepath=str(OUT/(KEY+'.glb')))
    bpy.context.view_layer.update()
    objects=[o for o in scene.objects if o.type=='MESH']
    count=0;points=[]
    for obj in objects:
        obj.data.calc_loop_triangles();count+=len(obj.data.loop_triangles)
        assert obj.data.uv_layers,obj.name+' missing delivered UV'
        points.extend(obj.matrix_world@v.co for v in obj.data.vertices)
    assert count==report['triangles'],(count,report['triangles'])
    assert len(objects)==report['parts']
    lo=Vector([min(p[i] for p in points) for i in range(3)]);hi=Vector([max(p[i] for p in points) for i in range(3)])
    size=hi-lo
    assert all(abs(a-b)<.0001 for a,b in zip((size.x,size.z,size.y),report['sizeMetres']))
    scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=600;scene.render.resolution_y=680;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='AgX'
    world=bpy.data.worlds.new('Neutral inspection studio');world.use_nodes=True;scene.world=world
    bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND');bg.inputs['Color'].default_value=(.18,.23,.24,1);bg.inputs['Strength'].default_value=.7
    target=(lo+hi)*.5;span=max(size)
    for name,pos,power,light_size in [('Large soft key',(-2,-3,4),500,3),('Side reflection',(3,-1,1.5),350,2),('Rim',(0,2,3),650,2)]:
        data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=light_size
        obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj);obj.location=target+Vector(pos);obj.rotation_euler=(target-obj.location).to_track_quat('-Z','Y').to_euler()
    data=bpy.data.cameras.new('Drawing comparison camera');data.type='ORTHO';data.ortho_scale=span*1.18
    camera=bpy.data.objects.new('Drawing comparison camera',data);scene.collection.objects.link(camera);scene.camera=camera
    views=[('front',(0,-4,0)),('right',(4,-1,0)),('back',(0,4,0)),('left',(-4,-1,0)),('top',(0,-.2,4)),('three-quarter',(2,-4,1.4))]
    rendered=[]
    for label,direction in views:
        camera.location=target+Vector(direction)*span;camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(WORK/(label+'.png'));bpy.ops.render.render(write_still=True)
        image=bpy.data.images.load(scene.render.filepath,check_existing=False)
        values=array.array('f',[0])*(600*680*4);image.pixels.foreach_get(values);rendered.append(values);bpy.data.images.remove(image)
    sheet=bpy.data.images.new('Delivered sash / six views',width=1800,height=1360)
    values=array.array('f',[0])*(1800*1360*4)
    for i,source in enumerate(rendered):
        ox=i%3*600;oy=(1-i//3)*680
        for y in range(680):
            start=((oy+y)*1800+ox)*4;values[start:start+2400]=source[y*2400:(y+1)*2400]
    sheet.pixels.foreach_set(values);sheet.filepath_raw=str(OUT/(KEY+'-views.png'));sheet.file_format='PNG';sheet.save()
    roundtrip_path=OUT/'roundtrip.json';roundtrip=json.loads(roundtrip_path.read_text())
    roundtrip['assets']=[a for a in roundtrip['assets'] if a['id']!=KEY]+[{'id':KEY,'reimportedMeshes':len(objects),'triangles':count,'dimensionsMatch':True,'uvLayersPresent':True,'embeddedPBRMaps':True,'geometricNormalBake':True,'views':[v[0] for v in views]}]
    roundtrip_path.write_text(json.dumps(roundtrip,indent=2))
    # Also render actual-size close-ups of the two bolts, not enlarged geometry.
    for label,group in [('horizontal-bolt','Horizontal parapet'),('vertical-bolt','Vertical parapet')]:
        focused=[o for o in objects if o.name.startswith(group)]
        if not focused:continue
        pts=[o.matrix_world@v.co for o in focused for v in o.data.vertices]
        a=Vector([min(p[i] for p in pts) for i in range(3)]);b=Vector([max(p[i] for p in pts) for i in range(3)])
        focus=(a+b)*.5;data.ortho_scale=max(b-a)*1.5
        camera.location=focus+Vector((.25,-1,.22));camera.rotation_euler=(focus-camera.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(OUT/(KEY+'-'+label+'.png'));bpy.ops.render.render(write_still=True)
    return scene


def main(args):
    global SCENE
    OUT.mkdir(parents=True,exist_ok=True);WORK.mkdir(parents=True,exist_ok=True)
    original=bpy.context.window.scene
    if getattr(args,'review_only',False):
        try:review_export(json.loads((WORK/'build-report.json').read_text()))
        finally:bpy.context.window.scene=original
        print('PASS delivered GLB review',flush=True)
        return
    SCENE=bpy.data.scenes.new('Flannan Sheet4 / AnyMachine sash and door bolts')
    bpy.context.window.scene=SCENE;SCENE.unit_settings.system='METRIC'
    SCENE['source']='Flannan lantern Sheet4: study of visible design, not measured as-built verification'
    SCENE['workflow']='AnyMachine reference → written parts → scripted construction → second detail pass → geometry bake → GLB round trip'
    try:
        build_geometry();source=pack_uvs(args.size)
        if args.nobake:
            bpy.data.libraries.write(str(WORK/'sash-bolt-geometry.blend'),{SCENE},fake_user=True)
            print('GEOMETRY ONLY',len(PAIRS),'high/low pairs',len(GLASS),'panes',flush=True)
            return
        bake(args.size,args.spp);report=export_outputs(args.size,args.spp,source)
        # Hide bake masters in the saved inspection scene, retaining editability.
        for low,high in PAIRS:high.hide_set(True)
        for image in bpy.data.images:
            if image.name.startswith('Sash ') or image.name.startswith('Glass '):
                image.pack()
        bpy.data.libraries.write(str(WORK/'sash-bolt-master.blend'),{SCENE},fake_user=True)
        if args.review:review_export(report)
        print('PASS SASH BOLT',json.dumps(report),flush=True)
    finally:
        bpy.context.window.scene=original


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--size',type=int,default=2048)
    parser.add_argument('--spp',type=int,default=32)
    parser.add_argument('--nobake',action='store_true')
    parser.add_argument('--review',action='store_true')
    parser.add_argument('--review-only',action='store_true')
    argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    main(parser.parse_args(argv))
