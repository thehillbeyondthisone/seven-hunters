"""Transfer the three legacy preview finishes to separate object UV atlases.

This fixes UV/material transfer and glTF AO delivery. It does not improve the
original 256px procedural swatches or create high-to-low geometry detail.
Run in an isolated Blender scene/process; the caller's source scene is retained.
"""
import array
import json
import sys
from pathlib import Path
import bpy

ROOT = Path('C:/Users/thisi/OneDrive/Documents/repos/flannan')
OUT = ROOT / 'public/asset-review/assets'
sys.path.insert(0, str(ROOT / 'tools/props'))
from material_bake_pipeline import (prepare_bake_uvs, set_bake_target,
    make_pbr_atlas_material, export_baked_glb, review_mesh_part)

RESOLUTION = 512
SAMPLES = 8


def image(name, noncolor=True):
    result = bpy.data.images.new(name, width=RESOLUTION, height=RESOLUTION, alpha=False)
    result.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
    return result


def pixels(image):
    data = array.array('f', [0]) * (RESOLUTION * RESOLUTION * 4)
    image.pixels.foreach_get(data)
    return data


def bake_candidate(key, source):
    original = bpy.context.window.scene
    scene = bpy.data.scenes.new('Atlas bake / ' + key)
    bpy.context.window.scene = scene
    try:
        origin = next(o for o in source.objects if o.type == 'EMPTY' and o.name.split('.')[0] == key)
        copies = []
        for child in origin.children:
            copy = child.copy(); copy.data = child.data.copy(); copy.parent = None
            copy.matrix_world = child.matrix_world.copy()
            scene.collection.objects.link(copy); copies.append(copy)
        bpy.ops.object.select_all(action='DESELECT')
        for copy in copies:
            copy.select_set(True)
        bpy.context.view_layer.objects.active = copies[0]
        bpy.ops.object.join()
        obj = bpy.context.object; obj.name = key + ' / preview atlas'

        # Source image and tangent-normal nodes keep the original mapping.
        # Only the separate destination map is repacked into the object atlas.
        layout = prepare_bake_uvs(obj, destination='BakeUV')
        source_uvs = [tuple(entry.uv) for entry in obj.data.uv_layers[layout.source].data]
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=.95, island_margin=.012)
        bpy.ops.object.mode_set(mode='OBJECT')
        assert source_uvs == [tuple(entry.uv) for entry in obj.data.uv_layers[layout.source].data]

        scene.render.engine = 'CYCLES'; scene.cycles.samples = SAMPLES
        scene.cycles.use_denoising = False
        scene.render.bake.margin = 8; scene.render.bake.use_clear = True
        scene.render.bake.use_selected_to_active = False
        scene.render.bake.normal_space = 'TANGENT'
        targets = {}

        def bake(kind, label, noncolor=True):
            target = image(key + ' ' + label, noncolor)
            set_bake_target(layout.materials, target)
            bpy.ops.object.bake(type=kind)
            targets[label] = target
            return target

        # Raw property channels are emitted; neither direct lighting nor metallic
        # diffuse attenuation belongs in the base-colour transfer.
        for label, socket in [('basecolor', 'Base Color'), ('roughness', 'Roughness'), ('metallic', 'Metallic')]:
            restore = []
            try:
                for material in layout.materials:
                    nodes, links = material.node_tree.nodes, material.node_tree.links
                    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
                    output = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
                    old_links = [(link.from_socket, link.to_socket) for link in output.inputs['Surface'].links]
                    emit = nodes.new('ShaderNodeEmission')
                    if bsdf.inputs[socket].is_linked:
                        links.new(bsdf.inputs[socket].links[0].from_socket, emit.inputs['Color'])
                    else:
                        value = bsdf.inputs[socket].default_value
                        emit.inputs['Color'].default_value = (value, value, value, 1) if isinstance(value, (float, int)) else tuple(value)
                    links.new(emit.outputs[0], output.inputs['Surface'])
                    restore.append((material, emit, old_links))
                bake('EMIT', label, label != 'basecolor')
            finally:
                for material, emit, old_links in restore:
                    material.node_tree.nodes.remove(emit)
                    for start, end in old_links:
                        material.node_tree.links.new(start, end)
        bake('NORMAL', 'normal'); bake('AO', 'ao')
        ao, rough, metal = (pixels(targets[name]) for name in ('ao', 'roughness', 'metallic'))
        orm = image(key + ' ORM'); data = array.array('f', [0]) * len(ao)
        for index in range(0, len(data), 4):
            data[index:index + 4] = array.array('f', (ao[index], rough[index], metal[index], 1))
        orm.pixels.foreach_set(data); targets['metalrough'] = orm
        for label in ('basecolor', 'normal', 'metalrough'):
            target = targets[label]
            target.filepath_raw = str(OUT / (key + '-atlas-' + label + '.png'))
            target.file_format = 'PNG'; target.save()

        material = make_pbr_atlas_material(key + ' baked atlas', targets, uv_map=layout.destination)
        obj.data.materials.clear(); obj.data.materials.append(material)
        for polygon in obj.data.polygons:
            polygon.material_index = 0
        path = OUT / (key + '-atlas.glb')
        gltf = export_baked_glb([obj], path, uv_map=layout.destination)
        for exported in gltf['materials']:
            occlusion = exported['occlusionTexture']
            metalrough = exported['pbrMetallicRoughness']['metallicRoughnessTexture']
            assert gltf['textures'][occlusion['index']]['source'] == gltf['textures'][metalrough['index']]['source']
            assert occlusion.get('texCoord', 0) == 0
        part = review_mesh_part(obj, key + '-atlas', layout.destination)
        (OUT / (key + '-atlas.json')).write_text(json.dumps({'parts': [part]}, separators=(',', ':')))
        report = dict(id=key, resolution=RESOLUTION, cyclesSamples=SAMPLES, pipelineVersion=2,
            kind='Self-baked legacy finish transfer; no separate high-to-low geometry bake',
            sourceMaterialQuality='Original 256px procedural preview swatches; transfer does not add reference detail',
            sourceUV=layout.source, destinationUV=layout.destination, sourceUVPreserved=True,
            materialCoordinates='Explicit preserved source UV; separate packed destination UV',
            exportUV='Single destination UV as TEXCOORD_0; source UV retained in editable library',
            maps=['basecolor', 'normal', 'metalrough'], normalConvention='OpenGL +Y tangent space',
            metalRoughChannels='R=self occlusion, G=roughness, B=metallic', occlusionTextureBound=True,
            glbBytes=path.stat().st_size, triangles=len(obj.data.loop_triangles))
        print('BAKED', key)
        return report, scene
    finally:
        bpy.context.window.scene = original


def main():
    source = next((scene for scene in reversed(list(bpy.data.scenes))
        if scene.name.startswith('Seven Hunters - historical replacement review')), None)
    if source is None:
        raise RuntimeError('Load historical-review-01.blend or its source scene before this transfer bake')
    # A scene appended from a library has not necessarily had its object world
    # matrices evaluated. Copy evaluated transforms, not the stale load cache.
    original = bpy.context.window.scene
    try:
        bpy.context.window.scene = source
        bpy.context.view_layer.update()
    finally:
        bpy.context.window.scene = original
    results = [bake_candidate(key, source) for key in ['oil-can', 'tackle-box', 'watch-slate']]
    (OUT / 'bakes.json').write_text(json.dumps({'pipelineVersion': 2, 'assets': [report for report, scene in results]}, indent=2))
    library = ROOT / 'artifacts/historical-review/historical-review-atlas-studies.blend'
    bpy.data.libraries.write(str(library), {scene for report, scene in results}, fake_user=True)
    print('PASS three UV-preserving preview transfers with portable ORM occlusion and tangent data')


main()
