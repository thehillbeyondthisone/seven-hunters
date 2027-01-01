"""First historical replacement study; run through the connected Blender MCP.

All dimensions and construction details are reconstructions. Exported candidates
are deliberately separate from runtime assets. Preserves the open scene/file.
"""
import bpy, bmesh, math, json, random, zlib, struct
from pathlib import Path
from mathutils import Vector

ROOT = Path('C:/Users/thisi/OneDrive/Documents/repos/flannan')
OUT = ROOT / 'public/asset-review/assets'
OUT.mkdir(parents=True, exist_ok=True)
original_scene = bpy.context.window.scene
scene = bpy.data.scenes.new('Seven Hunters - historical replacement review 01')
scene.unit_settings.system = 'METRIC'
scene['provenance'] = 'AnyMachine-inspired scripted reconstruction studies; not recovered Flannan objects. Detail choices require reference approval.'
bpy.context.window.scene = scene
materials, roots = {}, {}

def png(path, data, n=256):
    def chunk(t, d): return struct.pack('>I', len(d))+t+d+struct.pack('>I', zlib.crc32(t+d)&0xffffffff)
    raw=b''.join(b'\0'+bytes(data[y*n*3:(y+1)*n*3]) for y in range(n))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>IIBBBBB',n,n,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))

# Seamless authored swatches, modest wear appropriate to a one-year-old station.
palette = {
 'pine': ((142,104,65),0,.64,'Timber / restrained pine grain'),
 'tin': ((138,149,145),.82,.42,'Tinned sheet / rolled seams'),
 'iron': ((43,52,50),.72,.61,'Maintained iron / fine casting grain'),
 'rope': ((156,137,97),0,.94,'Natural fibre / directional twist'),
 'slate': ((37,48,51),0,.85,'Writing slate / fine cleavage'),
 'limewash': ((213,207,181),0,.91,'Limewash / fine brush and plaster'),
 'bristle': ((102,80,47),0,.98,'Natural bristle / fine fibres'),
}
N=256
for name,(base,metal,rough,label) in palette.items():
    h=[]
    for y in range(N):
        for x in range(N):
            u,v=x/N,y/N
            grain=math.sin(math.tau*(u*19+.21*math.sin(math.tau*v*2)))
            fine=math.sin(math.tau*(u*73+v*7))*math.sin(math.tau*(u*11-v*31))
            if name=='pine': val=.50+.16*grain+.045*fine+.04*math.sin(math.tau*(u*43+.1*math.sin(math.tau*v)))
            elif name in ('rope','bristle'): val=.5+.17*math.sin(math.tau*(u*32+v*6))+.05*fine
            elif name=='slate': val=.5+.055*math.sin(math.tau*(u*4+v*13))+.04*fine
            elif name=='limewash': val=.5+.07*math.sin(math.tau*u*5)*math.sin(math.tau*v*7)+.025*fine
            else: val=.5+.045*fine+.025*math.sin(math.tau*(u*31+v*3))
            h.append(val)
    color=[]; normals=[]; mr=[]
    for y in range(N):
        for x in range(N):
            v=h[y*N+x]; f=.88+v*.24
            color.extend(max(0,min(255,round(c*f))) for c in base)
            strength=.55 if name in ('pine','rope','bristle') else .25
            dx=(h[y*N+(x+1)%N]-h[y*N+(x-1)%N])*strength
            dy=(h[((y+1)%N)*N+x]-h[((y-1)%N)*N+x])*strength
            no=Vector((-dx,-dy,1)).normalized()
            normals.extend(round((c*.5+.5)*255) for c in no)
            mr.extend((255,round(max(.05,min(1,rough+(v-.5)*.14))*255),round(metal*255)))
    png(OUT/(name+'-basecolor.png'),color)
    png(OUT/(name+'-normal.png'),normals)
    png(OUT/(name+'-metalrough.png'),mr)
    mat=bpy.data.materials.new('Review 01 / '+name);mat.use_nodes=True
    nodes=mat.node_tree.nodes; links=mat.node_tree.links
    bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
    for suffix in ('basecolor','normal','metalrough'):
        image=bpy.data.images.load(str(OUT/(name+'-'+suffix+'.png')),check_existing=False)
        if suffix!='basecolor':image.colorspace_settings.name='Non-Color'
        tex=nodes.new('ShaderNodeTexImage');tex.image=image
        if suffix=='basecolor':links.new(tex.outputs['Color'],bs.inputs['Base Color'])
        elif suffix=='normal':
            normal=nodes.new('ShaderNodeNormalMap');links.new(tex.outputs['Color'],normal.inputs['Color']);links.new(normal.outputs['Normal'],bs.inputs['Normal'])
        else:
            sep=nodes.new('ShaderNodeSeparateColor');links.new(tex.outputs['Color'],sep.inputs['Color']);links.new(sep.outputs['Green'],bs.inputs['Roughness']);links.new(sep.outputs['Blue'],bs.inputs['Metallic'])
    materials[name]=mat

def root(key):
    r=bpy.data.objects.new(key,None);scene.collection.objects.link(r);roots[key]=r;return r
def finish(o,key,mat):
    o.parent=roots[key];o.data.materials.append(materials[mat]);o['review_finish']=mat;return o
def box(name,at,size,key,mat,bevel=.003):
    bpy.ops.mesh.primitive_cube_add(size=1,location=at);o=bpy.context.object;o.name=name;o.scale=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        m=o.modifiers.new('Eased edges','BEVEL');m.width=bevel;m.segments=3
        m=o.modifiers.new('Weighted face normals','WEIGHTED_NORMAL')
    return finish(o,key,mat)
def lathe(name,profile,key,mat,n=64):
    pts=[(r*math.cos(i*math.tau/n),r*math.sin(i*math.tau/n),z) for r,z in profile for i in range(n)]
    faces=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(profile)-1) for i in range(n)]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(pts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);scene.collection.objects.link(o)
    for p in mesh.polygons:p.use_smooth=True
    return finish(o,key,mat)
def rod(name,a,b,r,key,mat,n=20):
    a,b=Vector(a),Vector(b);d=b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=d.length,location=(a+b)*.5)
    o=bpy.context.object;o.name=name;o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    for p in o.data.polygons:p.use_smooth=True
    return finish(o,key,mat)
def tube(name,pts,r,key,mat,res=3):
    curve=bpy.data.curves.new(name,'CURVE');curve.dimensions='3D';curve.resolution_u=1;curve.bevel_depth=r;curve.bevel_resolution=res
    sp=curve.splines.new('POLY');sp.points.add(len(pts)-1)
    for p,co in zip(sp.points,pts):p.co=(*co,1)
    o=bpy.data.objects.new(name,curve);scene.collection.objects.link(o);o.parent=roots[key];o.data.materials.append(materials[mat]);o['review_finish']=mat
    return o
def ring(name,r,z,t,key,mat):return tube(name,[(r*math.cos(i*math.tau/96),r*math.sin(i*math.tau/96),z) for i in range(97)],t,key,mat)

# Oil maintenance can: generic period silhouette, no unsupported maker marks.
k='oil-can';root(k)
lathe('Soldered body',[(0,.008),(.078,.008),(.085,.014),(.085,.17),(.077,.181),(.043,.208),(.022,.213),(.022,.228),(0,.228)],k,'tin')
ring('Rolled base',.084,.018,.003,k,'tin');ring('Shoulder bead',.078,.177,.002,k,'tin')
lathe('Filler cap',[(0,.228),(.026,.228),(.026,.237),(.02,.242),(0,.242)],k,'iron',48)
tube('Swept narrow spout',[(.067,0,.172),(.105,0,.20),(.15,0,.245),(.19,0,.278)],.009,k,'tin')
tip=Vector((.19,0,.278));tangent=Vector((.04,0,.033)).normalized();across=Vector((0,1,0));other=tangent.cross(across).normalized()
tube('Aligned hollow spout lip',[tuple(tip+.009*(across*math.cos(i*math.tau/48)+other*math.sin(i*math.tau/48))) for i in range(49)],.0012,k,'tin',2)
tube('Folded carrying loop',[(-.064,0,.165),(-.108,0,.172),(-.127,0,.144),(-.129,0,.085),(-.106,0,.065),(-.079,0,.073)],.008,k,'tin')
# Second pass: folded seam, lid knurl and spout attachment are separate pieces.
tube('Body solder lap',[(0,-.085,.021),(0,-.085,.164)],.0009,k,'tin',1)
for i in range(24):
    a=i*math.tau/24
    rod('Cap grip flute',(.026*math.cos(a),.026*math.sin(a),.229),(.026*math.cos(a),.026*math.sin(a),.236),.0007,k,'iron',6)
rod('Spout attachment collar',(.065,0,.17),(.084,0,.184),.013,k,'tin')

# Tackle box: physical object type documented; joinery/dimensions inferred.
k='tackle-box';root(k)
for i in range(6):
    x=(i-2.5)*.075
    box('Lid board '+str(i),(x,0,.343),(.074,.35,.021),k,'pine',.0015)
    box('Floor board '+str(i),(x,0,.018),(.074,.35,.024),k,'pine',.0015)
for side in (-1,1):
    for i in range(4):
        z=.065+i*.077
        box('Long wall plank',(0,side*.175,z),(.45,.021,.075),k,'pine',.001)
        box('End wall plank',(side*.225,0,z),(.021,.33,.075),k,'pine',.001)
    for x in (-.16,.16):
        box('Lid iron strap',(x,0,.3555),(.024,.36,.004),k,'iron',.0008)
        for y in (-.12,.12):rod('Strap rivet',(x,y,.3575),(x,y,.3615),.004,k,'iron',12)
    box('Corner fastening',(side*.204,-.189,.18),(.032,.006,.265),k,'iron',.001)
    tube('Lifting handle',[(side*.242,-.057,.23),(side*.273,-.057,.25),(side*.273,.057,.25),(side*.242,.057,.23)],.006,k,'iron')
box('Hasp',(0,-.192,.329),(.026,.006,.065),k,'iron',.001)
# Second pass: real interleaved hinge barrels and pins, staple, fasteners.
for x in (-.16,.16):
    box('Hinge lower leaf',(x,.188,.321),(.031,.004,.055),k,'iron',.001)
    box('Hinge upper leaf',(x,.156,.355),(.031,.04,.003),k,'iron',.001)
    rod('Hinge pin',(x-.022,.187,.341),(x+.022,.187,.341),.003,k,'iron',12)
    for i in range(5):
        xx=x+(i-2)*.007
        rod('Alternating hinge knuckle',(xx-.0027,.187,.341),(xx+.0027,.187,.341),.005,k,'iron',12)
    for zz in (.307,.331):rod('Hinge screw',(x,.189,zz),(x,.193,zz),.0027,k,'iron',12)
tube('Hasp staple',[(-.008,-.197,.31),(-.008,-.207,.31),(.008,-.207,.31),(.008,-.197,.31)],.0025,k,'iron',2)

k='rope-coil';root(k)
for strand in range(3):
    pts=[]
    for i in range(420):
        t=i/419;theta=t*math.tau*4.5;rr=.065+t*.135;phase=theta*22+strand*math.tau/3
        pts.append(((rr+.004*math.cos(phase))*math.cos(theta),(rr+.004*math.cos(phase))*math.sin(theta),.015+.004*math.sin(phase)))
    tube('Laid fibre strand '+str(strand),pts,.0047,k,'rope',2)
for i in range(3):
    tube('Coil binding '+str(i),[(.095+i*.014,.027*math.cos(j*math.tau/48),.018+.022*math.sin(j*math.tau/48)) for j in range(49)],.004,k,'rope',2)

k='keeper-stool';root(k)
lathe('Thick timber seat',[(0,.426),(.166,.426),(.179,.433),(.18,.456),(.169,.466),(0,.466)],k,'pine')
for i in range(4):
    a=i*math.tau/4+math.pi/4
    bottom=(.17*math.cos(a),.17*math.sin(a),.018);top=(.112*math.cos(a),.112*math.sin(a),.433)
    rod('Splayed leg',bottom,top,.024,k,'pine',24)
    nxt=a+math.tau/4
    rod('Mortised stretcher',(.145*math.cos(a),.145*math.sin(a),.18),(.145*math.cos(nxt),.145*math.sin(nxt),.18),.012,k,'pine',20)

k='service-brush';root(k)
box('Brush head',(0,0,.062),(.19,.068,.028),k,'pine',.012)
box('Tapered handle',(.13,0,.068),(.15,.031,.023),k,'pine',.01)
random.seed(12)
for i in range(18):
    for j in range(5):
        x=(i-8.5)*.009;y=(j-2)*.01
        rod('Bound bristle tuft',(x,y,.05),(x+random.uniform(-.002,.002),y,.006),.0037,k,'bristle',8)

k='watch-slate';root(k)
# Period-equivalent reference: Museums Victoria HT 49082, c1893-1903,
# 180 W x 259 H x 9 D mm. Frame joints retained; later repairs omitted.
box('Dark writing face',(0,0,.0045),(.151,.224,.004),k,'slate',.0015)
for side in (-1,1):
    box('Long frame rail',(side*.082,0,.0045),(.016,.232,.009),k,'pine',.003)
    rail=box('Rounded end frame rail',(0,side*.1215,.0045),(.18,.016,.009),k,'pine',.003)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.0021,depth=.04,location=(0,side*.1215,.0045))
    cutter=bpy.context.object
    mod=rail.modifiers.new('Frame hanging hole','BOOLEAN');mod.operation='DIFFERENCE';mod.object=cutter
    bpy.context.view_layer.objects.active=rail;bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cutter,do_unlink=True)
rod('Chalk',(.046,-.08,.012),(.069,-.05,.012),.0025,k,'limewash',16)
# Second pass: pegged frame joints and recessed retaining bead around the slab.
for side in (-1,1):
    box('Slate retaining fillet',(side*.074,0,.007),(.002,.222,.002),k,'pine',.0005)
    for y in (-.1215,.1215):rod('Frame joint peg',(side*.078,y,.008),(side*.078,y,.009),.0012,k,'pine',12)

# Evaluate modifiers, create non-overlapping UV islands, export browser geometry
# with the same UVs/materials as GLB. One candidate is always isolated at origin.
reports=[]
for key,r in roots.items():
    children=list(r.children)
    for o in children:
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
        if o.type=='CURVE':bpy.ops.object.convert(target='MESH');o=bpy.context.object
        for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        bm=bmesh.new();bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000001)
        bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=.0000001)
        bmesh.ops.triangulate(bm,faces=list(bm.faces))
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(o.data);bm.free();o.data.update()
        bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.025);bpy.ops.object.mode_set(mode='OBJECT')
    children=list(r.children)
    bpy.ops.object.select_all(action='DESELECT')
    for o in children:o.select_set(True)
    r.select_set(True);bpy.context.view_layer.objects.active=r
    bpy.ops.export_scene.gltf(filepath=str(OUT/(key+'.glb')),export_format='GLB',use_selection=True,use_active_scene=True,export_yup=True,export_tangents=True)
    parts=[];triangles=0;uv_invalid=0;uv_area=0;bounds=[[],[],[]]
    for o in children:
        mesh=o.data;mesh.calc_loop_triangles();uv=mesh.uv_layers.active.data
        p=[];n=[];tex=[]
        normal_matrix=o.matrix_world.to_3x3().inverted().transposed()
        for t in mesh.loop_triangles:
            coords=[]
            for li in t.loops:
                loop=mesh.loops[li];v=o.matrix_world@mesh.vertices[loop.vertex_index].co;no=(normal_matrix@loop.normal).normalized();u=uv[li].uv
                p.extend((round(v.x,6),round(v.z,6),round(-v.y,6)));n.extend((round(no.x,6),round(no.z,6),round(-no.y,6)));tex.extend((round(u.x,6),round(u.y,6)));coords.append(u.copy())
                for axis,value in enumerate((v.x,v.z,-v.y)):bounds[axis].append(value)
                if not all(math.isfinite(c) and -.0001<=c<=1.0001 for c in u):uv_invalid+=1
            area=abs((coords[1]-coords[0]).cross(coords[2]-coords[0]))*.5;uv_area+=area
            if area<1e-12:uv_invalid+=1
        triangles+=len(mesh.loop_triangles)
        parts.append({'name':o.name,'material':o.get('review_finish','pine'),'p':p,'n':n,'uv':tex})
    size=[round(max(v)-min(v),4) for v in bounds]
    (OUT/(key+'.json')).write_text(json.dumps({'parts':parts,'size':size},separators=(',',':')))
    reports.append({'id':key,'triangles':triangles,'sizeMetres':size,'parts':len(parts),'invalidUVs':uv_invalid,'uvPolicy':'Smart projected with 2.5% island margin per component; shared tile textures; component islands may overlap each other intentionally.','glbBytes':(OUT/(key+'.glb')).stat().st_size})

(OUT/'quality.json').write_text(json.dumps({'generator':'AnyMachine-inspired scripted Blender reconstruction studies; period sources establish object types, details/dimensions remain interpretations. Preview tile maps, not production bakes.','materials':[{ 'id':k,'label':v[3],'resolution':256,'maps':['basecolor','normal','metalrough'],'normalConvention':'OpenGL +Y tangent space','metalRoughChannels':'R=unused 1, G=roughness, B=metallic','seamless':True} for k,v in palette.items()],'assets':reports},indent=2))
blend=ROOT/'artifacts/historical-review/historical-review-01.blend';blend.parent.mkdir(parents=True,exist_ok=True)
bpy.data.libraries.write(str(blend),{scene},fake_user=True)
bpy.context.window.scene=original_scene
print(json.dumps({'output':str(OUT),'blend':str(blend),'assets':reports},indent=2))
