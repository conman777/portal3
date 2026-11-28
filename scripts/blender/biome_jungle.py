"""Generate and bake Chamber 07 rainforest gorge."""
import json
import bpy
import bmesh
import math
import random
import sys
from pathlib import Path
from mathutils import Vector, Matrix, Euler

sys.dont_write_bytecode = True
args = sys.argv[sys.argv.index("--") + 1 :]
out_dir = Path(args[0]) if args else Path("/tmp/biome-jungle-ch07")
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


def build_jungle():
    scene = reset_scene()
    rng = random.Random(707)
    floor_y, pad, wall_h = -1.15, 13.5, 23.0
    rock = make_pbr_material("Wet basalt", (.13,.105,.085), rough=.92, bump_str=.62, moss_top=True)
    soil = make_pbr_material("Forest soil", (.075,.13,.052))
    steel = make_pbr_material("Anodized steel", (.075,.09,.095), metallic=.68, rough=.34)
    bark = make_pbr_material("Bark", (.13,.09,.065), bump_str=.42)
    lamps = [make_pbr_material("Grow light", col, emission=5) for col in [(0.18,.95,.9),(1,.64,.22)]]
    bake_objs, emissive_objs = [], []
    anchors = dict(branches=[], palms=[], vines=[])
    def box(name, center, size, mat):
        bake_objs.append(add_box(name, center, size, mat))
    def limb(a,b,r,s,mat,name):
        direction = g2b(*b)-g2b(*a)
        obj = add_cyl(name, tuple((u+v)/2 for u,v in zip(a,b)), s,r,direction.length,mat,12)
        obj.rotation_euler = direction.to_track_quat('Z','Y').to_euler()
        bake_objs.append(obj)
    for side in range(4):
        span = 53 if side<2 else 43
        def point(t,h,d):
            if side==0: return (13+t,h,-pad+d)
            if side==1: return (13+t,h,16+pad-d)
            if side==2: return (-pad+d,h,8+t)
            return (26+pad-d,h,8+t)
        def size(t,h,d):
            return (t,h,d) if side<2 else (d,h,t)
        box("Exterior soil",point(0,floor_y-.15,pad/2),size(span if side<2 else 16,.3,pad),soil)
        box("Basalt backing",point(0,floor_y+wall_h/2,-1),size(span,wall_h,2),rock)
        box("Service walkway",point(0,14,2.4),size(span,.25,1.3),steel)
        limb(point(-span/2,13,2.5),point(span/2,13,2.5),.18,.18,steel,"Irrigation")
        for i in range(7):
            t=span*((i+.5)/7-.5)
            for j in range(5):
                bake_objs.append(add_displaced_blob("Lava shelf",point(t+rng.uniform(-1,1),floor_y+2+j*4.6,.4),size(5.8,3.3,1.8),rock,2,.33,seed=i*17+j))
            box("Steel rib",point(t,10.4,2.4),size(.36,wall_h,.55),steel)
            anchors['vines'].append(point(t,19,2.7))
            limb(point(t-.09,13,2.5),point(t+.09,13,2.5),.29,.29,steel,"Flange")
            box("Lamp bracket",point(t,15.6,3.1),size(1.5,.14,1.5),steel)
            emissive_objs.append(add_box("Grow tube",point(t,15.4,3.7),size(1.35,.16,.18),lamps[i%2]))
            bpy.ops.object.light_add(type='POINT',location=g2b(*point(t,15.1,3.6)))
            light=bpy.context.object.data
            light.energy=500
            light.color=(.35,1,.9) if i%2==0 else (1,.63,.32)
            if side==0:
                box("Roof chord",point(t,21.8,21.5),size(.28,.42,43),steel)
                for k in range(6):
                    limb(point(t,21.8,k*7),point(t,23,(k+.5)*7),.11,.11,steel,"Truss web")
                    limb(point(t,23,(k+.5)*7),point(t,21.8,(k+1)*7),.11,.11,steel,"Truss web")
                box("Upper chord",point(t,23,21.5),size(.2,.22,43),steel)
            base=point(t,floor_y-.35,rng.uniform(4,8))
            x,y,z=base
            bake_objs.append(add_displaced_blob("Basalt boulder",point(t,floor_y+.25,9),size(2.1,1.55,1.6),rock,3,.28,seed=i+side*17))
            elbow=(x+.55,6+rng.random()*2,z-.45)
            tip=(x-.2,elbow[1]+4+rng.random()*4,z+.65)
            limb(base,elbow,.68,.43,bark,"Rainforest trunk")
            limb(elbow,tip,.44,.16,bark,"Leader")
            anchors['branches'].append(tip)
            for j in range(5):
                ang=j*math.tau/5+rng.random()*.6
                dx,dz=math.cos(ang),math.sin(ang)
                limb((x+1.6*dx,y,z+1.6*dz),(x+.12,y+2,z),.36,.26,bark,"Buttress")
                a=tuple(u+(v-u)*j/6 for u,v in zip(elbow,tip))
                b=(a[0]+2.2*dx,a[1]+.6,a[2]+2.2*dz)
                c=(b[0]+dx,b[1]+1.25,b[2]+dz)
                limb(a,b,.29,.17,bark,"Bough")
                limb(b,c,.17,.065,bark,"Twig")
                anchors['branches'].append(c)
            a=point(t+2,floor_y-.35,rng.uniform(7,10))
            verts, faces = [], []
            for row in range(41):
                t = row / 40
                center = (a[0]+1.575*t*t, a[1]+7.8*t, a[2]+.6*t)
                radius = (.26-.09*t)*(1+.014*math.sin(t*math.tau*10))
                for col in range(20):
                    angle = math.tau*col/20
                    verts.append(g2b(center[0]+radius*math.cos(angle), center[1],
                                     center[2]+radius*math.sin(angle)))
                    if row:
                        i = row*20+col
                        j = row*20+(col+1)%20
                        faces.append((i-20,i,j,j-20))
            mesh = bpy.data.meshes.new("Palm")
            mesh.from_pydata(verts, [], faces)
            obj = bpy.data.objects.new("Curved palm", mesh)
            bpy.context.collection.objects.link(obj)
            mesh.materials.append(bark)
            for face in mesh.polygons:
                face.use_smooth = True
            bake_objs.append(obj)
            anchors['palms'].append(center)
    (out_dir/'biome-jungle-ch07-foliage.json').write_text(json.dumps(anchors))
    # 6. Join baked courtyard into one clean multi-material mesh with UV0 (Object/Box) + UV1 (Irradiance atlas)
    bpy.ops.object.select_all(action="DESELECT")
    for o in bake_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bake_objs[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    courtyard = bpy.context.object
    courtyard.name = "RainforestGorge"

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
    mesh = courtyard.data
    uv = mesh.uv_layers[0]
    for face in mesh.polygons:
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        axes = [(1,2),(0,2),(0,1)][axis]
        for i in face.loop_indices:
            co = mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv = tuple(co[k]/1.25 for k in axes)
    irr_uv = courtyard.data.uv_layers.new(name="Irradiance")
    courtyard.data.uv_layers.active = irr_uv
    irr_uv.active_render = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002, margin_method="FRACTION")
    bpy.ops.object.mode_set(mode="OBJECT")

    # Spend atlas area on cliffs and trunks visible through the glass.
    irr_uv = mesh.uv_layers["Irradiance"]
    for face in mesh.polygons:
        material = courtyard.data.materials[face.material_index]
        scale = .48 if material == steel else (.72 if material == soil else 1.0)
        for i in face.loop_indices:
            irr_uv.data[i].uv *= scale
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.pack_islands(rotate=True, margin=.003, margin_method="FRACTION")
    bpy.ops.object.mode_set(mode="OBJECT")

    # Bake 2048x2048 Cycles GI + AO Irradiance Lightmap (Direct + Indirect)
    print("Baking 2048x2048 Cycles GI lightmap for Chamber 07 Rainforest Gorge...", flush=True)
    light_img = bpy.data.images.new("biome-jungle-ch07-light", 2048, 2048, alpha=False, float_buffer=True)
    targets = []
    for m in courtyard.data.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = light_img
        m.node_tree.nodes.active = node
        targets.append((m, node))
    bpy.ops.object.bake(type="DIFFUSE", margin=6, margin_type="EXTEND", pass_filter={"DIRECT", "INDIRECT"})
    for m, node in targets:
        m.node_tree.nodes.remove(node)

    # Save with 2 stops of HDR headroom (exact same convention as scripts/blender/bake.py)
    import numpy as np
    px = np.array(light_img.pixels[:], dtype=np.float32).reshape((-1, 4))
    # Filter in scene-linear space, retaining contact shadows and chart edges.
    rgb = px[:,:3].reshape(2048,2048,3)
    for radius in (1, 2):
        total = rgb.copy()
        weights = np.ones_like(rgb[:,:,:1])
        for dy, dx in ((0,1),(0,-1),(1,0),(-1,0)):
            neighbor = np.roll(rgb,(radius*dy,radius*dx),axis=(0,1))
            delta = np.abs(rgb-neighbor).mean(axis=2,keepdims=True)
            weight = np.exp(-delta/(.035+.15*rgb.mean(axis=2,keepdims=True)))
            total += weight*neighbor
            weights += weight
        rgb[:] = total/weights
    px[:, :3] = np.clip(px[:, :3] * 0.25, 0.0, 1.0)
    # Linear -> sRGB
    lin = px[:, :3]
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(np.maximum(lin, 1e-6), 1.0 / 2.4) - 0.055)
    px[:, :3] = np.clip(srgb, 0.0, 1.0)
    px[:, 3] = 1.0
    out_img = bpy.data.images.new("out-light", 2048, 2048, alpha=False)
    out_img.pixels[:] = px.ravel()
    light_path = (out_dir / "biome-jungle-ch07-light.png").resolve()
    out_img.filepath_raw = str(light_path)
    out_img.file_format = "PNG"
    out_img.save()
    print("Saved lightmap:", light_path, flush=True)

    courtyard.data.uv_layers.active_index = 0
    courtyard.data.uv_layers[0].active_render = True
    # Spectral synthesis gives periodic height fields, including their derivatives.
    frequencies = np.fft.fftfreq(1024)
    fx, fy = frequencies[None, :], frequencies[:, None]
    generator = np.random.default_rng(707)
    for mat, color, rough, stretch, relief in [
        (rock, (.075,.088,.059), .92, 1.4, .92),
        (bark, (.13,.09,.065), .91, .09, 1.7),
        (soil, (.065,.083,.032), .95, 1, 1.5),
        (steel, (.075,.09,.095), .38, .055, .45),
    ]:
        def grain(scale):
            spectrum = np.fft.fft2(generator.standard_normal((1024,1024)))
            kernel = np.exp(-((fx/scale)**2+(fy/(scale*stretch))**2))
            field = np.fft.ifft2(spectrum*kernel).real
            return (field-field.mean())/field.std()
        broad, middle, fine = (grain(k) for k in (.007,.05,.32))
        height = broad*3 + middle + fine*.28
        tone = np.clip(.72 + .18*broad + .14*middle + .08*fine,.19,1.9)
        rgb = tone[:,:,None]*np.array(color)
        if mat == rock:
            rgb[:,:,1] *= 1+.24*np.maximum(broad,0)
        dx = np.roll(height,1,1)-np.roll(height,-1,1)
        dy = np.roll(height,1,0)-np.roll(height,-1,0)
        normal = np.stack([dx*relief,dy*relief,np.ones_like(dx)],axis=-1)
        normal /= np.linalg.norm(normal,axis=-1,keepdims=True)
        tree = mat.node_tree
        tree.nodes.clear()
        shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
        shader.inputs["Metallic"].default_value = .68 if mat == steel else 0
        tree.links.new(shader.outputs[0], tree.nodes.new("ShaderNodeOutputMaterial").inputs[0])
        for name, values in [("Base Color",1.055*np.maximum(rgb,0)**(1/2.4)-.055),
                             ("Roughness",np.clip(rough+.035*middle,.12,.99)[:,:,None]),
                             ("Normal",normal*.5+.5)]:
            img = bpy.data.images.new(mat.name+" "+name,1024,1024,alpha=False)
            if name != "Base Color":
                img.colorspace_settings.name = "Non-Color"
            pixels = np.ones((1024,1024,4),dtype=np.float32)
            pixels[:,:,:3] = values
            img.pixels.foreach_set(pixels.ravel())
            img.pack()
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = img
            signal = node.outputs["Color"]
            if name == "Normal":
                bump = tree.nodes.new("ShaderNodeNormalMap")
                tree.links.new(signal,bump.inputs["Color"])
                signal = bump.outputs[0]
            tree.links.new(signal,shader.inputs[name])

    # Export clean GLB containing Courtyard (1 mesh) + Lanterns (1 mesh)
    bpy.ops.object.select_all(action="DESELECT")
    courtyard.select_set(True)
    lanterns.select_set(True)
    glb_path = (out_dir / "biome-jungle-ch07.glb").resolve()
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


build_jungle()
