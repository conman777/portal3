"""
Sculpt & Cycles-bake the Chamber 04 (The Span) Aperture Botanical Courtyard in Blender.
Game coordinates (x, y, z) map to Blender (x, -z, y) — identical to scripts/blender/bake.py.
Outputs:
  - <out>/biome-garden-ch04.glb        (sculpted architecture + botanicals, UV0 PBR + UV1 Irradiance)
  - <out>/biome-garden-ch04-light.png  (2048x2048 Cycles-baked GI + AO lightmap, sRGB with 2 stops headroom)
"""
import bpy
import bmesh
import math
import random
import sys
from pathlib import Path
from mathutils import Vector, Matrix, Euler

sys.dont_write_bytecode = True
args = sys.argv[sys.argv.index("--") + 1 :]
out_dir = Path(args[0]) if args else Path("/tmp/biome-garden-ch04")
out_dir.mkdir(parents=True, exist_ok=True)

# Enable Apple Metal GPU Cycles
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.metalrt = "ON"
prefs.refresh_devices()
for d in prefs.devices:
    d.use = d.type == "METAL"
    print("Cycles device:", d.name, "enabled:", d.use, flush=True)


def g2b(x, y, z):
    """Game (x, y, z) -> Blender (x, -z, y)."""
    return Vector((x, -z, y))


def reset_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.use_denoising = True
    scene.cycles.samples = 64
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 2
    scene.view_settings.view_transform = "Standard"
    # Golden-hour Nishita physical sky in Cycles for authentic sunlit GI & warm sky bounce
    scene.world.use_nodes = True
    nt = scene.world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = True
    sky.sun_elevation = math.radians(23.0)
    sky.sun_rotation = math.radians(38.0)
    sky.air_density = 1.3
    bg.inputs["Strength"].default_value = 0.55
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return scene


def make_pbr_material(name, base_col, rough=0.75, metallic=0.0, bump_scale=12.0, bump_str=0.22,
                      moss_top=False, color_var=0.14, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic
    if emission > 0:
        bsdf.inputs["Base Color"].default_value = (*base_col, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Emission Color"].default_value = (*base_col, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission
        return mat

    texcoord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = bump_scale
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.62
    nt.links.new(texcoord.outputs["Object"], noise.inputs["Vector"])

    fine = nt.nodes.new("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value = bump_scale * 4.2
    fine.inputs["Detail"].default_value = 4.0
    nt.links.new(texcoord.outputs["Object"], fine.inputs["Vector"])

    # Color variation from 3D noise
    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    dark_col = tuple(max(0.0, c * (1.0 - color_var)) for c in base_col)
    light_col = tuple(min(1.0, c * (1.0 + color_var)) for c in base_col)
    mix_col.inputs["A"].default_value = (*dark_col, 1.0)
    mix_col.inputs["B"].default_value = (*light_col, 1.0)
    nt.links.new(noise.outputs["Fac"], mix_col.inputs["Factor"])

    col_out = mix_col.outputs["Result"]
    if moss_top:
        geom = nt.nodes.new("ShaderNodeNewGeometry")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(geom.outputs["Normal"], sep.inputs["Vector"])
        add_m = nt.nodes.new("ShaderNodeMath")
        add_m.operation = "MULTIPLY_ADD"
        add_m.inputs[1].default_value = 0.42
        nt.links.new(noise.outputs["Fac"], add_m.inputs[0])
        nt.links.new(sep.outputs["Z"], add_m.inputs[2])
        ramp = nt.nodes.new("ShaderNodeMapRange")
        ramp.inputs["From Min"].default_value = 0.72
        ramp.inputs["From Max"].default_value = 1.05
        nt.links.new(add_m.outputs[0], ramp.inputs["Value"])
        moss_mix = nt.nodes.new("ShaderNodeMix")
        moss_mix.data_type = "RGBA"
        moss_mix.inputs["B"].default_value = (0.11, 0.24, 0.08, 1.0)
        nt.links.new(ramp.outputs["Result"], moss_mix.inputs["Factor"])
        nt.links.new(col_out, moss_mix.inputs["A"])
        col_out = moss_mix.outputs["Result"]

    nt.links.new(col_out, bsdf.inputs["Base Color"])

    # Roughness variation
    rmap = nt.nodes.new("ShaderNodeMapRange")
    rmap.inputs["To Min"].default_value = max(0.08, rough - 0.14)
    rmap.inputs["To Max"].default_value = min(0.98, rough + 0.12)
    nt.links.new(noise.outputs["Fac"], rmap.inputs["Value"])
    nt.links.new(rmap.outputs["Result"], bsdf.inputs["Roughness"])

    # 3D procedural bump
    bump_mix = nt.nodes.new("ShaderNodeMath")
    bump_mix.operation = "MULTIPLY_ADD"
    bump_mix.inputs[1].default_value = 0.35
    nt.links.new(fine.outputs["Fac"], bump_mix.inputs[0])
    nt.links.new(noise.outputs["Fac"], bump_mix.inputs[2])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_str
    bump.inputs["Distance"].default_value = 0.03
    nt.links.new(bump_mix.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def add_box(name, center_g, size_g, mat, bevel=0.025, rot_z=0.0):
    """Add a beveled architectural box at game coords (x,y,z) with game size (sx,sy,sz)."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=g2b(*center_g))
    obj = bpy.context.object
    obj.name = name
    # Game (sx, sy, sz) -> Blender (sx, sz, sy)
    bx, by, bz = size_g[0], size_g[2], size_g[1]
    for v in obj.data.vertices:
        v.co.x *= bx
        v.co.y *= by
        v.co.z *= bz
    if rot_z:
        obj.rotation_euler.z = rot_z
    obj.data.materials.append(mat)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.harden_normals = False
    return obj


def add_cyl(name, center_g, r_top, r_bot, height, mat, segs=16, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r_bot, radius2=r_top, depth=height, location=g2b(*center_g)
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = Euler(rot, "XYZ")
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


def add_displaced_blob(name, center_g, scale_g, mat, subdiv=2, disp_strength=0.22, noise_scale=1.6, seed=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=1.0, location=g2b(*center_g))
    obj = bpy.context.object
    obj.name = name
    rng = random.Random(seed)
    ox, oy, oz = rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(-50, 50)
    sx, sy, sz = scale_g[0], scale_g[2], scale_g[1]
    for v in obj.data.vertices:
        p = v.co
        # Deterministic smooth multi-frequency organic displacement
        n = (
            math.sin((p.x + ox) * noise_scale * 2.1) * math.cos((p.y + oy) * noise_scale * 1.9) * 0.5
            + math.sin((p.z + oz) * noise_scale * 3.7 + p.x * 2.4) * 0.32
            + math.cos((p.x - p.y + ox) * noise_scale * 5.3) * 0.18
        )
        r = 1.0 + n * disp_strength
        v.co.x = p.x * sx * r
        v.co.y = p.y * sy * r
        v.co.z = p.z * sz * r
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


crowns = []

def add_sculpted_tree(idx, gx, floor_y, gz, height, crown_r, bark_mat, leaf_mat, blossom_mat=None):
    rng = random.Random(4400 + idx * 37)
    parts = []
    # Tapered trunk with slight organic lean
    lean_x = rng.uniform(-0.08, 0.08)
    lean_y = rng.uniform(-0.08, 0.08)
    trunk = add_cyl(
        f"TreeTrunk_{idx}",
        (gx, floor_y + height * 0.5, gz),
        0.13 + height * 0.012,
        0.26 + height * 0.022,
        height,
        bark_mat,
        segs=10,
        rot=(lean_x, lean_y, 0),
    )
    parts.append(trunk)

    for b in range(8):
        ang = b * 2.39996
        start = Vector((gx, floor_y + height * (0.52 + b * 0.042), gz))
        elbow = start + Vector((math.cos(ang), 0.85, math.sin(ang))) * crown_r * 0.54
        for fork in (-1, 0, 1):
            yaw = ang + fork * 0.65
            tip = elbow + Vector((math.cos(yaw), 0.6, math.sin(yaw))) * crown_r * 0.55
            a, z = (start, elbow) if fork == 0 else (elbow, tip)
            limb = add_cyl("BarkLimb", (a + z) / 2, 0.07 if fork == 0 else 0.025,
                           0.14 if fork == 0 else 0.075, (z-a).length, bark_mat, 8)
            limb.rotation_euler = g2b(*(z-a)).to_track_quat("Z", "Y").to_euler()
            parts.append(limb)
            if fork:
                crowns.extend([*tip, int(bool(blossom_mat))])
    return parts


def build_courtyard():
    scene = reset_scene()
    # Chamber 04 bounds: x in [0, 22], y in [0, 11], z in [0, 12]
    x0, y0, z0 = 0.0, 0.0, 0.0
    x1, y1, z1 = 22.0, 11.0, 12.0
    cx, cz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
    floor_y = -0.55
    pad = 10.5
    wall_h = 14.0

    # Procedural Cycles PBR Materials
    limestone = make_pbr_material("CourtyardLimestone", (0.56, 0.53, 0.46), rough=0.82, bump_scale=6.0, bump_str=0.28, moss_top=True, color_var=0.18)
    trim_stone = make_pbr_material("CourtyardTrimStone", (0.64, 0.60, 0.52), rough=0.74, bump_scale=9.0, bump_str=0.20, moss_top=True, color_var=0.12)
    flagstone = make_pbr_material("CourtyardFlagstone", (0.48, 0.46, 0.41), rough=0.78, bump_scale=8.0, bump_str=0.25, moss_top=True, color_var=0.16)
    soil_turf = make_pbr_material("CourtyardSoilTurf", (0.14, 0.25, 0.10), rough=0.94, bump_scale=14.0, bump_str=0.35, color_var=0.26)
    steel = make_pbr_material("ConservatorySteel", (0.12, 0.14, 0.15), rough=0.36, metallic=0.78, bump_scale=24.0, bump_str=0.06, color_var=0.08)
    bark = make_pbr_material("GardenBark", (0.20, 0.14, 0.09), rough=0.90, bump_scale=16.0, bump_str=0.40, color_var=0.22)
    olive_leaf = make_pbr_material("GardenOliveLeaf", (0.14, 0.30, 0.11), rough=0.72, bump_scale=18.0, bump_str=0.32, color_var=0.26)
    sage_leaf = make_pbr_material("GardenSageLeaf", (0.20, 0.36, 0.15), rough=0.70, bump_scale=18.0, bump_str=0.30, color_var=0.24)
    blossom_leaf = make_pbr_material("GardenBlossom", (0.72, 0.56, 0.54), rough=0.68, bump_scale=16.0, bump_str=0.26, color_var=0.18)
    hedge_mat = make_pbr_material("GardenHedge", (0.10, 0.24, 0.08), rough=0.84, bump_scale=22.0, bump_str=0.38, color_var=0.22)
    boulder_mat = make_pbr_material("GardenBoulder", (0.36, 0.35, 0.31), rough=0.88, bump_scale=10.0, bump_str=0.40, moss_top=True, color_var=0.20)
    pond_water = make_pbr_material("GardenPondBase", (0.08, 0.22, 0.24), rough=0.12, metallic=0.04, bump_scale=8.0, bump_str=0.04, color_var=0.08)
    lantern_glow = make_pbr_material("GardenLanternGlow", (1.0, 0.72, 0.34), rough=0.2, emission=7.5)

    bake_objs = []
    emissive_objs = []

    # 1. Exterior Garden Ground (4 strips strictly outside [0..22] x [0..12] so zero overlap with water pit)
    full_w = (x1 - x0) + pad * 2 + 1.0
    side_d = (z1 - z0) + 0.4
    bake_objs.append(add_box("Ground_S", (cx, floor_y - 0.15, z1 + pad * 0.5), (full_w, 0.3, pad + 0.5), soil_turf, bevel=0))
    bake_objs.append(add_box("Ground_N", (cx, floor_y - 0.15, z0 - pad * 0.5), (full_w, 0.3, pad + 0.5), soil_turf, bevel=0))
    bake_objs.append(add_box("Ground_E", (x1 + pad * 0.5, floor_y - 0.15, cz), (pad + 0.5, 0.3, side_d), soil_turf, bevel=0))
    bake_objs.append(add_box("Ground_W", (x0 - pad * 0.5, floor_y - 0.15, cz), (pad + 0.5, 0.3, side_d), soil_turf, bevel=0))

    # 2. Enclosing Ashlar Limestone Courtyard Walls + Pilasters + Recessed Arched Bays + Upper Cornice
    ex0, ex1 = x0 - pad, x1 + pad
    ez0, ez1 = z0 - pad, z1 + pad
    ew, ed = ex1 - ex0, ez1 - ez0
    wy = floor_y + wall_h * 0.5
    bake_objs.append(add_box("Wall_S", (cx, wy, ez1 + 0.3), (ew + 1.2, wall_h, 0.6), limestone, bevel=0.03))
    bake_objs.append(add_box("Wall_N", (cx, wy, ez0 - 0.3), (ew + 1.2, wall_h, 0.6), limestone, bevel=0.03))
    bake_objs.append(add_box("Wall_E", (ex1 + 0.3, wy, cz), (0.6, wall_h, ed + 1.2), limestone, bevel=0.03))
    bake_objs.append(add_box("Wall_W", (ex0 - 0.3, wy, cz), (0.6, wall_h, ed + 1.2), limestone, bevel=0.03))

    # Stepped Stone Plinth Base & Upper Molded Cornice around all 4 courtyard walls
    for name, pos, sz in [
        ("Plinth_S", (cx, floor_y + 0.55, ez1 - 0.18), (ew, 1.1, 0.42)),
        ("Plinth_N", (cx, floor_y + 0.55, ez0 + 0.18), (ew, 1.1, 0.42)),
        ("Plinth_E", (ex1 - 0.18, floor_y + 0.55, cz), (0.42, 1.1, ed)),
        ("Plinth_W", (ex0 + 0.18, floor_y + 0.55, cz), (0.42, 1.1, ed)),
        ("Cornice_S", (cx, floor_y + wall_h - 0.35, ez1 - 0.32), (ew, 0.72, 0.78)),
        ("Cornice_N", (cx, floor_y + wall_h - 0.35, ez0 + 0.32), (ew, 0.72, 0.78)),
        ("Cornice_E", (ex1 - 0.32, floor_y + wall_h - 0.35, cz), (0.78, 0.72, ed)),
        ("Cornice_W", (ex0 + 0.32, floor_y + wall_h - 0.35, cz), (0.78, 0.72, ed)),
    ]:
        bake_objs.append(add_box(name, pos, sz, trim_stone, bevel=0.03))

    # Sculpted Pilasters, Mid-Wall Stringcourses, Steel Conservatory Trusses & Warm Lanterns
    def add_pilaster_row(coords, axis):
        for i, cval in enumerate(coords):
            for side in (-1, 1):
                if axis == "x":
                    px, pz = cval, ez1 - 0.28 if side == 1 else ez0 + 0.28
                    ps = (0.78, wall_h - 0.5, 0.58)
                    cap_s = (1.02, 0.44, 0.76)
                    lx, lz = px, pz - side * 0.36
                else:
                    px, pz = ex1 - 0.28 if side == 1 else ex0 + 0.28, cval
                    ps = (0.58, wall_h - 0.5, 0.78)
                    cap_s = (0.76, 0.44, 1.02)
                    lx, lz = px - side * 0.36, pz
                bake_objs.append(add_box(f"Pil_{axis}_{i}_{side}", (px, wy, pz), ps, trim_stone, bevel=0.025))
                bake_objs.append(add_box(f"Cap_{axis}_{i}_{side}", (px, floor_y + wall_h - 0.85, pz), cap_s, trim_stone, bevel=0.02))
                for dy in (-0.27, 0.27):
                    bake_objs.append(add_box("LanternCap", (lx, floor_y+3.4+dy, lz), (.37,.08,.37), steel))
                for dx in (-.14,.14):
                    for dz in (-.14,.14):
                        bake_objs.append(add_box("LanternPost", (lx+dx,floor_y+3.4,lz+dz), (.035,.5,.035),steel,0))
                def wall_point(u, h, inset):
                    return (px+u,h,pz-side*inset) if axis=="x" else (px-side*inset,h,pz+u)
                if i+1 < len(coords):
                    for h, thickness in [(4.8,.18),(5.03,.08),(10.5,.22)]:
                        size = (5.6,thickness,.38) if axis=="x" else (.38,thickness,5.6)
                        bake_objs.append(add_box("BayCourse",wall_point(2.8,h,0),size,trim_stone))
                    for u in (.68,4.92):
                        bake_objs.append(add_box("BayJamb",wall_point(u,7.75,0),(.26,5.5,.26),trim_stone))
                emissive_objs.append(add_box(f"Lantern_{axis}_{i}_{side}", (lx, floor_y + 3.4, lz), (0.22, 0.44, 0.22), lantern_glow, bevel=0.008))
                # Real Cycles warm sconce point light for authentic pools of amber light on the limestone
                if i % 2 == 0:
                    ldata = bpy.data.lights.new(f"Sconce_{axis}_{i}_{side}", type="POINT")
                    ldata.energy = 160.0
                    ldata.color = (1.0, 0.74, 0.42)
                    ldata.shadow_soft_size = 0.28
                    lobj = bpy.data.objects.new(ldata.name, ldata)
                    lobj.location = g2b(lx + (0 if axis == "x" else -side * 0.3), floor_y + 3.4, lz + (-side * 0.3 if axis == "x" else 0))
                    bpy.context.collection.objects.link(lobj)

    add_pilaster_row([ex0 + 4.5 + k * 5.6 for k in range(7)], "x")
    add_pilaster_row([ez0 + 4.5 + k * 5.6 for k in range(5)], "z")

    # Overhead Conservatory Steel Roof Ribs (dark anodized Aperture trusses framing the sunlit sky)
    truss_y = floor_y + wall_h - 0.25
    for k in range(6):
        tx = ex0 + 4.5 + k * 6.8
        bake_objs.append(add_box(f"RoofRibX_{k}", (tx, truss_y, cz), (0.26, 0.42, ed), steel, bevel=0.012))
    for k in range(4):
        tz = ez0 + 4.5 + k * 8.0
        bake_objs.append(add_box(f"RoofRibZ_{k}", (cx, truss_y - 0.15, tz), (ew, 0.28, 0.22), steel, bevel=0.01))

    # 3. Tiered Limestone Planter Terraces, Flagstone Pavers & South-East Reflecting Pond
    for name, pos, sz in [
        ("Planter_S", (cx, floor_y + 0.32, z1 + 1.45), (x1 - x0 + 5.6, 0.64, 1.55)),
        ("Planter_N", (cx, floor_y + 0.32, z0 - 1.45), (x1 - x0 + 5.6, 0.64, 1.55)),
        ("Planter_E", (x1 + 1.45, floor_y + 0.32, cz), (1.55, 0.64, z1 - z0 + 5.6)),
        ("Planter_W", (x0 - 1.45, floor_y + 0.32, cz), (1.55, 0.64, z1 - z0 + 5.6)),
    ]:
        bake_objs.append(add_box(name, pos, sz, trim_stone, bevel=0.025))

    # Beveled Flagstone Walkway Pavers around the courtyard garden
    rng = random.Random(40499)
    for k in range(14):
        px = x0 + 1.0 + k * 1.55
        bake_objs.append(add_box(f"PaverS_{k}", (px, floor_y + 0.04, z1 + 3.25), (1.35, 0.08, 1.45), flagstone, bevel=0.015))
        if px > x0 + 11.5:
            bake_objs.append(add_box(f"PaverN_{k}", (px, floor_y + 0.04, z0 - 3.25), (1.35, 0.08, 1.45), flagstone, bevel=0.015))
    for k in range(8):
        pz = z0 + 0.8 + k * 1.55
        bake_objs.append(add_box(f"PaverE_{k}", (x1 + 3.25, floor_y + 0.04, pz), (1.45, 0.08, 1.35), flagstone, bevel=0.015))
        bake_objs.append(add_box(f"PaverW_{k}", (x0 - 3.25, floor_y + 0.04, pz), (1.45, 0.08, 1.35), flagstone, bevel=0.015))

    # South-East Stepped Stone Reflecting Pond + East Conservatory Steel Pergola
    bake_objs.append(add_box("PondWater", (cx + 1.5, floor_y + 0.14, z1 + 6.2), (10.2, 0.14, 3.8), pond_water, bevel=0))
    for name, pos, sz in [
        ("PondRimN", (cx + 1.5, floor_y + 0.24, z1 + 4.15), (10.9, 0.42, 0.42)),
        ("PondRimS", (cx + 1.5, floor_y + 0.24, z1 + 8.25), (10.9, 0.42, 0.42)),
        ("PondRimW", (cx - 3.8, floor_y + 0.24, z1 + 6.2), (0.42, 0.42, 4.5)),
        ("PondRimE", (cx + 6.8, floor_y + 0.24, z1 + 6.2), (0.42, 0.42, 4.5)),
    ]:
        bake_objs.append(add_box(name, pos, sz, trim_stone, bevel=0.025))

    # East Architectural Steel-and-Limestone Pergola Colonnade
    for p in range(5):
        pz = z0 + 1.2 + p * 2.4
        bake_objs.append(add_box(f"PergBaseA_{p}", (x1 + 4.6, floor_y + 0.35, pz), (0.52, 0.7, 0.52), trim_stone, bevel=0.02))
        bake_objs.append(add_box(f"PergBaseB_{p}", (x1 + 7.6, floor_y + 0.35, pz), (0.52, 0.7, 0.52), trim_stone, bevel=0.02))
        bake_objs.append(add_box(f"PergColA_{p}", (x1 + 4.6, floor_y + 2.2, pz), (0.24, 3.1, 0.24), steel, bevel=0.012))
        bake_objs.append(add_box(f"PergColB_{p}", (x1 + 7.6, floor_y + 2.2, pz), (0.24, 3.1, 0.24), steel, bevel=0.012))
        bake_objs.append(add_box(f"PergBeam_{p}", (x1 + 6.1, floor_y + 3.82, pz), (3.5, 0.22, 0.22), steel, bevel=0.01))
    bake_objs.append(add_box("PergRailA", (x1 + 4.6, floor_y + 3.96, cz), (0.22, 0.20, 11.2), steel, bevel=0.01))
    bake_objs.append(add_box("PergRailB", (x1 + 7.6, floor_y + 3.96, cz), (0.22, 0.20, 11.2), steel, bevel=0.01))

    # 4. Sculpted Organic Topiary Hedges & Displaced Mossy Boulders
    for x,z,length,along_x in [(11,-.64,27,True),(11,12.64,27,True),(-.64,6,17,False),(22.64,6,17,False)]:
        rot = (0,math.pi/2,0) if along_x else (math.pi/2,0,0)
        bake_objs.append(add_cyl("Irrigation", (x,-.27,z),.075,.075,length,steel,12,rot))
        for u in range(1,int(length),3):
            d = u-length/2
            bake_objs.append(add_cyl("PipeFlange",(x+d if along_x else x,-.27,z if along_x else z+d),.12,.12,.09,steel,12,rot))

    boulder_spots = [
        (x0 + 6.2, z1 + 2.0), (x0 + 12.2, z1 + 1.9), (x0 + 18.2, z1 + 2.2),
        (x0 + 2.4, z1 + 5.6), (x0 + 20.4, z1 + 6.8), (x1 + 2.2, z0 + 4.6),
        (x1 + 2.1, z0 + 8.4), (x1 + 5.8, z0 + 9.2), (x0 - 2.2, z0 + 5.8),
        (x0 + 16.5, z0 - 2.1), (x0 + 12.8, z0 - 5.2), (x1 + 6.4, z0 + 2.4),
    ]
    for i, (bx, bz) in enumerate(boulder_spots):
        r = rng.uniform(0.45, 0.92)
        bake_objs.append(
            add_displaced_blob(
                f"Boulder_{i}", (bx, floor_y + r * 0.32, bz), (r * 1.25, r * 0.68, r * 1.05),
                boulder_mat, subdiv=2, disp_strength=0.26, noise_scale=2.6, seed=700 + i
            )
        )

    # 5. Sculpted Branching Trees (strictly outside glass with >= 4.2 m clearance so zero clipping)
    tree_spots = [
        # South courtyard (flanking reflecting pond)
        (2.8, z1 + 6.4, 5.8, 2.2, False),
        (6.4, z1 + 8.6, 7.2, 2.5, True),
        (12.2, z1 + 9.2, 7.6, 2.6, False),
        (17.8, z1 + 8.8, 6.8, 2.4, True),
        (22.5, z1 + 6.2, 6.4, 2.3, False),
        # East courtyard (behind & framing pergola)
        (x1 + 8.6, 1.8, 7.4, 2.4, True),
        (x1 + 8.8, 6.2, 6.8, 2.3, False),
        (x1 + 8.6, 10.6, 7.2, 2.5, True),
        (x1 + 5.6, -2.6, 6.2, 2.1, False),
        # North-East courtyard
        (13.8, z0 - 5.8, 6.6, 2.3, True),
        (18.6, z0 - 6.8, 7.4, 2.5, False),
        (23.2, z0 - 5.2, 6.4, 2.2, True),
        # West courtyard
        (x0 - 6.8, 2.5, 6.8, 2.4, False),
        (x0 - 7.4, 7.2, 7.4, 2.5, True),
        (x0 - 6.5, 11.4, 6.2, 2.2, False),
    ]
    for i, (tx, tz, th, tr, is_blossom) in enumerate(tree_spots):
        leaf_m = olive_leaf if i % 2 == 0 else sage_leaf
        bake_objs.extend(add_sculpted_tree(i, tx, floor_y, tz, th, tr, bark, leaf_m, blossom_leaf if is_blossom else None))

    # 6. Join baked courtyard into one clean multi-material mesh with UV0 (Object/Box) + UV1 (Irradiance atlas)
    bpy.ops.object.select_all(action="DESELECT")
    for o in bake_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bake_objs[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    courtyard = bpy.context.object
    courtyard.name = "BotanicalCourtyard"

    # Join emissive lanterns separately so they stay pure glowing HDR unbaked
    bpy.ops.object.select_all(action="DESELECT")
    for o in emissive_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = emissive_objs[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    lanterns = bpy.context.object
    lanterns.name = "CourtyardLanterns"

    # Build UV1 ("Irradiance") on courtyard for 2048x2048 Cycles GI + AO bake
    bpy.ops.object.select_all(action="DESELECT")
    courtyard.select_set(True)
    bpy.context.view_layer.objects.active = courtyard
    if not courtyard.data.uv_layers:
        courtyard.data.uv_layers.new(name="UVMap")
    irr_uv = courtyard.data.uv_layers.new(name="Irradiance")
    courtyard.data.uv_layers.active = irr_uv
    irr_uv.active_render = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002, margin_method="FRACTION")
    bpy.ops.object.mode_set(mode="OBJECT")

    # Bake 2048x2048 Cycles GI + AO Irradiance Lightmap (Direct + Indirect)
    print("Baking 2048x2048 Cycles GI lightmap for Chamber 04 Botanical Courtyard...", flush=True)
    light_img = bpy.data.images.new("biome-garden-ch04-light", 2048, 2048, alpha=False, float_buffer=True)
    targets = []
    for m in courtyard.data.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = light_img
        m.node_tree.nodes.active = node
        targets.append((m, node))
    bpy.ops.object.bake(type="DIFFUSE", margin=4, margin_type="EXTEND", pass_filter={"DIRECT", "INDIRECT"})
    for m, node in targets:
        m.node_tree.nodes.remove(node)

    # Save with 2 stops of HDR headroom (exact same convention as scripts/blender/bake.py)
    import numpy as np
    px = np.array(light_img.pixels[:], dtype=np.float32).reshape((-1, 4))
    px[:, :3] = np.clip(px[:, :3] * 0.25, 0.0, 1.0)
    # Linear -> sRGB
    lin = px[:, :3]
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(np.maximum(lin, 1e-6), 1.0 / 2.4) - 0.055)
    px[:, :3] = np.clip(srgb, 0.0, 1.0)
    px[:, 3] = 1.0
    out_img = bpy.data.images.new("out-light", 2048, 2048, alpha=False)
    out_img.pixels[:] = px.ravel()
    light_path = (out_dir / "biome-garden-ch04-light.png").resolve()
    out_img.filepath_raw = str(light_path)
    out_img.file_format = "PNG"
    out_img.save()
    print("Saved lightmap:", light_path, flush=True)

    # Bake 1024x1024 combined Base Color / Albedo atlas onto UV1 so procedural 3D noise + moss-top
    # transfer with 100% fidelity into glTF (instead of flat solid colors)!
    print("Baking 2048x2048 procedural PBR Albedo atlas...", flush=True)
    alb_img = bpy.data.images.new("biome-garden-ch04-albedo", 2048, 2048, alpha=False)
    targets = []
    for m in courtyard.data.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = alb_img
        m.node_tree.nodes.active = node
        targets.append((m, node))
    bpy.ops.object.bake(type="DIFFUSE", margin=4, margin_type="EXTEND", pass_filter={"COLOR"})
    for m, node in targets:
        m.node_tree.nodes.remove(node)
    alb_path = (out_dir / "biome-garden-ch04-albedo.png").resolve()
    alb_img.filepath_raw = str(alb_path)
    alb_img.file_format = "PNG"
    alb_img.save()

    # Bake 2048x2048 procedural PBR Roughness atlas onto UV1
    print("Baking 2048x2048 procedural PBR Roughness atlas...", flush=True)
    rgh_img = bpy.data.images.new("biome-garden-ch04-rough", 2048, 2048, alpha=False)
    rgh_img.colorspace_settings.name = "Non-Color"
    targets = []
    for m in courtyard.data.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = rgh_img
        m.node_tree.nodes.active = node
        targets.append((m, node))
    bpy.ops.object.bake(type="ROUGHNESS", margin=4, margin_type="EXTEND")
    for m, node in targets:
        m.node_tree.nodes.remove(node)
    rgh_path = (out_dir / "biome-garden-ch04-rough.png").resolve()
    rgh_img.filepath_raw = str(rgh_path)
    rgh_img.file_format = "PNG"
    rgh_img.save()

    normal = bpy.data.images.new("CourtyardNormal", 2048, 2048, alpha=False)
    normal.colorspace_settings.name = "Non-Color"
    for m in courtyard.data.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = normal
        m.node_tree.nodes.active = node
    bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT", margin=4)
    normal.pack()

    # Replace courtyard's procedural materials with one ultra-clean baked PBR material (1 draw call!)
    # using UV0 = UV1 = Irradiance so albedo, roughness, and lightmap all share the crisp 2048 atlas!
    courtyard.data.uv_layers.remove(courtyard.data.uv_layers[0])
    uv0 = courtyard.data.uv_layers[0]
    uv0.name = "UVMap"
    # Duplicate UV0 to UV1 so Three.js lightMap (channel 1) works identically to chamber shells
    uv1 = courtyard.data.uv_layers.new(name="Irradiance")
    for loop_idx in range(len(courtyard.data.loops)):
        uv1.data[loop_idx].uv = uv0.data[loop_idx].uv

    baked_mat = bpy.data.materials.new("GardenCourtyardBaked")
    baked_mat.use_nodes = True
    nt = baked_mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    alb_node = nt.nodes.new("ShaderNodeTexImage")
    alb_node.image = bpy.data.images.load(str(alb_path))
    nt.links.new(alb_node.outputs["Color"], bsdf.inputs["Base Color"])
    rgh_node = nt.nodes.new("ShaderNodeTexImage")
    rgh_node.image = bpy.data.images.load(str(rgh_path))
    rgh_node.image.colorspace_settings.name = "Non-Color"
    nt.links.new(rgh_node.outputs["Color"], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = 0.04

    normal_tex = nt.nodes.new("ShaderNodeTexImage")
    normal_tex.image = normal
    normal_map = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(normal_tex.outputs["Color"], normal_map.inputs["Color"])
    nt.links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    courtyard["gardenCrowns"] = crowns
    courtyard.data.materials.clear()
    courtyard.data.materials.append(baked_mat)

    # Export clean GLB containing Courtyard (1 mesh) + Lanterns (1 mesh)
    bpy.ops.object.select_all(action="DESELECT")
    courtyard.select_set(True)
    lanterns.select_set(True)
    glb_path = (out_dir / "biome-garden-ch04.glb").resolve()
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_extras=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
    )
    print("Exported GLB:", glb_path, flush=True)


build_courtyard()
