"""Build in Blender metres. Game coordinates (x,y,z) become Blender (x,-z,y)."""

import bpy
import numpy as np
import json
import math
import sys
from pathlib import Path
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
args = sys.argv[sys.argv.index("--") + 1 :]
layout = json.loads(Path(args[0]).read_text())
out = Path(args[0]).parent
out.mkdir(parents=True, exist_ok=True)
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.metalrt = "ON"
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
    print("Cycles device", device.name, "enabled", device.use, flush=True)
assert any(d.use for d in prefs.devices), "Metal GPU unavailable"


def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.use_denoising = True
    scene.cycles.samples = 192
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 5
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.09
    scene.view_settings.view_transform = "Standard"
    return scene


def material(name, color, rough=0.5, metallic=0, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    for key, value in [
        ("Base Color", (*color, 1)),
        ("Metallic", metallic),
        ("Roughness", rough),
        ("Emission Color", (*color, 1)),
        ("Emission Strength", emission),
    ]:
        p.inputs[key].default_value = value
    return m


def finish(obj, name, mat, bevel=0):
    obj.name = name
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Machined radius", "BEVEL")
        mod.width, mod.segments = bevel, 3
        mod.harden_normals = True
        obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return obj


def box(name, p, dims, mat, bevel=0.015):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p)
    obj = bpy.context.object
    for v in obj.data.vertices:
        for i in range(3):
            v.co[i] *= dims[i]
    # Each planar face spans one tile, including the narrow end faces.
    uv = obj.data.uv_layers.active.data
    for face in obj.data.polygons:
        axes = sorted(range(3), key=lambda i: abs(face.normal[i]))[:2]
        for loop in face.loop_indices:
            pos = obj.data.vertices[obj.data.loops[loop].vertex_index].co
            uv[loop].uv = tuple(pos[i] / dims[i] + 0.5 for i in axes)
    return finish(obj, name, mat, bevel)


def cyl(name, p, radius, depth, mat, count=48, bevel=0.005, axis=(0, 0, 1)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=count, radius=radius, depth=depth, location=p
    )
    o = bpy.context.object
    o.rotation_euler = Vector(axis).to_track_quat("Z", "Y").to_euler()
    for face in o.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return finish(o, name, mat, bevel)


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def merge(objects, name, origin=(0, 0, 0)):
    select(objects)
    bpy.ops.object.convert(target="MESH")
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = bpy.context.object
    bpy.context.scene.cursor.location = origin
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.name = name
    return obj


def atlas(objects, second=False):
    select(objects)
    for obj in objects:
        uv = obj.data.uv_layers
        if second:
            uv.new(name="Irradiance")
        uv.active_index = len(uv) - 1
        uv.active.active_render = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(72), island_margin=0.0015, margin_method="FRACTION"
    )
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(objects, name, size, kind, margin=3):
    image = bpy.data.images.new(
        name,
        size,
        size,
        alpha=False,
        float_buffer=kind == "DIFFUSE" and "light" in name,
    )
    if kind in {"AO", "NORMAL", "ROUGHNESS", "EMIT"}:
        image.colorspace_settings.name = "Non-Color"
    materials = {m for o in objects for m in o.data.materials}
    targets = []
    for m in materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        m.node_tree.nodes.active = node
        targets.append((m, node))
    select(objects)
    print("Baking", name, flush=True)
    bpy.ops.object.bake(
        type=kind,
        margin=margin,
        margin_type="EXTEND",
        pass_filter={"DIRECT", "INDIRECT"} if "light" in name else {"COLOR"},
    )
    for m, node in targets:
        m.node_tree.nodes.remove(node)
    return image


def direction_atlas(meshes, name):
    """First angular moment of visible area lights. Length stores directionality."""
    from functools import lru_cache
    scene = bpy.context.scene
    graph = bpy.context.evaluated_depsgraph_get()
    lamps = [(o.location.copy(), o.rotation_euler.to_matrix() @ Vector((0, 0, -1)),
              o.data.energy, Vector(o.data.color)) for o in scene.objects if o.type == "LIGHT"]

    def sample(p, n=None):
        moment, rgb, total = Vector((0, 0, 0)), Vector((.11, .12, .14)), 12.
        for pos, axis, power, tint in lamps:
            delta = pos - p
            dist = max(.01, delta.length)
            direction = delta / dist
            weight = power * max(0, -axis.dot(direction)) / (2 + dist*dist)
            if n is not None:
                weight *= max(0, n.dot(direction))
            if weight < .01 or scene.ray_cast(graph, p + direction*.025, direction, distance=max(.01,dist-.06))[0]:
                continue
            total += weight
            moment += direction * weight
            rgb += tint * (weight*.018)
        return moment / total, rgb

    @lru_cache(maxsize=65536)
    def at_vertex(key, normal):
        n = Vector(normal)
        v, _ = sample(Vector(key) + n*.024, n)
        return (.5+.5*v.x, .5+.5*v.z, .5-.5*v.y, 1)

    mat = material("Angular moment", (0, 0, 0))
    tree = mat.node_tree
    emit = tree.nodes.new("ShaderNodeEmission")
    col = tree.nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Incoming"
    tree.links.new(col.outputs[0], emit.inputs[0])
    tree.links.new(emit.outputs[0], tree.nodes["Material Output"].inputs[0])
    originals = []
    for obj in meshes:
        mesh = obj.data
        attr = mesh.color_attributes.new(name="Incoming", type="FLOAT_COLOR", domain="CORNER")
        for face in mesh.polygons:
            for i in face.loop_indices:
                p = obj.matrix_world @ mesh.vertices[mesh.loops[i].vertex_index].co
                attr.data[i].color = at_vertex(tuple(round(x,2) for x in p), tuple(round(x,2) for x in face.normal))
        originals.append(list(mesh.materials))
        for slot in obj.material_slots:
            slot.material = mat
    image = bake(meshes, name+"-direction", 1024, "EMIT", 4)
    image.file_format = "PNG"
    image.filepath_raw = str(out / (name+"-direction.png"))
    image.save()
    for obj, slots in zip(meshes, originals):
        for i, orig in enumerate(slots):
            obj.material_slots[i].material = orig
        obj.data.color_attributes.remove(obj.data.color_attributes["Incoming"])
    probes = []
    lo, hi = (Vector(layout["room"][bound]) for bound in ("min", "max"))
    span = hi-lo
    for x in (lo.x + span.x*t for t in (.08,.25,.50,.75,.92)):
        for z in (lo.z + span.z*t for t in (.08,.45,.86)):
            for y in (lo.y + span.y*t for t in (.11,.34,.66,.89)):
                _, rgb = sample(Vector((x,-z,y)))
                probes.append([x,y,z,*[round(c,4) for c in rgb]])
    (out / (name+"-samples.json")).write_text(json.dumps(probes))


def denoise_lightmap(image, ao):
    """Edge-aware filtering operates on scene-linear irradiance before PNG encoding."""
    size = image.size[0]
    rgba = np.empty((size, size, 4), np.float32)
    coverage = np.empty_like(rgba)
    image.pixels.foreach_get(rgba.ravel())
    ao.pixels.foreach_get(coverage.ravel())
    rgb = rgba[:, :, :3]
    for radius in [1, 2]:
        total = rgb.copy()
        weights = np.ones((size, size, 1), np.float32)
        for dy, dx in [
            (0, 1),
            (0, -1),
            (1, 0),
            (-1, 0),
            (1, 1),
            (-1, 1),
            (1, -1),
            (-1, -1),
        ]:
            neighbor = np.roll(rgb, (radius * dy, radius * dx), axis=(0, 1))
            distance = np.mean(np.abs(rgb - neighbor), axis=2, keepdims=True)
            weight = np.exp(
                -distance / (0.035 + 0.15 * np.mean(rgb, axis=2, keepdims=True))
            )
            total += neighbor * weight
            weights += weight
        rgb[:] = total / weights
    rgb *= 0.78 + 0.22 * coverage[:, :, :1]
    image.pixels.foreach_set(rgba.ravel())


def export(objects, filename):
    select(objects)
    bpy.ops.export_scene.gltf(
        filepath=str(out / (filename + ".glb")),
        use_selection=True,
        export_texcoords=True,
        export_yup=True,
        export_extras=True,
    )


def area(name, p, watts, size, tint, normal=(0, 0, -1)):
    light = bpy.data.lights.new(name, "AREA")
    light.energy, light.color, light.shape = watts, tint, "RECTANGLE"
    light.size, light.size_y = size
    o = bpy.data.objects.new(name, light)
    bpy.context.collection.objects.link(o)
    o.location = p
    o.rotation_euler = Vector(normal).to_track_quat("-Z", "Y").to_euler()
    return o


if len(args) == 1 or "materials" in args:
    from surfaces import bake_surfaces

    bake_surfaces(sys.modules[__name__])

if len(args) == 1 or "shell" in args or "probes" in args:
    from shell import chamber

    chamber(sys.modules[__name__])
if len(args) == 1 or "heroes" in args:
    from heroes import build

    build(sys.modules[__name__])

if "faith-plate" in args:
    from heroes import build
    build(sys.modules[__name__], ["faith-plate"])

if "fixtures" in args and "heroes" not in args:
    from heroes import build, FIXTURES
    build(sys.modules[__name__], FIXTURES)

if "fizzler-pylon" in args and "heroes" not in args and "fixtures" not in args:
    from heroes import build
    build(sys.modules[__name__], ["fizzler-pylon"])

if "advanced" in args:
    from heroes import build, ADVANCED
    build(sys.modules[__name__], ADVANCED)

if "funnel-emitter" in args and "heroes" not in args and "fixtures" not in args:
    from heroes import build
    build(sys.modules[__name__], ["funnel-emitter"])

if len(args) == 1 or "avatar" in args:
    from avatar import build_avatar
    build_avatar(sys.modules[__name__])
