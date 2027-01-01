"""Round-trip GLB audit and neutral six-view sheets, preserving the open file."""
import bpy,json,math,os
from pathlib import Path
from mathutils import Vector
ROOT=Path('C:/Users/thisi/OneDrive/Documents/repos/flannan')
OUT=ROOT/'public/asset-review/assets'
original=bpy.context.window.scene
quality=json.loads((OUT/'quality.json').read_text())
if (OUT/'bakes.json').exists():
    for bake in json.loads((OUT/'bakes.json').read_text())['assets']:
        q=next(r for r in quality['assets'] if r['id']==bake['id'])
        quality['assets'].append(dict(q,id=bake['id']+'-atlas',parts=1))
requested={key.strip() for key in os.environ.get('ASSET_REVIEW_IDS','').split(',') if key.strip()}
if requested:
    known={entry['id'] for entry in quality['assets']}
    assert requested <= known, ('Unknown review ids',requested-known)
    quality['assets']=[entry for entry in quality['assets'] if entry['id'] in requested]
audit=[]
for report in quality['assets']:
    key=report['id'];scene=bpy.data.scenes.new('Roundtrip review / '+key)
    bpy.context.window.scene=scene
    bpy.ops.import_scene.gltf(filepath=str(OUT/(key+'.glb')))
    objects=[o for o in scene.objects if o.type=='MESH']
    tri=0;points=[];missing=[]
    for o in objects:
        o.data.calc_loop_triangles();tri+=len(o.data.loop_triangles)
        # Transform actual vertices: rotating a local AABB exaggerates a joined
        # object's world bounds when its origin follows a tilted first part.
        points.extend(o.matrix_world@v.co for v in o.data.vertices)
        if not o.data.uv_layers:missing.append(o.name)
    low=Vector(tuple(min(p[i] for p in points) for i in range(3)))
    high=Vector(tuple(max(p[i] for p in points) for i in range(3)))
    dims=high-low;expected=report['sizeMetres'];actual=(dims.x,dims.z,dims.y)
    assert tri==report['triangles'],(key,tri,report['triangles'])
    assert not missing,(key,missing)
    assert all(abs(a-b)<.00015 for a,b in zip(actual,expected)),(key,actual,expected)
    assert len(objects)==report['parts'],(key,'extra or missing meshes',len(objects),report['parts'])
    with (OUT/(key+'.glb')).open('rb') as f:
        f.seek(12);size=int.from_bytes(f.read(4),'little');f.read(4);glb=json.loads(f.read(size))
    assert all(m.get('normalTexture') and m.get('pbrMetallicRoughness',{}).get('baseColorTexture') and m.get('pbrMetallicRoughness',{}).get('metallicRoughnessTexture') for m in glb['materials'])
    scene.render.engine='BLENDER_EEVEE'
    scene.render.resolution_x=scene.render.resolution_y=360
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
    scene.view_settings.view_transform='AgX'
    world=bpy.data.worlds.new('Review neutral world');world.use_nodes=True;scene.world=world
    background=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND');background.inputs[0].default_value=(.12,.17,.18,1);background.inputs[1].default_value=.6
    center=(low+high)*.5;span=max(dims)
    for name,offset,energy,size in [('Soft key',(-2,-3,4),45,2),('Fill',(3,-1,1),20,2),('Rim',(1,3,3),35,1.8)]:
        light=bpy.data.lights.new(name,'AREA');light.energy=energy*span*span;light.shape='DISK';light.size=size*span
        o=bpy.data.objects.new(name,light);scene.collection.objects.link(o);o.location=center+Vector(offset)*span;o.rotation_euler=(center-o.location).to_track_quat('-Z','Y').to_euler()
    cam=bpy.data.cameras.new('Roundtrip camera');cam.type='ORTHO';cam.ortho_scale=span*1.4
    camera=bpy.data.objects.new('Roundtrip camera',cam);scene.collection.objects.link(camera);scene.camera=camera
    views=[('Front',(0,-3,0)),('Right',(3,0,0)),('Back',(0,3,0)),('Left',(-3,0,0)),('Top',(0,0,3)),('Three quarter',(2,-3,2))]
    pixels=[]
    for name,direction in views:
        camera.location=center+Vector(direction)*span;camera.rotation_euler=(center-camera.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(OUT/(key+'-'+name.lower().replace(' ','-')+'.png'))
        bpy.ops.render.render(write_still=True)
        image=bpy.data.images.load(scene.render.filepath,check_existing=False)
        pixels.append(list(image.pixels));bpy.data.images.remove(image)
    width=1080;height=720;rgba=[0.0]*(width*height*4)
    for idx,pixel in enumerate(pixels):
        ox=(idx%3)*360;oy=(1-idx//3)*360
        for y in range(360):
            dest=((oy+y)*width+ox)*4;start=y*360*4
            rgba[dest:dest+360*4]=pixel[start:start+360*4]
    sheet=bpy.data.images.new(key+' roundtrip sheet',width=width,height=height);sheet.pixels.foreach_set(rgba);sheet.filepath_raw=str(OUT/(key+'-views.png'));sheet.file_format='PNG';sheet.save();bpy.data.images.remove(sheet)
    entry={'id':key,'reimportedMeshes':len(objects),'triangles':tri,'dimensionsMatch':True,'uvLayersPresent':True,'embeddedPBRMaps':True,'views':[n for n,d in views]}
    if key.endswith('-atlas'):
        entry['occlusionTextureBound']=all(m.get('occlusionTexture') for m in glb['materials'])
        assert entry['occlusionTextureBound'],(key,'missing atlas occlusion binding')
    audit.append(entry)
    print('VERIFIED',key)
if requested and (OUT/'roundtrip.json').exists():
    # Read at completion so a separately generated prototype record is retained.
    previous=json.loads((OUT/'roundtrip.json').read_text()).get('assets',[])
    audit=[entry for entry in previous if entry['id'] not in requested]+audit
(OUT/'roundtrip.json').write_text(json.dumps({'assets':audit,'notes':'Exported assets re-imported into isolated scenes. Six views use embedded exported PBR textures. No game replacement or game lighting verification claimed.'},indent=2))
bpy.context.window.scene=original
print('PASS',len(audit),'isolated GLB round trips and six views per asset')
