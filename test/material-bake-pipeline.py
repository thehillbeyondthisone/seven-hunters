"""Real Blender regression: UV transfer, tangent-normal rebasing and ORM export.
Run: blender --background --factory-startup --python-exit-code 1 --python test/material-bake-pipeline.py
The process uses only its own factory scene and writes under artifacts/.
"""
import sys, json, math
from pathlib import Path
import bpy
ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'tools/props'))
from material_bake_pipeline import (prepare_bake_uvs, set_bake_target,
    make_pbr_atlas_material, export_baked_glb, review_mesh_part)
OUT = ROOT / 'artifacts/material-pipeline'; OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.mesh.primitive_plane_add(size=1)
obj = bpy.context.object; obj.name = 'UV and normal transfer fixture'
source_layer = obj.data.uv_layers.active; source_layer.name = 'AuthoredUV'
source_uvs = [tuple(entry.uv) for entry in source_layer.data]
material = bpy.data.materials.new('Authored source'); material.use_nodes = True
obj.data.materials.append(material)
nodes, links = material.node_tree.nodes, material.node_tree.links
bsdf = next(node for node in nodes if node.type == 'BSDF_PRINCIPLED')

def image(name, size, values, noncolor=True):
    result = bpy.data.images.new(name, width=size, height=size, alpha=False)
    result.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
    result.pixels.foreach_set(values); result.update()
    return result

size = 8
ramp = image('Spatial source ramp', size, [component for y in range(size) for x in range(size)
    for component in ((x + .5) / size, (y + .5) / size, .25, 1)])
normal_z = math.sqrt(1 - .3 ** 2 - .1 ** 2)
normal_image = image('Authored tangent normal', size, [.65, .55, normal_z * .5 + .5, 1] * (size * size))
tex = nodes.new('ShaderNodeTexImage'); tex.image = ramp
coords = nodes.new('ShaderNodeTexCoord'); mapping = nodes.new('ShaderNodeMapping')
links.new(coords.outputs['UV'], mapping.inputs['Vector']); links.new(mapping.outputs['Vector'], tex.inputs['Vector'])
links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
normal_tex = nodes.new('ShaderNodeTexImage'); normal_tex.image = normal_image
normal = nodes.new('ShaderNodeNormalMap')
links.new(normal_tex.outputs['Color'], normal.inputs['Color']); links.new(normal.outputs['Normal'], bsdf.inputs['Normal'])
# A copied material must not mutate a nested group shared with its source.
group_tree = bpy.data.node_groups.new('Shared authored group', 'ShaderNodeTree')
group_tex = group_tree.nodes.new('ShaderNodeTexImage'); group_tex.image = ramp
group = nodes.new('ShaderNodeGroup'); group.node_tree = group_tree
original_selected = list(bpy.context.selected_objects)
layout = prepare_bake_uvs(obj, destination='PackedUV')
assert [tuple(entry.uv) for entry in obj.data.uv_layers[layout.source].data] == source_uvs
assert not normal_tex.inputs['Vector'].is_linked and normal.uv_map == '', 'source material mutated'
assert coords.outputs['UV'].is_linked, 'source Mapping chain mutated'
assert not group_tex.inputs['Vector'].is_linked, 'shared source group mutated'
copied = layout.materials[0]
copied_normal = next(node for node in copied.node_tree.nodes if node.type == 'NORMAL_MAP')
assert copied_normal.uv_map == layout.source
copied_group = next(node for node in copied.node_tree.nodes if node.type == 'GROUP')
assert copied_group.node_tree != group_tree
assert next(node for node in copied_group.node_tree.nodes if node.type == 'TEX_IMAGE').inputs['Vector'].is_linked
for source, target in zip(source_uvs, obj.data.uv_layers[layout.destination].data):
    u, v = source
    target.uv = (.8 - .6 * v, .2 + .6 * u)

scene = bpy.context.scene; scene.render.engine = 'CYCLES'; scene.cycles.samples = 1
scene.cycles.use_denoising = False; scene.render.bake.margin = 2
scene.render.bake.use_clear = True; scene.render.bake.use_selected_to_active = False
scene.render.bake.normal_space = 'TANGENT'
resolution = 64
base = bpy.data.images.new('Transferred base', width=resolution, height=resolution, alpha=False)
base.colorspace_settings.name = 'sRGB'
set_bake_target(layout.materials, base)
new_nodes, new_links = copied.node_tree.nodes, copied.node_tree.links
copied_bsdf = next(node for node in new_nodes if node.type == 'BSDF_PRINCIPLED')
output = next(node for node in new_nodes if node.type == 'OUTPUT_MATERIAL')
emit = new_nodes.new('ShaderNodeEmission')
new_links.new(copied_bsdf.inputs['Base Color'].links[0].from_socket, emit.inputs['Color'])
new_links.new(emit.outputs[0], output.inputs['Surface'])
bpy.ops.object.bake(type='EMIT')
new_nodes.remove(emit); new_links.new(copied_bsdf.outputs[0], output.inputs['Surface'])
baked_normal = bpy.data.images.new('Transferred normal', width=resolution, height=resolution, alpha=False)
baked_normal.colorspace_settings.name = 'Non-Color'
set_bake_target(layout.materials, baked_normal); bpy.ops.object.bake(type='NORMAL')
assert [tuple(entry.uv) for entry in obj.data.uv_layers[layout.source].data] == source_uvs
x, y = 41, 22
uv = ((x + .5) / resolution, (y + .5) / resolution)
expected_colour = ((uv[1] - .2) / .6, (.8 - uv[0]) / .6, .25)
index = (y * resolution + x) * 4
encoded_colour = tuple(base.pixels[index:index + 3])
actual_colour = tuple(value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4 for value in encoded_colour)
assert all(abs(a - b) < .025 for a, b in zip(actual_colour, expected_colour)), (actual_colour, expected_colour)
# 90-degree UV rotation changes the tangent-space encoding but preserves world normal.
actual_normal = tuple(value * 2 - 1 for value in baked_normal.pixels[index:index + 3])
expected_normal = (-.1, .3, normal_z)
assert all(abs(a - b) < .025 for a, b in zip(actual_normal, expected_normal)), (actual_normal, expected_normal)

orm = image('Linear ORM', 4, [.23, .61, .84, 1] * 16)
# Older generated .blend libraries used an incomplete canonical global group.
# Blender's importer reuses it, so the helper must fill the installed schema.
legacy_settings = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
legacy_settings.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
atlas = make_pbr_atlas_material('Portable atlas', {'basecolor': base, 'normal': baked_normal, 'orm': orm}, layout.destination)
obj.data.materials.clear(); obj.data.materials.append(atlas)
path = OUT / 'uv-material-fixture.glb'
gltf = export_baked_glb([obj], path, uv_map=layout.destination)
assert list(bpy.context.selected_objects) == original_selected
assert len(obj.data.uv_layers) == 2, 'editable source UV was removed'
assert gltf['nodes'][0]['name'] == obj.name, 'component name changed'
exported = gltf['materials'][0]
ao, mr = exported['occlusionTexture'], exported['pbrMetallicRoughness']['metallicRoughnessTexture']
assert gltf['textures'][ao['index']]['source'] == gltf['textures'][mr['index']]['source'], 'ORM split or AO lost'
for info in [ao, mr, exported['normalTexture'], exported['pbrMetallicRoughness']['baseColorTexture']]:
    assert info.get('texCoord', 0) == 0
for mesh in gltf['meshes']:
    for primitive in mesh['primitives']:
        assert 'TANGENT' in primitive['attributes'] and 'TEXCOORD_1' not in primitive['attributes']
part = review_mesh_part(obj, 'fixture', layout.destination)
assert len(part['t']) == len(part['p']) // 3 * 4
for offset in range(0, len(part['t']), 4):
    tangent = part['t'][offset:offset + 3]; normal = part['n'][offset // 4 * 3:offset // 4 * 3 + 3]
    assert abs(sum(a * b for a, b in zip(tangent, normal))) < 1e-5
    assert abs(sum(a * a for a in tangent) - 1) < 1e-5
    assert part['t'][offset + 3] in (-1, 1)
# Failure also cleans temporary copies/meshes without touching original selection.
counts = (len(bpy.data.objects), len(bpy.data.meshes), len(bpy.data.collections))
try:
    export_baked_glb([obj], OUT / 'must-not-exist.glb', uv_map='MissingUV')
    raise AssertionError('missing UV unexpectedly exported')
except ValueError:
    pass
assert counts == (len(bpy.data.objects), len(bpy.data.meshes), len(bpy.data.collections))
# Exercise Blender's importer in this same process and with existing materials.
# Valid GLB JSON alone cannot expose an incompatible global settings group.
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(path))
imported = [other for other in bpy.data.objects if other not in before and other.type == 'MESH']
assert len(imported) == 1 and len(imported[0].data.uv_layers) == 1
imported[0].data.calc_loop_triangles()
assert len(imported[0].data.loop_triangles) == len(part['p']) // 9
imported_material = imported[0].data.materials[0]
assert sum(node.type == 'TEX_IMAGE' for node in imported_material.node_tree.nodes) >= 3
assert any(node.type == 'NORMAL_MAP' for node in imported_material.node_tree.nodes)
settings = next(node for node in imported_material.node_tree.nodes if node.type == 'GROUP')
assert settings.inputs['Occlusion'].is_linked and settings.inputs['Iridescence Factor']
# Sub-millimetre bevels triangulated across metre-long strips can lose Mikk's
# corner-angle weights to float precision. Reject that geometry, never invent
# a tangent basis that disagrees with the baked normal map.
thin_mesh = bpy.data.meshes.new('Acute bevel strip fixture')
thin_mesh.from_pydata([(0, 0, 0), (1.4, 0, 0), (0, .0002, 0)], [], [(0, 1, 2)])
thin_mesh.update()
thin_uv = thin_mesh.uv_layers.new(name=layout.destination)
for loop in thin_mesh.loops:
    point = thin_mesh.vertices[loop.vertex_index].co
    thin_uv.data[loop.index].uv = (point.x / 2, point.y)
thin = bpy.data.objects.new('Unstable bevel strip', thin_mesh)
scene.collection.objects.link(thin); thin_mesh.materials.append(atlas)
counts = (len(bpy.data.objects), len(bpy.data.meshes), len(bpy.data.collections))
try:
    export_baked_glb([thin], OUT / 'unstable-must-not-export.glb', uv_map=layout.destination)
    raise AssertionError('unstable tangent unexpectedly exported')
except ValueError as error:
    assert 'invalid Mikk tangents' in str(error), error
assert counts == (len(bpy.data.objects), len(bpy.data.meshes), len(bpy.data.collections))
bpy.data.objects.remove(thin, do_unlink=True); bpy.data.meshes.remove(thin_mesh)
report = dict(passed=True, sourceUVPreserved=True, sourceMaterialPreserved=True,
    sourceGroupPreserved=True, baseColourTransfer=actual_colour, expectedColour=expected_colour,
    rotatedTangentNormal=actual_normal, expectedNormal=expected_normal,
    destinationAsTexcoord0=True, sharedORMOcclusion=True, tangentsExported=True,
    temporaryExportCleanup=True, sameProcessBlenderReimport=True, unstableTangentRejected=True,
    triangles=len(part['p']) // 9)
(OUT / 'verification.json').write_text(json.dumps(report, indent=2))
print('PASS UV-preserving colour transfer, tangent normal rebasing, nested graph isolation, ORM/AO glTF, export cleanup and same-process Blender reimport')
