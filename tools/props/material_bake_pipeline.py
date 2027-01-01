"""UV/material helpers for Blender atlas bakes, without changing source objects.

Authoring UVs and destination UVs have different jobs. These helpers preserve
the former while a caller packs/bakes the latter. They do not generate surface
detail, choose texel density, or replace a high-to-low bake/cage workflow.
"""
from collections import namedtuple
from pathlib import Path
import json
import math
import bpy

UVBakeLayout = namedtuple('UVBakeLayout', 'source destination materials')


def _copy_materials(obj):
    """Copy material/group graphs before rebinding any UV consumers."""
    materials, groups = {}, {}

    def isolate_groups(tree):
        for node in tree.nodes:
            if node.type == 'GROUP' and node.node_tree:
                original = node.node_tree
                if original not in groups:
                    groups[original] = original.copy()
                    isolate_groups(groups[original])
                node.node_tree = groups[original]

    used = {polygon.material_index for polygon in obj.data.polygons}
    for index, slot in enumerate(obj.material_slots):
        original = slot.material
        if original is None:
            if index not in used:
                continue
            raise ValueError(f'{obj.name}: assign a source material before baking')
        if original not in materials:
            material = original.copy()
            if material.use_nodes:
                isolate_groups(material.node_tree)
            materials[original] = material
        slot.material = materials[original]
    return list(materials.values())


def _bind_default_uvs(tree, source, visited=None):
    visited = set() if visited is None else visited
    if tree in visited:
        return
    visited.add(tree)
    nodes, links = tree.nodes, tree.links
    uv = next((n for n in nodes if n.type == 'UVMAP' and n.uv_map == source), None)

    def coordinate():
        nonlocal uv
        if uv is None:
            uv = nodes.new('ShaderNodeUVMap')
            uv.uv_map = source
            uv.label = 'Preserved material UV'
        return uv.outputs['UV']

    for node in list(nodes):
        if node.type == 'TEX_IMAGE' and not node.inputs['Vector'].is_linked:
            links.new(coordinate(), node.inputs['Vector'])
        elif node.type == 'TEX_COORD':
            # Preserve UV -> Mapping -> Texture chains as well as direct images.
            for link in list(node.outputs['UV'].links):
                links.new(coordinate(), link.to_socket)
        elif node.type == 'NORMAL_MAP' and node.space == 'TANGENT' and not node.uv_map:
            node.uv_map = source
        elif node.type == 'GROUP' and node.node_tree:
            _bind_default_uvs(node.node_tree, source, visited)


def prepare_bake_uvs(obj, destination='BakeUV', source=None, copy_materials=True):
    """Preserve source UVs and activate a separate destination for packing.

    Call before repacking, on an export/bake mesh copy. Explicit coordinate
    mappings already authored by the caller are retained. For shared images,
    call on every low mesh, pack destination layers together, then bake the
    desired selected high/active low pairs with set_bake_target().
    """
    if obj.type != 'MESH' or not obj.data.uv_layers:
        raise ValueError(f'{obj.name}: source UVs are required before atlas preparation')
    layers = obj.data.uv_layers
    original = layers.get(source) if source else layers.active
    if original is None:
        raise ValueError(f'{obj.name}: source UV layer {source!r} does not exist')
    source = original.name
    if source == destination or layers.get(destination):
        raise ValueError(f'{obj.name}: destination UV {destination!r} must be a new layer')
    used = {polygon.material_index for polygon in obj.data.polygons}
    materials = _copy_materials(obj) if copy_materials else list({obj.material_slots[i].material for i in used})
    for material in materials:
        if material is None or not material.use_nodes:
            raise ValueError(f'{obj.name}: node-based source materials are required')
        _bind_default_uvs(material.node_tree, source)
    source_coords = [tuple(entry.uv) for entry in original.data]
    target = layers.new(name=destination, do_init=True)
    # Copy explicitly: this remains deterministic if Blender's active map or
    # initialization policy changes when there are several authored UV layers.
    for old, new in zip(source_coords, target.data):
        new.uv = old
    layers.active = target
    target.active_render = True
    return UVBakeLayout(source, target.name, materials)


def set_bake_target(materials, image):
    """Activate one target per material; caller controls shared-image clearing."""
    for material in materials:
        nodes = material.node_tree.nodes
        node = next((n for n in nodes if n.type == 'TEX_IMAGE' and n.get('atlas_bake_target')), None)
        if node is None:
            node = nodes.new('ShaderNodeTexImage')
            node['atlas_bake_target'] = True
            node.label = 'Atlas bake destination'
        node.image = image
        nodes.active = node


def _gltf_settings_group():
    """Use the installed Blender glTF schema for exporter/importer compatibility.

    An Occlusion-only lookalike exports AO but breaks same-process reimport:
    Blender reuses the canonical global group and expects extension sockets.
    Complete older generated groups by adding only missing built-in inputs;
    their existing links, values and nodes remain intact.
    """
    from io_scene_gltf2.blender.com.material_helpers import create_settings_group, get_gltf_node_name
    name = get_gltf_node_name()
    existing = bpy.data.node_groups.get(name)
    template = create_settings_group(name if existing is None else name + ' schema')
    if existing is None:
        return template
    try:
        present = {item.name for item in existing.interface.items_tree
                   if item.item_type == 'SOCKET' and item.in_out == 'INPUT'}
        for item in template.interface.items_tree:
            if item.item_type != 'SOCKET' or item.in_out != 'INPUT' or item.name in present:
                continue
            socket = existing.interface.new_socket(name=item.name, in_out='INPUT', socket_type=item.socket_type)
            socket.default_value = item.default_value
        return existing
    finally:
        bpy.data.node_groups.remove(template)


def make_pbr_atlas_material(name, images, uv_map='BakeUV'):
    """Create glTF-compatible colour/normal/ORM links, including AO export.

    images = {basecolor: Image, normal: Image, orm: Image}. 'metalrough' is
    accepted as the legacy ORM key. The ORM image is linear R=AO/G=Rough/B=Metal.
    """
    orm = images.get('orm', images.get('metalrough'))
    if orm is None or not all(key in images for key in ('basecolor', 'normal')):
        raise ValueError('basecolor, normal and orm images are required')
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    uv = nodes.new('ShaderNodeUVMap'); uv.uv_map = uv_map
    textures = {}
    for label, image in [('basecolor', images['basecolor']), ('normal', images['normal']), ('orm', orm)]:
        image.colorspace_settings.name = 'sRGB' if label == 'basecolor' else 'Non-Color'
        texture = nodes.new('ShaderNodeTexImage'); texture.image = image; texture.label = label
        links.new(uv.outputs['UV'], texture.inputs['Vector'])
        textures[label] = texture
    links.new(textures['basecolor'].outputs['Color'], bsdf.inputs['Base Color'])
    normal = nodes.new('ShaderNodeNormalMap'); normal.uv_map = uv_map
    links.new(textures['normal'].outputs['Color'], normal.inputs['Color'])
    links.new(normal.outputs['Normal'], bsdf.inputs['Normal'])
    separate = nodes.new('ShaderNodeSeparateColor')
    links.new(textures['orm'].outputs['Color'], separate.inputs['Color'])
    links.new(separate.outputs['Green'], bsdf.inputs['Roughness'])
    links.new(separate.outputs['Blue'], bsdf.inputs['Metallic'])
    # This recognized exporter group exposes AO without multiplying it into
    # base colour or applying it to direct lighting in the Blender material.
    ao = nodes.new('ShaderNodeGroup'); ao.node_tree = _gltf_settings_group()
    links.new(separate.outputs['Red'], ao.inputs['Occlusion'])
    return material


def _calculate_tangents(mesh, uv_map, name):
    mesh.calc_loop_triangles()
    mesh.calc_tangents(uvmap=uv_map)
    invalid = [loop.index for loop in mesh.loops
               if not all(math.isfinite(value) for value in loop.tangent)
               or abs(loop.tangent.length - 1) > .001]
    if invalid:
        raise ValueError(f'{name}: {len(invalid)} loops have invalid Mikk tangents '
                         f'(first loop {invalid[0]}). Repair collapsed UVs or extremely thin '
                         'triangle corners before baking/export; no fallback basis was generated.')


def review_mesh_part(obj, material, uv_map='BakeUV'):
    """Export world-space Y-up review geometry with the baked tangent basis."""
    mesh = obj.data
    if mesh.uv_layers.get(uv_map) is None:
        raise ValueError(f'{obj.name}: review UV {uv_map!r} does not exist')
    _calculate_tangents(mesh, uv_map, obj.name)
    uv = mesh.uv_layers[uv_map].data
    matrix = obj.matrix_world
    direction = matrix.to_3x3()
    normal_matrix = direction.inverted().transposed()
    sign = -1 if direction.determinant() < 0 else 1
    result = dict(name=obj.name, material=material, p=[], n=[], uv=[], t=[])
    for tri in mesh.loop_triangles:
        for index in tri.loops:
            loop = mesh.loops[index]
            point = matrix @ mesh.vertices[loop.vertex_index].co
            normal = (normal_matrix @ loop.normal).normalized()
            tangent = direction @ loop.tangent
            tangent = (tangent - normal * tangent.dot(normal)).normalized()
            result['p'].extend(round(v, 6) for v in (point.x, point.z, -point.y))
            result['n'].extend(round(v, 6) for v in (normal.x, normal.z, -normal.y))
            result['t'].extend(round(v, 6) for v in (tangent.x, tangent.z, -tangent.y))
            result['t'].append(loop.bitangent_sign * sign)
            result['uv'].extend(round(v, 6) for v in uv[index].uv)
    return result


def export_baked_glb(objects, path, uv_map='BakeUV', **options):
    """Export temporary copies with destination UV as TEXCOORD_0.

    Source meshes keep their editable UV sets/materials/pivots. Component
    objects and included parent empties retain their hierarchy and transforms.
    Returns parsed glTF JSON so callers can check their exact material contract.
    """
    objects = list(objects)
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    selected, active = list(bpy.context.selected_objects), bpy.context.view_layer.objects.active
    collection = bpy.data.collections.new('Temporary atlas export')
    scene.collection.children.link(collection)
    copies, mesh_data = {}, []
    original_names = {}
    try:
        for original in objects:
            copy = original.copy()
            copies[original] = copy
            if original.type == 'MESH':
                copy.data = original.data.copy(); mesh_data.append(copy.data)
                target = copy.data.uv_layers.get(uv_map)
                if target is None:
                    raise ValueError(f'{original.name}: destination UV {uv_map!r} does not exist')
                for layer in list(copy.data.uv_layers):
                    if layer != target:
                        copy.data.uv_layers.remove(layer)
                copy.data.uv_layers.active_index = 0
                copy.data.uv_layers[0].active_render = True
                _calculate_tangents(copy.data, uv_map, original.name)
            collection.objects.link(copy)
        for original, copy in copies.items():
            copy.parent = copies.get(original.parent)
            copy.matrix_world = original.matrix_world.copy()
        # Export stable authored names without renaming objects in the scene.
        # The exporter honors glTF extras but uses Object.name for node names;
        # restore names in JSON separately if Blender added copy suffixes.
        original_names = {copy.name: original.name for original, copy in copies.items()}
        bpy.ops.object.select_all(action='DESELECT')
        for copy in copies.values():
            copy.select_set(True)
        bpy.context.view_layer.objects.active = next(iter(copies.values()), None)
        settings = dict(export_format='GLB', use_selection=True, use_active_scene=True,
                        export_yup=True, export_tangents=True)
        settings.update(options)
        bpy.ops.export_scene.gltf(filepath=str(path), **settings)
        gltf = read_glb_json(path)
        renamed = False
        for node in gltf.get('nodes', []):
            if node.get('name') in original_names:
                node['name'] = original_names[node['name']]; renamed = True
        if renamed:
            _replace_glb_json(path, gltf)
        return gltf
    finally:
        for copy in copies.values():
            bpy.data.objects.remove(copy, do_unlink=True)
        for mesh in mesh_data:
            if mesh.users == 0:
                bpy.data.meshes.remove(mesh)
        bpy.data.collections.remove(collection)
        for obj in selected:
            if obj.name in bpy.data.objects:
                obj.select_set(True)
        if active and active.name in bpy.data.objects:
            bpy.context.view_layer.objects.active = active


def read_glb_json(path):
    data = Path(path).read_bytes()
    if data[:4] != b'glTF' or int.from_bytes(data[4:8], 'little') != 2 or data[16:20] != b'JSON':
        raise ValueError(f'{path}: expected a glTF 2 binary with a JSON first chunk')
    size = int.from_bytes(data[12:16], 'little')
    return json.loads(data[20:20 + size])


def _replace_glb_json(path, gltf):
    data = Path(path).read_bytes()
    old_size = int.from_bytes(data[12:16], 'little')
    body = json.dumps(gltf, separators=(',', ':')).encode('utf8')
    body += b' ' * (-len(body) % 4)
    chunks = len(body).to_bytes(4, 'little') + b'JSON' + body + data[20 + old_size:]
    Path(path).write_bytes(b'glTF' + (2).to_bytes(4, 'little') + (12 + len(chunks)).to_bytes(4, 'little') + chunks)
