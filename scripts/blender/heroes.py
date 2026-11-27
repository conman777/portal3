from itertools import product
import math
import bpy
import numpy as np
from mathutils import Vector

TAU = 2 * math.pi


def portal_device(b):
    """Pressure vessel along +Y. All dimensions and socket locations are in metres."""
    graphite = b.material("Gunmetal", (0.023, 0.030, 0.034), 0.34, 0.68)
    seal = b.material("Fluoroelastomer", (0.012, 0.016, 0.018), 0.57, 0.12)
    metal = b.material("Turned titanium", (0.26, 0.30, 0.32), 0.30, 0.86)
    chrome = b.material("Piston chrome", (0.48, 0.54, 0.55), 0.18, 0.93)
    pearl = b.material("Pearl", (0.839, 0.839, 0.776), 0.25, 0.085)
    pearl.node_tree.nodes["Principled BSDF"].inputs["Coat Weight"].default_value = 0.52
    lens = b.material("Plasma", (0.019, 0.485, 1), 0.19, 0.22, 1.4)
    quartz = b.material("Quartz", (0.89, 0.95, 0.96), 0.06)
    quartz.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.24
    field = b.material("Plasma field", (0.01, 0.28, 0.6), 0.3)
    braid = b.material("Woven shield", (0.068, 0.082, 0.084), 0.46, 0.58)
    parts, origins = {}, {}

    def surface(name, vertices, faces, mat, smooth=True):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        for poly in mesh.polygons:
            poly.use_smooth = smooth
        parts.setdefault(name, []).append(b.finish(obj, name, mat))
        return obj

    def turn(name, profile, mat, n=36, squash=1):
        # Each profile includes the lip, bevel and return bore where appropriate.
        vertices = [
            (r * math.cos(a * TAU / n), y, squash * r * math.sin(a * TAU / n))
            for y, r in profile
            for a in range(n)
        ]
        faces = [
            (i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n)
            for i in range(len(profile) - 1)
            for j in range(n)
        ]
        return surface(name, vertices, faces, mat)

    def cylinder(name, a, c, radius, mat, sides=16):
        a, c = Vector(a), Vector(c)
        obj = b.cyl(name, (a + c) / 2, radius, (c - a).length, mat, sides, 0, c - a)
        parts.setdefault(name, []).append(obj)
        return obj

    shell = [
        (-0.155, 0.089),
        (-0.151, 0.100),
        (-0.137, 0.112),
        (-0.112, 0.122),
        (-0.078, 0.128),
        (-0.037, 0.130),
        (0.009, 0.128),
        (0.040, 0.125),
        (0.072, 0.119),
        (0.108, 0.110),
        (0.143, 0.097),
        (0.171, 0.084),
        (0.191, 0.071),
        (0.195, 0.067),
    ]
    ys, rs = zip(*shell)

    def radius(y):
        return float(np.interp(y, ys, rs))

    def shell_point(y, a, inset=0):
        r = radius(y) + inset
        return (r * math.cos(a), y, 0.89 * r * math.sin(a))

    # The inset pressure liner is visible through both intersecting panel cuts.
    turn(
        "PressureLiner", [(y, r - 0.006) for y, r in shell], graphite, n=28, squash=0.89
    )
    for upper, (a0, a1) in enumerate(
        [(0.025, math.pi - 0.025), (math.pi + 0.027, TAU - 0.027)]
    ):
        for fore in [False, True]:
            stations = (
                [y for y in ys if y < 0.04] + [0.0381]
                if not fore
                else [0.0419] + [y for y in ys if y > 0.04]
            )
            verts, faces = [], []
            # Outer panel, chamfered end lips, and the dark-backed parting line.
            rows = (
                [(stations[0], -0.004), (stations[0], -0.0014)]
                + [(y, 0) for y in stations]
                + [(stations[-1], -0.0014), (stations[-1], -0.004)]
            )
            for i, (y, depth) in enumerate(rows):
                for j in range(27):
                    t = j / 26
                    a = a0 + (a1 - a0) * t + 0.09 * math.cos(y * 9)
                    # Swept part line drops away from the crown on each flank.
                    sweep = 0.013 * math.cos(2 * a) * max(0, 1 - abs(y - 0.04) / 0.082)
                    inset = depth + (-0.002 if j in (0, 26) else 0)
                    verts.append(shell_point(y + sweep, a, inset))
                    if i and j:
                        k = i * 27 + j
                        faces.append((k - 28, k - 1, k, k - 27))
            surface(
                ("Crown" if upper == 0 else "Belly") + ("Fore" if fore else "Aft"),
                verts,
                faces,
                pearl,
            )

    turn(
        "Grip",
        [
            (-0.155, 0.0001),
            (-0.155, 0.052),
            (-0.192, 0.052),
            (-0.198, 0.055),
            (-0.198, 0.075),
            (-0.195, 0.081),
            (-0.177, 0.082),
            (-0.173, 0.078),
            (-0.168, 0.085),
            (-0.159, 0.086),
            (-0.156, 0.092),
            (-0.148, 0.093),
        ],
        graphite,
        n=28,
        squash=0.89,
    )
    for y in [-0.191, -0.184, -0.177]:
        turn(
            "Grip",
            [(y - 0.001, 0.081), (y, 0.084), (y + 0.002, 0.084), (y + 0.003, 0.081)],
            seal,
            n=24,
            squash=0.89,
        )
    turn(
        "RearCollar",
        [
            (0.18, 0.061),
            (0.19, 0.070),
            (0.199, 0.071),
            (0.202, 0.068),
            (0.209, 0.068),
            (0.211, 0.072),
            (0.220, 0.072),
            (0.225, 0.062),
            (0.225, 0.050),
        ],
        metal,
    )
    turn(
        "GlassTube",
        [(0.216, 0.056), (0.22, 0.058), (0.373, 0.058), (0.377, 0.056)],
        quartz,
        64,
    )
    turn("Spine", [(0.21, 0.020), (0.385, 0.020)], graphite)
    for y in [0.23, 0.245, 0.26, 0.275, 0.29, 0.305, 0.32, 0.335, 0.35, 0.365]:
        turn(
            "Spine",
            [(y, 0.020), (y + 0.001, 0.026), (y + 0.003, 0.026), (y + 0.004, 0.020)],
            metal,
            20,
        )
    turn(
        "PlasmaCore",
        [
            (0.222, 0.031),
            (0.232, 0.041),
            (0.254, 0.040),
            (0.341, 0.040),
            (0.358, 0.041),
            (0.373, 0.031),
        ],
        field,
        48,
    )
    turn(
        "FrontCollar",
        [
            (0.366, 0.051),
            (0.368, 0.067),
            (0.373, 0.074),
            (0.383, 0.075),
            (0.385, 0.071),
            (0.393, 0.071),
            (0.396, 0.075),
            (0.404, 0.074),
            (0.409, 0.065),
        ],
        metal,
    )
    turn(
        "Nozzle",
        [
            (0.403, 0.065),
            (0.414, 0.066),
            (0.425, 0.062),
            (0.428, 0.057),
            (0.437, 0.056),
            (0.440, 0.058),
            (0.462, 0.049),
            (0.468, 0.045),
            (0.468, 0.036),
            (0.455, 0.032),
        ],
        graphite,
    )
    turn(
        "MuzzleLip",
        [
            (0.441, 0.057),
            (0.444, 0.059),
            (0.462, 0.052),
            (0.468, 0.048),
            (0.469, 0.044),
            (0.469, 0.038),
            (0.467, 0.035),
            (0.46, 0.034),
        ],
        metal,
    )
    turn(
        "Aperture",
        [
            (0.458, 0.035),
            (0.461, 0.035),
            (0.462, 0.033),
            (0.462, 0.028),
            (0.455, 0.027),
        ],
        lens,
    )
    turn("Bore", [(0.447, 0.0001), (0.447, 0.026), (0.456, 0.028)], seal)

    # A shallow, conformal jewel with a black enamel gasket and a polished bezel.
    def oval(name, cy, radii, layers, mat):
        verts, faces = [], []
        for i, (scale, lift) in enumerate(layers):
            for j in range(40):
                a = j * TAU / 40
                y = cy + radii[1] * scale * math.sin(a)
                x = -0.013 + radii[0] * scale * math.cos(a)
                z = 0.89 * math.sqrt(radius(y) ** 2 - x * x) + lift
                verts.append((x, y, z))
                if i:
                    k = (i - 1) * 40 + j
                    nxt = (i - 1) * 40 + (j + 1) % 40
                    faces.append((k, nxt, nxt + 40, k + 40))
        surface(name, verts, faces, mat)

    oval(
        "JewelSeat",
        -0.017,
        (0.027, 0.043),
        [(1, -0.001), (1, 0.0015), (0.94, 0.004), (0.75, 0.004), (0.71, 0.002)],
        graphite,
    )
    oval(
        "JewelLens",
        -0.017,
        (0.027, 0.043),
        [(0.75, 0.003), (0.68, 0.005), (0.51, 0.0068), (0.01, 0.008)],
        lens,
    )

    # Inlaid shutter emblem follows the ceramic surface on the camera-facing shoulder.
    def emblem(u, v):
        y = -0.082 + v
        return shell_point(y, 2.34 + u / radius(y), 0.00045)

    for j in range(8):
        a = j * TAU / 8
        pts = [
            emblem(r * math.cos(a + d), r * math.sin(a + d))
            for r, d in [(0.017, 0), (0.017, 0.68), (0.0075, 1.33), (0.0075, 0.77)]
        ]
        surface("MakerMark", pts, [(3, 2, 1, 0)], graphite, False)

    # Braided lower-left power lead, with crossed strands over a rubber jacket.
    def wire(name, points, r, mat, sides):
        verts, faces = [], []
        for i, p in enumerate(points):
            axial = (
                points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]
            ).normalized()
            u = axial.cross(Vector((1, 0, 0))).normalized()
            v = u.cross(axial)
            for j in range(sides):
                a = j * TAU / sides
                verts.append(p + r * (u * math.cos(a) + v * math.sin(a)))
                if i:
                    k = (i - 1) * sides + j
                    nxt = (i - 1) * sides + (j + 1) % sides
                    faces.append((k, k + sides, nxt + sides, nxt))
        surface(name, verts, faces, mat)

    def lead(t):
        s = math.sin(math.pi * t)
        return Vector(
            (
                -0.124 + 0.068 * t - 0.063 * s,
                -0.075 + 0.288 * t,
                -0.012 - 0.014 * t - 0.008 * s,
            )
        )

    points = [lead(i / 60) for i in range(61)]
    wire("PowerLead", points, 0.0087, seal, 10)
    for sign in [-1, 1]:
        for j in range(3):
            strand = []
            for i, p in enumerate(points):
                t = i / 60
                axial = (lead(t + 0.0001) - lead(t - 0.0001)).normalized()
                u = axial.cross(Vector((0, 0, 1))).normalized()
                a = sign * t * TAU * 9 + j * TAU / 3
                strand.append(
                    p + 0.0085 * (u * math.cos(a) + axial.cross(u) * math.sin(a))
                )
            wire("PowerLead", strand, 0.00135, braid, 3)
    for t in [0, 0.96]:
        cylinder("Ferrules", lead(t), lead(t + 0.045), 0.014, metal, 12)
    tips = []
    for i in range(3):
        angle = 2.63 + i * TAU / 3
        radial = Vector((math.cos(angle), 0, math.sin(angle)))
        tangent = Vector((-math.sin(angle), 0, math.cos(angle)))

        def point(y, r):
            return Vector((0, y, 0)) + r * radial

        base, elbow, toe = point(0.389, 0.071), point(0.466, 0.128), point(0.605, 0.078)
        g = f"Claw_{i}"
        origins[g] = base

        # Forged cheek plates taper at the toe. Thickness is measured across the pin.
        def blade(outline, width):
            verts = [
                point(y, r) + tangent * s * width for s in [-1, 1] for y, r in outline
            ]
            n = len(outline)
            faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
            faces += [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
            obj = surface(
                g, verts, [tuple(reversed(face)) for face in faces], graphite, False
            )
            mod = obj.modifiers.new("Ground edges", "BEVEL")
            mod.width, mod.segments = 0.0022, 2
            obj.modifiers.new("Forging normals", "WEIGHTED_NORMAL")

        blade(
            [
                (0.379, 0.072),
                (0.393, 0.062),
                (0.437, 0.098),
                (0.467, 0.116),
                (0.475, 0.132),
                (0.460, 0.142),
                (0.423, 0.120),
            ],
            0.012,
        )
        blade(
            [
                (0.455, 0.127),
                (0.471, 0.117),
                (0.528, 0.112),
                (0.598, 0.077),
                (0.606, 0.079),
                (0.553, 0.116),
                (0.493, 0.138),
                (0.463, 0.14),
            ],
            0.0085,
        )
        for p, r in [(base, 0.018), (elbow, 0.014)]:
            cylinder(g, p - tangent * 0.016, p + tangent * 0.016, r, metal, 20)
            for sign in [-1, 1]:
                cylinder(
                    g,
                    p + tangent * sign * 0.016,
                    p + tangent * sign * 0.0178,
                    r * 0.62,
                    graphite,
                    12,
                )
                cylinder(
                    g,
                    p + tangent * sign * 0.0178,
                    p + tangent * sign * 0.0186,
                    r * 0.30,
                    chrome,
                    6,
                )
        a = point(0.400, 0.086) + tangent * 0.014
        c = point(0.490, 0.117) + tangent * 0.014
        cylinder(g, a, a.lerp(c, 0.57), 0.0055, metal)
        cylinder(g, a.lerp(c, 0.54), c, 0.003, chrome)
        socket = point(0.588, 0.087)
        cylinder(g, socket, toe, 0.0066, graphite, 12)
        end = toe + (toe - socket).normalized() * 0.010
        cylinder(g, toe, end, 0.0066, lens, 12)
        tips.append(end)
    objects = [
        b.merge(items, name, origins.get(name, (0, 0, 0)))
        for name, items in parts.items()
    ]
    bake_meshes(b, objects, "portal-gun", bpy.context.scene)
    for i, tip in enumerate(tips):
        claw = next(o for o in objects if o.name == f"Claw_{i}")
        socket = bpy.data.objects.new(f"PlasmaTip_{i}", None)
        bpy.context.collection.objects.link(socket)
        socket.parent = claw
        socket.location = claw.matrix_world.inverted() @ tip
        objects.append(socket)
    mouth = bpy.data.objects.new("MuzzleSocket", None)
    bpy.context.collection.objects.link(mouth)
    mouth.location = (0, 0.462, 0)
    objects.append(mouth)
    b.export(objects, "portal-gun")


def bake_meshes(b, objects, asset, scene):
    # Include custom lofts which start without UV layers.
    for o in objects:
        if not o.data.uv_layers:
            o.data.uv_layers.new()
    b.atlas(objects)
    bake_finish(b, objects, asset, scene)


ADVANCED = ("laser-relay", "pedestal")
FIXTURES = (*ADVANCED, "funnel-emitter", "fizzler-pylon", "cctv", "dropper", "bridge-emitter", "laser-emitter", "laser-socket")


def build(b, assets=("cube", "prism-cube", "button", "portal-gun", "faith-plate", *FIXTURES)):
    for asset in assets:
        scene = b.reset()
        if asset == "portal-gun":
            portal_device(b)
            continue
        steel = b.material("Titanium", (0.23, 0.28, 0.30), 0.34, 0.72)
        black = b.material("Graphite", (0.045, 0.057, 0.063), 0.40, 0.55)
        ivory = b.material("Ceramic", (0.77, 0.80, 0.76), 0.29, 0.16)
        red = b.material("Vermilion", (0.62, 0.042, 0.023), 0.46, 0.15)
        core = b.material("Plasma", (0.02, 0.53, 0.92), 0.22, 0.12, 2)
        groups = {}
        pivots = {}

        def add(o, group):
            groups.setdefault(group, []).append(o)
            return o

        def box(p, size, mat, bevel=0.01, g="Body"):
            return add(b.box(g, p, size, mat, bevel), g)

        def disk(p, r, h, mat, g="Body", axis=(0, 0, 1), n=48, bevel=0.002):
            return add(b.cyl(g, p, r, h, mat, n, bevel, axis), g)

        def ring(p, r, t, mat, g="Body", axis=(0, 0, 1), segments=64):
            bpy.ops.mesh.primitive_torus_add(
                location=p,
                major_segments=segments,
                minor_segments=8,
                major_radius=r,
                minor_radius=t,
            )
            o = bpy.context.object
            o.rotation_euler = Vector(axis).to_track_quat("Z", "Y").to_euler()
            for f in o.data.polygons:
                f.use_smooth = True
            return add(b.finish(o, g, mat), g)

        def skin(name, verts, faces, mat, bevel):
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(verts, [], faces)
            mesh.update()
            o = bpy.data.objects.new(name, mesh)
            bpy.context.collection.objects.link(o)
            add(b.finish(o, name, mat, bevel), name)
            return o

        def cut(part, cutter):
            b.select([part])
            mod = part.modifiers.new("Pocket", "BOOLEAN")
            mod.object = cutter
            bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
            bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.data.objects.remove(cutter, do_unlink=True)

        def turned(profile, mat, g="Body", ceiling=False, squash=1, center=(0, 0, 0)):
            """Lathed profile, with an optional return bore. Forward points into the room."""
            n = 48
            verts = []
            for depth, radius in profile:
                for j in range(n):
                    x = radius * math.cos(j * TAU / n)
                    y = radius * math.sin(j * TAU / n)
                    point = (x, -y, -depth) if ceiling else (x, -depth, squash*y)
                    verts.append(tuple(a+b for a,b in zip(point,center)))
            faces = [(i*n+j, i*n+(j+1)%n, (i+1)*n+(j+1)%n, (i+1)*n+j)
                     for i in range(len(profile)-1) for j in range(n)]
            obj = skin(g, verts, faces, mat, 0)
            for poly in obj.data.polygons:
                poly.use_smooth = True

        if asset in ADVANCED:
            relay = asset == "laser-relay"
            for z, radius, depth, mat in [
                (.035,.31,.07,black), (.082,.294,.032,steel), (.13,.24,.085,ivory)
            ]:
                disk((0,0,z), radius, depth, mat, bevel=.012)
            for i in range(8):
                a = TAU*i/8
                disk((.267*math.cos(a),.267*math.sin(a),.102),.013,.009,black,n=6)
            if relay:
                glass = b.material("Quartz sleeve", (.49,.83,.90), .11, .25)
                glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .23
                disk((0,0,.52),.225,.68,glass,n=8,bevel=.016)
                for z in (.19,.84):
                    disk((0,0,z),.25,.078,black,n=12,bevel=.012)
                    ring((0,0,z+.031),.23,.014,steel)
                for i in range(4):
                    a = TAU*i/4 + math.pi/4
                    disk((.225*math.cos(a),.225*math.sin(a),.515),.012,.60,steel,n=8)
                pivots["Crystal"] = (0,0,.51)
                verts = [(0,0,.25),(0,0,.77)] + [(.124*math.cos(i*TAU/5),.124*math.sin(i*TAU/5),.49) for i in range(5)]
                faces = [(0,2+(i+1)%5,2+i) for i in range(5)] + [(1,2+i,2+(i+1)%5) for i in range(5)]
                skin("Crystal",verts,faces,core,.004)
                ring((0,0,.31),.18,.014,core,"Status")
                for i in range(3):
                    a = TAU*i/3
                    disk((.18*math.cos(a),.18*math.sin(a),.327),.025,.018,core,"Status",n=6)
                disk((0,0,.906),.215,.06,steel,n=12,bevel=.018)
                disk((0,0,.941),.168,.032,black,n=12,bevel=.012)
            else:
                disk((0,0,.49),.112,.67,steel,bevel=.015)
                for z in (.22,.25,.72,.75):
                    ring((0,0,z),.115,.012,black)
                axis = Vector((0,-.32,.95)).normalized()
                hub = Vector((0,0,.86))
                disk(hub,.255,.13,ivory,axis=axis,bevel=.022)
                disk(hub+axis*.075,.232,.048,black,axis=axis,bevel=.014)
                dome = b.material("Amber dome", (.84,.055,.012), .19,.21,.48)
                right = Vector((1,0,0))
                tangent = axis.cross(right)

                def on_face(a, radius, depth):
                    return hub + axis*depth + (right*math.cos(a)+tangent*math.sin(a))*radius

                # Shallow convex lens, spun around the tilted face normal.
                verts = [hub+axis*.174]
                faces = []
                for row in range(1,7):
                    tilt = row*math.pi/12
                    for i in range(32):
                        verts.append(on_face(i*TAU/32, .158*math.sin(tilt), .104+.07*math.cos(tilt)))
                        k, nxt = 1+(row-1)*32+i, 1+(row-1)*32+(i+1)%32
                        faces.append((0,k,nxt) if row==1 else (k-32,k,nxt,nxt-32))
                lens = skin("Body", verts, faces, dome, 0)
                for face in lens.data.polygons:
                    face.use_smooth = True
                for i in range(12):
                    angles = [TAU*(i+.08+j*.84/6)/12 for j in range(7)]
                    arc = [on_face(a,r,.105) for a in angles for r in (.184,.215)]
                    skin("Tick%02d"%i,arc,[(j,j+1,j+3,j+2) for j in range(0,12,2)],core,0)
        elif asset == "fizzler-pylon":
            # 1.5 m stackable cartridge. Local +Z in game faces the curtain.
            box((0,-0.048,0), (0.38,0.10,1.50), steel, 0.025)
            box((0,-0.12,0), (0.33,0.14,1.47), black, 0.04)
            for side in (-1, 1):
                shoulder = box((side*0.135,-0.16,0), (0.113,0.19,1.37), ivory, 0.05)
                shoulder.rotation_euler.z = side*0.13
            for z in (-0.48, 0, 0.48):
                center = (0,-0.15,z)
                turned([(0,0.133),(0.075,0.138),(0.11,0.11),(0.114,0.081),
                        (0.085,0.062)], steel, center=center)
                disk((0,-0.243,z), 0.068, 0.016, core, axis=(0,-1,0))
            for z in (-0.25,0.25):
                for dz in (-0.046,0,0.046):
                    box((0,-0.198,z+dz),(0.15,0.037,0.019),steel,0.008)
        elif asset == "cctv":
            axis = (0,-1,0)
            box((0,-0.035,0), (0.31,0.07,0.36), black, 0.033)
            for x,z in product([-0.105,0.105], [-0.135,0.135]):
                disk((x,-0.074,z), 0.017, 0.012, steel, axis=axis, n=6)
            arm = box((0,-0.23,0.025),(0.085,0.41,0.10),ivory,0.032)
            arm.rotation_euler.x = -0.17
            disk((0,-0.413,0.045),0.095,0.137,black,axis=(1,0,0))
            disk((0,-0.435,-0.054),0.061,0.17,steel)
            pivot = (0,-0.445,-0.18)
            pivots["CameraHead"] = pivot
            def head(profile, mat):
                turned(profile, mat, "CameraHead", squash=0.83, center=pivot)
            head([(-0.19,0.003),(-0.18,0.086),(-0.15,0.144),(-0.10,0.179),
                  (-0.03,0.191),(0.01,0.192)], ivory)
            head([(0.009,0.188),(0.023,0.189)],black)
            head([(0.022,0.192),(0.095,0.189),(0.16,0.178),(0.211,0.151),
                  (0.221,0.135),(0.217,0.12),(0.192,0.115)],ivory)
            head([(0.189,0.119),(0.202,0.117),(0.206,0.092),(0.195,0.078),
                  (0.177,0.068)],black)
            lens = b.material("Smoked optical glass",(0.016,0.046,0.061),0.07,0.44)
            head([(0.178,0.07),(0.19,0.058),(0.195,0.032),(0.197,0.001)],lens)
            tally = b.material("Live tally",(1,0.006,0.009),0.22,0.12,4)
            disk((0.113,-0.653,-0.16),0.018,0.012,tally,"CameraHead",axis)
        elif asset == "dropper":
            glass = b.material("Borosilicate sleeve",(0.52,0.84,0.88),0.09,0.12)
            glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.23
            turned([(0,0.93),(0.035,0.96),(0.105,0.96),(0.14,0.86),(0.16,0.78),
                    (0.16,0.68),(0,0.68)], ivory, ceiling=True)
            turned([(0.13,0.76),(0.17,0.78),(0.90,0.78),(0.94,0.75)], glass, "Glass", True)
            for depth in (0.18,0.33,0.48,0.63,0.78,0.91):
                ring((0,0,-depth),0.779,0.014,steel if depth in (0.18,0.91) else glass)
            turned([(0.87,0.79),(0.91,0.84),(1.03,0.84),(1.07,0.79),
                    (1.07,0.68),(0.94,0.67),(0.87,0.70)], black, ceiling=True)
            ring((0,0,-1.045),0.81,0.021,core,"Status")
            for j in range(8):
                a=j*TAU/8
                x,y=math.cos(a),math.sin(a)
                petal = f"Petal_{j}"
                pivots[petal] = (0.69*x,0.69*y,-0.54)
                jaw=box((0.665*x,0.665*y,-0.71),(0.135,0.21,0.40),steel,0.045,petal)
                jaw.rotation_euler=(0,0.25,a)
                disk((0.69*x,0.69*y,-0.54),0.068,0.26,black,"Body",(-y,x,0),24)
                disk((0.892*x,0.892*y,-0.127),0.033,0.025,steel,n=6)
        elif asset in ("laser-emitter","laser-socket"):
            live = b.material("Thermal optic",(0.98,0.012,0.028),0.21,0.22,2.6)
            turned([(-0.19,0.34),(-0.16,0.36),(-0.124,0.36),(-0.11,0.31),
                    (-0.056,0.31),(-0.04,0.30)],black)
            for depth in (-0.117,-0.088,-0.059):
                turned([(depth,0.297),(depth+0.001,0.34),(depth+0.016,0.34),
                        (depth+0.018,0.297)],steel)
            turned([(-0.051,0.30),(-0.035,0.315),(-0.005,0.314),(0.012,0.289),
                    (0.014,0.219),(-0.032,0.194),(-0.045,0.162)],ivory)
            turned([(-0.045,0.198),(-0.031,0.172),(-0.033,0.15),(-0.06,0.138),
                    (-0.056,0.108)],black)
            turned([(-0.058,0.139),(-0.048,0.102),(-0.045,0.001)],live if asset=="laser-emitter" else black)
            if asset == "laser-emitter":
                # A retaining spider bridges the insulated optic to its machined collar.
                for i in range(3):
                    angle = i * TAU / 3
                    finger = box((0.161*math.cos(angle),0.023,0.161*math.sin(angle)),
                                 (0.092,0.027,0.024),steel,0.009)
                    finger.rotation_euler.y = -angle
            else:
                for i in range(6):
                    angle = i * TAU / 6
                    vane = box((0.094*math.cos(angle),0.041,0.094*math.sin(angle)),
                               (0.095,0.015,0.037),steel,0.006)
                    vane.rotation_euler.y = -angle-0.51
            ring((0,-0.015,0),0.231,0.009,live,"Status",(0,-1,0))
            for j in range(8):
                a=j*TAU/8
                disk((0.271*math.cos(a),-0.014,0.271*math.sin(a)),0.017,0.016,black,axis=(0,-1,0),n=6)
        elif asset == "bridge-emitter":
            box((0,0.065,0),(2.60,0.15,0.52),black,0.063)
            box((0,0.0,0),(2.46,0.13,0.32),steel,0.043)
            box((0,-0.06,0),(2.29,0.07,0.22),black,0.026)
            box((0,-0.099,0),(2.20,0.023,0.116),core,0.011)
            # Racetrack bezel with an exposed electroluminescent gasket around the outlet.
            for g, y, outer, inner, mat in [("Body",-0.080,0.119,0.087,steel),
                                            ("Status",-0.091,0.087,0.075,core)]:
                verts = []
                for depth,r in [(y+0.017,outer),(y,outer-0.003),(y,inner),(y+0.017,inner)]:
                    for sign in [1,-1]:
                        for j in range(13):
                            a = (j/12-0.5)*math.pi + (math.pi if sign < 0 else 0)
                            verts.append((sign*1.055+r*math.cos(a),depth,r*math.sin(a)))
                faces = [(i*26+j,i*26+(j+1)%26,(i+1)*26+(j+1)%26,(i+1)*26+j)
                         for i in range(3) for j in range(26)]
                skin(g, verts, faces, mat, 0)
            for sign in [-1,1]:
                for j in range(12):
                    box(((j-5.5)*0.177,0.04,sign*0.201),(0.064,0.19,0.067),steel,0.013)
                box((sign*1.208,-0.028,0),(0.151,0.19,0.44),ivory,0.052)
                for z in [-0.14,0.14]:
                    disk((sign*1.208,-0.125,z),0.026,0.016,black,axis=(0,-1,0),n=6)
        elif asset == "cube":
            half = 0.85 / 2
            box((0, 0, 0), (0.73,) * 3, black, 0.082)
            coat = b.material("Composite insert", (0.25, 0.29, 0.30), 0.47, 0.36)
            axes = [Vector([float(i == j) for i in range(3)]) for j in range(3)]
            for number, signs in enumerate(product([-1, 1], repeat=3)):
                group = f"Guard_{number}"
                side = 0.319
                center = Vector(signs) * (half - side / 2)
                guard = box(center, (side,) * 3, ivory, 0.041, group)
                # Cut the already-rounded blank so the new pockets keep crisp lips.
                b.select([guard])
                bpy.ops.object.convert(target="MESH")
                for axis, basis in enumerate(axes):
                    n = basis * signs[axis]
                    cut(
                        guard,
                        b.cyl("Inner scallop", n * 0.31, 0.246, 0.45, black, 48, 0, n),
                    )
                    socket = Vector(
                        [signs[i] * (half if i == axis else 0.305) for i in range(3)]
                    )
                    cut(
                        guard,
                        b.cyl("Fastener recess", socket, 0.023, 0.014, black, 24, 0, n),
                    )
                    disk(socket - n * 0.006, 0.018, 0.004, steel, group, n, 12, 0.0008)
                    disk(socket - n * 0.0038, 0.009, 0.0007, black, group, n, 6, 0.0002)
                lip = guard.modifiers.new("Pocket lip", "BEVEL")
                lip.width, lip.segments = 0.003, 2
                guard.modifiers.new("Face normals", "WEIGHTED_NORMAL")
            for axis in range(3):
                for sign in [-1, 1]:
                    n = Vector([sign if i == axis else 0 for i in range(3)])
                    u = axes[(axis + 1) % 3]
                    v = n.cross(u)

                    def face(x, y, z):
                        return u * x + v * y + n * z

                    for direction in [u, -u, v, -v]:
                        dimensions = [
                            0.12 if abs(direction[i]) > 0.5 else 0.058 for i in range(3)
                        ]
                        dimensions[axis] = 0.020
                        box(n * 0.364 + direction * 0.282, dimensions, coat, 0.007)
                    disk(n * 0.361, 0.233, 0.038, black, axis=n)
                    disk(n * 0.378, 0.207, 0.022, steel, axis=n)
                    ring(n * 0.393, 0.184, 0.008, core, axis=n)
                    disk(n * 0.394, 0.166, 0.018, ivory, axis=n)
                    for i in range(8):
                        theta = i * TAU / 8
                        blade = [
                            (r * math.cos(a), r * math.sin(a))
                            for r, a in [
                                (0.131, 0),
                                (0.131, 0.72),
                                (0.060, 1.40),
                                (0.060, 0.75),
                            ]
                        ]
                        verts = [
                            face(
                                x * math.cos(theta) - y * math.sin(theta),
                                x * math.sin(theta) + y * math.cos(theta),
                                z,
                            )
                            for z in [0.400, 0.407]
                            for x, y in blade
                        ]
                        skin(
                            "Body",
                            verts,
                            [
                                (3, 2, 1, 0),
                                (4, 5, 6, 7),
                                (0, 1, 5, 4),
                                (1, 2, 6, 5),
                                (2, 3, 7, 6),
                                (3, 0, 4, 7),
                            ],
                            black,
                            0.002,
                        )
        elif asset == "prism-cube":
            glass = b.material("Optical quartz", (0.54, 0.86, 0.94), 0.105, 0.23)
            glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.23
            crystal = b.material("Ruby crystal", (0.94, 0.12, 0.22), 0.16, 0.35, 0.45)
            crystal.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.85
            for signs in product([-1, 1], repeat=3):
                box(tuple(s * 0.315 for s in signs), (0.22,)*3, ivory, 0.049)
            for axis in range(3):
                u, v = (axis+1)%3, (axis+2)%3
                for a, c in product([-1, 1], repeat=2):
                    p, dims = [0.0]*3, [0.09]*3
                    p[u], p[v], dims[axis] = 0.32*a, 0.32*c, 0.64
                    box(p, dims, black, 0.018)
                for sign in [-1, 1]:
                    n = Vector([sign if j == axis else 0 for j in range(3)])
                    ring(n*0.33, 0.257, 0.037, steel, axis=n, segments=36)
                    ring(n*0.349, 0.222, 0.012, black, axis=n, segments=24)
                    disk(n*0.334, 0.224, 0.012, glass, axis=n, n=32, bevel=0)
                    for a,c in product([-1,1], repeat=2):
                        p = n*0.328
                        p[u],p[v] = a*0.228,c*0.228
                        lug = box(p,(0.115,)*3,steel,0.019)
            stone = disk((0,0,0), 0.225, 0.32, crystal, n=3, bevel=0.014)
            stone.rotation_euler = (0.85,0.22,0.45)
            for sign in [-1,1]:
                arrow = box((sign*0.044,-0.185,0.37),(0.025,0.14,0.016), ivory,0.006)
                arrow.rotation_euler.z = -sign*0.65
        elif asset == "funnel-emitter":
            # Axially machined pressure casing and recessed induction throat (+Z in glTF).
            turned([(-.08,.88),(-.06,1.15),(.02,1.20),(.19,1.17),(.26,1.10),
                    (.26,.97),(.13,.91),(.06,.68),(.03,.36)], black)
            for depth, radius, gauge, mat in [(.22,1.12,.045,steel),(.09,.89,.032,steel),
                                                (.055,.57,.045,core),(.045,.38,.025,core)]:
                ring((0,-depth,0),radius,gauge,mat,"Status" if mat == core else "Body",axis=(0,-1,0))
            disk((0,-.014,0),.55,.06,black,axis=(0,-1,0))
            for i in range(6):
                a = i * TAU / 6
                vane = box((.78*math.sin(a),-.14,.78*math.cos(a)),(.18,.16,.42),steel,.04)
                vane.rotation_euler.y = a+.46
            for i in range(24):
                a = i*TAU/24
                disk((1.04*math.sin(a),-.265,1.04*math.cos(a)),.026,.015,steel,axis=(0,-1,0),n=6)
        elif asset == "faith-plate":
            # +X is downrange. The heel rises around a transverse nose hinge.
            box((0, 0, 0.045), (2.4, 1.65, 0.09), black, 0.045)
            pivots["Catapult"] = (0.91, 0, 0.155)
            for sign in (-1, 1):
                box((0, sign*0.755, 0.086), (2.34, 0.12, 0.116), ivory, 0.035)
                box((-0.06, sign*0.755, 0.148), (1.52, 0.039, 0.012), core, 0.005)
                for x in (-1.04, 1.04):
                    disk((x, sign*0.755, 0.146), 0.036, 0.012, black, n=8)
                disk((-0.42, sign*0.51, 0.112), 0.07, 0.73, black, axis=(1,0,0))
                disk((0.11, sign*0.51, 0.112), 0.043, 0.46, steel, axis=(1,0,0))
                for i in range(8):
                    ring((-0.73+i*0.083, sign*0.51, 0.112), 0.073, 0.014, steel, axis=(1,0,0), segments=16)
            disk((0.91, 0, 0.155), 0.092, 1.39, steel, axis=(0,1,0))
            box((-0.06, 0, 0.153), (1.95,1.21,0.08), steel, 0.032, "Catapult")
            box((-0.08, 0, 0.196), (1.76,1.06,0.014), black, 0.009, "Catapult")
            amber = b.material("Warning amber", (1.0, 0.42, 0.035), 0.28, 0.12, 1.6)
            for i, x in enumerate((-0.65,-0.22,0.21,0.60)):
                for sign in (-1, 1):
                    rib = box((x,sign*0.225,0.209),(0.092,0.516,0.014),
                              amber if i==3 else core,0.006,"Catapult")
                    rib.rotation_euler.z = sign*0.49
        elif asset == "button":
            r = 0.9
            for rad, z, h, mat, n in [
                (r, 0.038, 0.076, black, 16),
                (r * 0.965, 0.072, 0.045, steel, 16),
                (r * 0.84, 0.094, 0.047, black, 64),
            ]:
                layer = disk((0, 0, z), rad, h, mat, n=n, bevel=0.012)
                if mat == steel:
                    vent_ring = layer
            ring((0, 0, 0.109), r * 0.82, 0.015, core, "Status")
            disk((0, 0, 0.115), r * 0.78, 0.09, red, "Plunger", bevel=0.022)
            pivots["Plunger"] = (0, 0, 0.115)
            for rad in [0.41, 0.46, 0.51, 0.68]:
                ring(
                    (0, 0, 0.159),
                    r * rad,
                    0.003,
                    red if rad < 0.5 else black,
                    "Plunger",
                )
            for i in range(32):
                a = i * TAU / 32
                p = (math.sin(a) * r * 0.9, math.cos(a) * r * 0.9, 0.095)
                if i % 4 == 0:
                    disk(p, 0.022, 0.005, black, n=6)
                else:
                    cutter = b.box("Vent pocket", p, (0.026, 0.076, 0.035), black, 0)
                    cutter.rotation_euler.z = -a
                    cut(vent_ring, cutter)
        objects = [
            b.merge(parts, name, pivots.get(name, (0, 0, 0)))
            for name, parts in groups.items()
        ]
        if asset in ("cube", "prism-cube"):
            # Collapse coplanar and low-curvature vertices before unwrapping.
            for obj in objects:
                b.select([obj])
                simplify = obj.modifiers.new("Game silhouette", "DECIMATE")
                simplify.ratio = 0.164 if asset == "cube" else 0.56
                simplify.use_collapse_triangulate = True
                bpy.ops.object.modifier_apply(modifier=simplify.name)
            half = 0.425
            corners = [o.matrix_world @ Vector(c) for o in objects for c in o.bound_box]
            for axis in range(3):
                assert abs(max(p[axis] for p in corners) - half) < 0.00005
                assert abs(min(p[axis] for p in corners) + half) < 0.00005
        bake_meshes(b, objects, asset, scene)
        b.export(objects, asset)


def bake_finish(b, objects, name, scene):
    mats = {m for o in objects for m in o.data.materials}
    # Object-space grain supplies submillimetre detail independent of atlas orientation.
    for m in mats:
        nt = m.node_tree
        p = nt.nodes["Principled BSDF"]
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 160
        tex = nt.nodes.new("ShaderNodeTexCoord")
        coords = tex.outputs["Object"]
        if m.name == "Turned titanium":
            # Lathe marks run circumferentially on the front and rear collars.
            stretch = nt.nodes.new("ShaderNodeVectorMath")
            stretch.operation = "MULTIPLY"
            stretch.inputs[1].default_value = (0.22, 4.5, 0.22)
            nt.links.new(coords, stretch.inputs[0])
            coords = stretch.outputs[0]
            polish = nt.nodes.new("ShaderNodeMapRange")
            polish.inputs["To Min"].default_value = 0.23
            polish.inputs["To Max"].default_value = 0.37
            nt.links.new(noise.outputs["Fac"], polish.inputs[0])
            nt.links.new(polish.outputs[0], p.inputs["Roughness"])
        nt.links.new(coords, noise.inputs["Vector"])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = 0.0005
        bump.inputs["Strength"].default_value = 0.065 if m.name == "Pearl" else 0.22
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs[0], p.inputs["Normal"])
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        rgb = p.inputs["Base Color"].default_value[:3]
        for e, f in zip(ramp.color_ramp.elements, [0.84, 1.06]):
            e.color = (*[c * f for c in rgb], 1)
        nt.links.new(noise.outputs["Fac"], ramp.inputs[0])
        em = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(ramp.outputs[0], em.inputs[0])
        nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs[0])
    scene.cycles.samples = 24
    size = 1024
    color = b.bake(objects, name + "-color", size, "EMIT")
    for m in mats:
        nt = m.node_tree
        nt.links.new(
            nt.nodes["Principled BSDF"].outputs[0],
            nt.nodes["Material Output"].inputs[0],
        )
    normal = b.bake(objects, name + "-normal", size, "NORMAL")
    rough = b.bake(objects, name + "-rough", size, "ROUGHNESS")
    ao = b.bake(objects, name + "-occlusion", size, "AO")

    def channel(img):
        buf = np.empty(size * size * 4, np.float32)
        img.pixels.foreach_get(buf)
        return buf.reshape(-1, 4)[:, 0]

    # glTF ORM: constant metallic factor stays on each material.
    orm = bpy.data.images.new(name + "-orm", size, size, alpha=False)
    orm.colorspace_settings.name = "Non-Color"
    pixels = np.ones((size * size, 4), np.float32)
    pixels[:, 0], pixels[:, 1] = channel(ao), channel(rough)
    orm.pixels.foreach_set(pixels.ravel())
    for img in [color, normal, orm]:
        img.pack()
    for m in mats:
        nt = m.node_tree
        p = nt.nodes["Principled BSDF"]

        def image_node(img):
            node = nt.nodes.new("ShaderNodeTexImage")
            node.image = img
            return node.outputs["Color"]

        nt.links.new(image_node(color), p.inputs["Base Color"])
        node = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(image_node(normal), node.inputs["Color"])
        nt.links.new(node.outputs[0], p.inputs["Normal"])
        split = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(image_node(orm), split.inputs[0])
        nt.links.new(split.outputs["Green"], p.inputs["Roughness"])
        tree = bpy.data.node_groups.get("glTF Material Output")
        if tree is None:
            tree = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
            tree.interface.new_socket(
                name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat"
            )
        output = nt.nodes.new("ShaderNodeGroup")
        output.node_tree = tree
        nt.links.new(split.outputs["Red"], output.inputs["Occlusion"])
