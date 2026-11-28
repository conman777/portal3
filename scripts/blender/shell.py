import math
from mathutils import Matrix, Quaternion, Vector


def chamber(b):
    scene = b.reset()
    level = b.layout
    w, h, d = level["room"]["max"]
    steel = b.material("Edge band", (0.19, 0.22, 0.23), 0.32, 0.7)
    gasket = b.material("Shadow joint", (0.023, 0.031, 0.036), 0.69)
    dark = [
        b.material(
            "Basalt %d" % i, tuple(c + i * 0.004 for c in (0.071, 0.089, 0.107)), 0.72
        )
        for i in range(3)
    ]
    pale = b.material("Porcelain enamel", (0.74, 0.76, 0.72), 0.32, 0.12)
    enamel = [pale] + [
        b.material(
            "Porcelain enamel %d" % i,
            (0.68 + i * 0.031, 0.71 + i * 0.024, 0.67 + i * 0.021),
            0.29 + i * 0.033,
            0.12,
        )
        for i in range(1, 4)
    ]
    basis = Matrix.Rotation(math.pi / 2, 3, "X")

    def orient(objects, center, rotation):
        pivot = basis @ Vector(center)
        q = (basis @ rotation @ basis.transposed()).to_quaternion()
        for o in objects:
            o.location = pivot + q @ (o.location - pivot)
            o.rotation_euler = (q @ o.rotation_euler.to_quaternion()).to_euler()

    def rotation(solid):
        x, y, z, w = solid.get("rotation", (0, 0, 0, 1))
        return Quaternion((w, x, y, z)).to_matrix()

    floor = [
        b.material(
            "Terrazzo %d" % i, tuple(c + i * 0.008 for c in (.19,.21,.205)), 0.26
        )
        for i in range(3)
    ]
    for mat in floor:
        shader = mat.node_tree.nodes["Principled BSDF"]
        shader.inputs["Coat Weight"].default_value = 0.11
        shader.inputs["Coat Roughness"].default_value = 0.37
    ochre = b.material("Safety ochre", (0.91, 0.48, 0.075), 0.48)
    lamp = b.material("Opal diffuser", (0.78, 0.9, 1), 0.23, 0, 4)
    warm = b.material("Tungsten", (1, 0.58, 0.27), 0.3, 0, 4)
    glazing = b.material("Instrument glass", (0.36, 0.54, 0.58), 0.095, 0.14)
    glazing.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.18
    display = b.material("Console phosphor", (0.10, 0.32, 0.34), 0.36, 0, 0.8)
    groups = {}
    hardware = []

    def repeated(group, pos, size, tilt=0, shape="box"):
        # Keep these in the Cycles scene to cast baked shadows. Runtime draws each
        # repeated profile with per-instance transforms, under the same cutaway.
        if shape == "bolt":
            x,y,z = pos
            b.cyl("Pivot fastener", (x,-z,y), size[1]/2, size[0], steel, 8, 0, (1,0,0))
        else:
            obj = b.box("Grille blade", (pos[0],-pos[2],pos[1]), (size[0],size[2],size[1]), steel, 0)
            obj.rotation_euler.x = tilt
        hardware.append(dict(group=group, position=pos, size=size, tilt=tilt, shape=shape))


    def part(group, pos, dim, mat, bevel=0.012):
        x, y, z = pos
        if bevel < 0.011:
            bevel = 0
        o = b.box("Panel", (x, -z, y), (dim[0], dim[2], dim[1]), mat, bevel)
        extent = (dim[0], dim[2], dim[1])
        uv = o.data.uv_layers.active.data
        for face in o.data.polygons:
            axes = sorted(range(3), key=lambda a: abs(face.normal[a]))[:2]
            if mat == steel:
                axes.sort(key=extent.__getitem__, reverse=True)
            for loop in face.loop_indices:
                point = o.data.vertices[o.data.loops[loop].vertex_index].co
                u, v = axes
                # One strip across the machined profile, repeating in metres
                # along its length. The transverse groove follows both lips.
                transverse = point[v] / extent[v] if mat == steel else point[v]
                uv[loop].uv = (.5 + point[u], .5 + transverse)
        groups.setdefault(group, []).append(o)
        return o

    def opening(tiles, center, size):
        x, y, z = center
        cutter = b.box("Service opening", (x, -z, y), (size[0], size[2], size[1]), gasket, 0)
        for tile in tiles:
            if any(abs(a-c) >= (v+t)/2 for a,c,v,t in
                   zip(tile.location, cutter.location, tile.dimensions, cutter.dimensions)):
                continue
            b.select([tile])
            cut = tile.modifiers.new("Service opening", "BOOLEAN")
            cut.object = cutter
            b.bpy.ops.object.modifier_move_to_index(modifier=cut.name, index=0)
            b.bpy.ops.object.modifier_apply(modifier=cut.name)
        b.bpy.data.objects.remove(cutter, do_unlink=True)

    def tiled(group, pos, dim, palette, pitch=1.45):
        thin = min(range(3), key=dim.__getitem__)
        long = [i for i in range(3) if i != thin]
        u, v = long
        nu, nv = [max(1, round(dim[i] / pitch)) for i in long]
        size = list(dim)
        size[u], size[v] = dim[u] / nu - 0.015, dim[v] / nv - 0.015
        backing = list(dim)
        backing[thin] = dim[thin] * 0.78
        if level["id"] == "chamber02":
            # Adjacent pit and gallery sections meet at their surveyed bounds.
            # Keep their gasket end caps inside each section.
            backing[u] -= 0.004
            backing[v] -= 0.004
        part(group, pos, backing, gasket, 0.001)
        for i in range(nu):
            for j in range(nv):
                p = list(pos)
                p[u] += (i + 0.5 - nu / 2) * dim[u] / nu
                p[v] += (j + 0.5 - nv / 2) * dim[v] / nv
                tile = part(group, p, size, palette[0],
                            0.012 if palette is enamel else 0.009)
                if palette is enamel:
                    import bmesh
                    bm = bmesh.new()
                    bm.from_mesh(tile.data)
                    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > .99], context="FACES")
                    bm.to_mesh(tile.data)
                    bm.free()
    for wall in level["walls"]:
        group, pos, dim = wall["id"], wall["center"], wall["size"]
        if group.endswith("-launch-bracket"):
            # The angled launch plates pivot on steel brackets beside the wells.
            x, y, z = pos
            for face in (-1, 1):
                for end in (-1, 1):
                    repeated(group, (x + face*(dim[0]/2 + .01), y, z + end*dim[2]*.3),
                             (.035, .12, .12), shape="bolt")
        # The entry wall already supplies the first 24 cm of the jambs and soffit.
        # Start the tunnel lining at its back face to avoid coincident end caps.
        if group in ("alcove-left", "alcove-right", "alcove-north", "alcove-south", "alcove-roof", "alcove-floor"):
            door = next(d for d in level["doors"] if d.get("alcoveDepth"))
            outward = rotation(door) @ Vector((0, 0, -1))
            axis = max((0, 2), key=lambda i: abs(outward[i]))
            inset = 0.24
            if group == "alcove-floor" and not any(wall["id"] == "sill" for wall in level["walls"]):
                inset = 0.12 if level["id"] == "chamber01" else 0
            pos, dim = list(pos), list(dim)
            pos[axis] += outward[axis] * inset / 2
            dim[axis] -= inset
        if level["id"] == "chamber11" and group in ("landing-floor", "east-floor", "receiving-floor"):
            x,y,z = pos
            width,height,depth = dim
            bottom = y-height/2
            for sign in (-1,1):
                edge = z+sign*(depth/2-.19)
                part(group,(x,bottom-.18,edge),(width,.36,.11),steel,.014)
                part(group,(x,bottom-.35,edge),(width,.08,.24),dark[1])
            count = math.ceil(width/2.0)
            for i in range(count):
                part(group,(x+width*((i+.5)/count-.5),bottom-.12,z),(.16,.24,depth-.18),steel)
        if level["id"] == "chamber07" and group == "east-floor":
            # Two triangular cantilevers carry the runway back to the east wall.
            x,y,z = pos
            width,height,depth = dim
            top = y-height/2
            for side in (-1,1):
                pz = z+side*(depth/2-.38)
                part(group,(x,top-.11,pz),(width,.22,.22),steel,.015)
                brace = part(group,(x,top-1.5,pz),(math.hypot(width,2.8),.19,.19),steel)
                brace.rotation_euler.y = math.atan2(2.8,width)
                part(group,(x+width/2-.12,top-2.85,pz),(.24,.5,.48),dark[1])
        if level["id"] == "chamber07" and group == "pit-west":
            # Stiffen the full-height shaft cheek visible from the entry deck.
            x,y,z = pos
            width,height,depth = dim
            cheek = x-width/2-.10
            web = b.material("Galvanized shaft web", (.40,.46,.47), .42, .48)
            top = y+height/2-.16
            for sign in (-1,1):
                part(group,(cheek,y,z+sign*(depth/2-.13)),(.18,height,.20),steel)
            bays = 4
            rise, run = (height-.32)/bays, depth-.28
            for j in range(bays):
                py = top-j*rise
                part(group,(cheek,py,z),(.20,.16,depth),web)
                brace = part(group,(cheek,py-rise/2,z),(.15,.17,math.hypot(run,rise)),web)
                brace.rotation_euler.x = (-1)**j * math.atan2(rise,run)
                part(group,(cheek-.094,py,z+(-1)**j*run/2),(.06,.27,.28),ochre)
            part(group,(cheek-.075,top-.11,z),(.10,.08,depth*.78),lamp)
            b.area("Shaft inspection strip",(cheek-.32,-z,top-.18),100,
                   (.12,depth*.7),(.68,.84,1),(.35,0,-1))
        if level["id"] == "chamber07" and group == "pit-south":
            # Shaft head truss, bolted to the mezzanine on its outer face.
            x,y,z = pos
            for py in (1.2,3.6,6.0):
                part(group,(x,py,z+.15),(dim[0]+.16,.14,.18),steel)
                if py < 6:
                    for sign in (-1,1):
                        brace = part(group,(x+sign*dim[0]/4,py+1.2,z+.15),
                                     (math.hypot(dim[0]/2,2.4),.13,.14),steel)
                        brace.rotation_euler.y = sign*math.atan2(2.4,dim[0]/2)
            for sign in (-1,1):
                part(group,(x+sign*dim[0]/2,3.6,z+.16),(.18,5,.22),dark[1])
        if level["id"] in ("chamber06","chamber09") and group == "projector-base":
            x,y,z = pos
            width,height,depth = dim
            for sign in (-1,1):
                part(group,(x+sign*(width/2-.08),y,z),(.18,height+.02,depth+.08),steel,.025)
            for py in (-.33,.33):
                part(group,(x,y+height*py,z),(width-.24,.075,depth+.035),steel,.016)
        if group in ("west-floor", "east-floor"):
            # These decks are massive piers. Skin their exposed faces independently
            # so the structural core cannot overlap either the paving or cladding.
            x, y, z = pos
            width, height, depth = dim
            skin = 0.08
            part(group, pos, [span - skin for span in dim], gasket)
            tiled(group, (x, y + (height - skin) / 2, z), (width, skin, depth), floor)
            face = 1 if group == "west-floor" else -1
            tiled(group, (x + face * (width - skin) / 2, y - skin/2, z),
                  (skin, height - skin, depth), dark)
            # Continuous flush weathered industrial hazard strip along the exposed pier lip.
            lip = x + face * (width / 2 - 0.14)
            length = 9 if group == "west-floor" and level["id"] == "chamber02" else depth
            strip = part(group, (lip, y + height / 2 + 0.0015, z - depth / 2 + length / 2),
                         (0.22, 0.003, length), ochre, 0)
            uv = strip.data.uv_layers.active.data
            for poly in strip.data.polygons:
                for loop in poly.loop_indices:
                    pt = strip.data.vertices[strip.data.loops[loop].vertex_index].co
                    uv[loop].uv = (pt.y * 1.4, (pt.x / 0.22) + 0.5)
            continue
        if group != level.get("observationWall", "north-east"):
            tiled(group, pos, dim, floor if "floor" in group else dark)
            if level["id"] == "chamber01" and group in ("south", "north-west"):
                part(
                    group,
                    (pos[0], 0.07, d if group == "south" else 0),
                    (dim[0], 0.14, 0.11),
                    steel,
                )
            if group == "launch":
                for edge in (-1, 1):
                    part(group, (pos[0], pos[1], pos[2]+edge*(dim[2]/2+0.008)),
                         (dim[0], 0.09, 0.016), ochre, 0.003)
            if group == "south":
                wall_tiles = list(groups[group])
                for px in (0.86, w-0.86):
                    py = h*0.72
                    opening(wall_tiles, (px, py, d+0.12), (1.28, 0.93, 0.5))
                    part(group, (px, py, d+0.26), (1.38, 1.02, 0.05), gasket)
                    for sign in (-1, 1):
                        part(group, (px+sign*0.64, py, d+0.12), (0.045, 0.96, 0.25), steel)
                        part(group, (px, py+sign*0.46, d+0.12), (1.30, 0.04, 0.25), dark[1])
                        for offset, radius, length, mat in [(0, 0.036, 0.88, steel),
                                                           (-0.13, 0.072, 0.48, dark[2])]:
                            groups[group].append(b.cyl("Ram", (px+sign*(0.28+offset*0.4),
                                -d-0.13, py+offset), radius, length, mat, 12, 0.003,
                                (sign*0.4, 0, 1)))
                    part(group, (px, py+0.41, d+0.18), (0.68, 0.017, 0.03), warm)
                # Shallow upper steelwork returns into the slab, above registration panels.
                panels = [p for p in level["panels"] if p["wall"] == group]
                for j in range(1, math.ceil(w/5)):
                    px = j*w/math.ceil(w/5)
                    low = max([h*0.38] + [p["origin"][1]+p["halfHeight"]+0.14 for p in panels
                                            if abs(px-p["origin"][0]) < p["halfWidth"]+0.25])
                    if h-low > 0.24:
                        part(group, (px, (low+h)/2, d-0.02), (0.28, h-low, 0.14), steel)
                        part(group, (px, (low+h)/2, d-0.095), (0.13, h-low, 0.06), dark[0])
                part(group, (w/2, h-0.18, d-0.04), (w, 0.23, 0.16), steel)
            orient(groups[group], pos, rotation(wall))
            continue
        x, y, z = pos
        width, height, t = dim
        # The window clears the adjacent gallery deck and stays below the soffit.
        wall_x = x
        bay = level["observationBay"]
        x, mid, win, hh = bay["x"], bay["y"], bay["width"], 1.32
        for sign in [-1, 1]:
            jamb, outer = x+sign*win/2, wall_x+sign*width/2
            pier, px = abs(outer-jamb), (outer+jamb)/2
            # Split the pier around the intake so the slats sit inside real wall depth.
            vh, vw = 0.48, min(0.90, pier * 0.55)
            for lo, hi in [(0, mid-vh/2), (mid+vh/2, height)]:
                tiled(group, (px, (lo+hi)/2, z), (pier, hi-lo, t), dark)
            for side in [-1, 1]:
                part(group, (px+side*(pier+vw)/4, mid, z), ((pier-vw)/2, vh, t), dark[1])
            part(group, (px, mid, -0.13), (vw, vh, 0.04), gasket)
            for j in range(6):
                repeated(group, (px, mid+(j-2.5)*.073, -.045), (vw,.027,.068), .25)
            pipe_x = px + sign * pier * 0.39
            for dx in [-0.05, 0.05]:
                for cy, length, radius, mat in [(mid, 1.78, 0.031, steel)] + [
                    (mid+dy, 0.052, 0.045, gasket) for dy in (-0.85, 0, 0.85)
                ]:
                    groups[group].append(b.cyl("Service line", (pipe_x+dx, -0.024, cy),
                                                radius, length, mat, 12))
            part(group, (x + sign * win / 2, mid, -0.94), (0.10, 2 * hh, 1.98), steel)
            part(group, (x, mid + sign * hh, -0.94), (win, 0.10, 1.98), steel)
        tiled(group, (x, (mid - hh) / 2, z), (win, mid - hh, t), dark)
        tiled(group, (x, (height + mid + hh) / 2, z), (win, height - mid - hh, t), dark)
        lining = b.material("Observation plaster", (.62,.40,.22), .83)
        part(group, (x, mid, -1.91), (win, 2 * hh, 0.1), lining)
        b.area("Desk task light", (x,.48,mid+hh-.20), 155, (win*.48,.34), (1,.51,.22),(0,1,-.44))
        for dx in (-win*.29,win*.29):
            part(group,(x+dx,mid-.85,-1.04),(.18,.86,.61),dark[0])
        part(group, (x + win*.24, mid-.18, -1.84), (1.06, 2.13, .08), gasket)
        for sign in [-1, 1]:
            part(group, (x + win*.24 + sign*.57, mid-.18, -1.80), (.085, 2.2, .10), steel)
        part(group, (x, mid + hh - .13, -.46), (win, .30, .34), dark[0])
        part(group, (x, mid + hh - 0.08, -0.9), (win * 0.72, 0.065, 0.18), warm)
        part(group, (wall_x, 0.08, 0.042), (width, 0.16, 0.09), steel)
        part(group, (x, mid, -0.14), (win, 2 * hh, 0.012), glazing, 0.003)
        for mullion in [-win / 2, 0, win / 2]:
            part(group, (x + mullion, mid, 0.015), (0.055, 2 * hh, 0.105), steel)
        part(group, (x, mid - 0.39, -1.04), (win * 0.8, 0.12, 0.83), gasket)
        baffle = part(group, (x, mid+hh-0.10, -1.40), (win*0.86, 0.055, 0.55), steel)
        baffle.rotation_euler.x = 0.19
        part(group, (x, mid-0.46, -1.54), (0.46, 0.09, 0.43), gasket, 0.04)
        chair = part(group, (x, mid-0.24, -1.70), (0.41, 0.42, 0.08), gasket, 0.037)
        chair.rotation_euler.x = -0.14
        for offset in [-0.34, 0.34]:
            part(group, (x+offset, mid-0.37, -1.16), (0.06, 0.15, 0.07), steel)
            part(group, (x + offset, mid - 0.18, -1.16), (0.53, 0.32, 0.065), gasket)
            part(
                group,
                (x + offset, mid - 0.18, -1.121),
                (0.46, 0.26, 0.01),
                display,
                0.003,
            )
            for j in range(3):
                part(
                    group,
                    (x + offset - 0.055, mid - 0.12 - 0.04 * j, -1.112),
                    (0.27 - 0.04 * j, 0.009, 0.004),
                    pale,
                    0.001,
                )
        for sign in [-1, 1]:
            part(
                group,
                (x + sign * (win / 2 + 0.14), mid, 0.04),
                (0.16, 2 * hh + 0.34, 0.12),
                gasket,
            )
            part(
                group,
                (x, mid + sign * (hh + 0.065), 0.046),
                (win + 0.32, 0.11, 0.12),
                steel,
            )
        b.area(
            "Observation softbox",
            (x, 0.99, mid + 0.35),
            520,
            (win * 0.8, 0.5),
            (1, 0.47, 0.18),
            (0, -1, -0.25),
        )
    # Choose one side-wall registration panel. Work in the east-facing wall
    # frame, then rotate the linkage and fasteners to the west wall as needed.
    side_panels = [p for p in level["panels"] if p["wall"] in ("east-north", "right", "left")]
    cavity = next((p for p in side_panels if p["wall"] in ("east-north", "right")), next(iter(side_panels), None))
    for panel in level["panels"]:
        x, y, z = panel["origin"]
        wall = panel["wall"]
        if panel is cavity:
            start_parts = len(groups[wall])
            start_hardware = len(hardware)
            start_objects = set(b.bpy.context.scene.objects)
            west = panel["normal"][0] > 0
            # Oversized first-room enamel conceals a centred recess. Expose its
            # near jamb and pin while retaining the entire surveyed white face.
            if level["id"] == "chamber01":
                z -= panel["halfWidth"] - .88
            host = next(item for item in level["walls"] if item["id"] == wall)
            z = max(host["center"][2]-host["size"][2]/2+1.85,
                    min(z, host["center"][2]+host["size"][2]/2-1.85))
            y = max(1.75, min(h-1.75, y))
            pivot = (x,y,z)
            # Armatures sit entirely outboard of the surveyed registration plane.
            for sign in (-1,1):
                if abs(z+sign*1.63-panel["origin"][2]) < panel["halfWidth"]-.05:
                    continue  # The white face completely covers this pivot stack.
                for dy in (-1.34,0,1.34):
                    repeated(wall,(x+.075,y+dy,z+sign*1.63),(.19,.24,.27))
                    repeated(wall,(x-.024,y+dy,z+sign*1.63),(.027,.092,.092),shape="bolt")
            span, ht, depth = 3.54, 3.30, 1.32
            opening(groups[wall][:start_parts], (x+(-.12 if west else .12),y,z), (.55,ht,span))
            part(wall,(x+depth,y,z),(.12,ht+.2,span+.2),gasket)
            for sign in (-1,1):
                part(wall,(x+depth/2,y+sign*ht/2,z),(depth,.16,span+.24),steel,.024)
                part(wall,(x+depth/2,y,z+sign*span/2),(depth,ht,.14),dark[1],.022)
                part(wall,(x+.08,y,z+sign*span/2),(.18,ht+.16,.14),steel,.018)
                points = [(x+1.16,y-.70,z+sign*1.36),
                          (x+.48,y+.38,z+sign*1.25),(x+.09,y+.66,z+sign*.68)]
                def cylinder(a,c,r,mat):
                    a,c = [Vector((v[0],-v[2],v[1])) for v in (a,c)]
                    groups[wall].append(b.cyl("Panel linkage",(a+c)/2,r,(c-a).length,mat,16,0,c-a))
                for a,c,rad in zip(points,points[1:],(.131,.095)):
                    cylinder(a,c,rad,steel)
                ex,ey,ez = points[1]
                part(wall,(ex-.087,ey,ez),(.065,.245,.245),ochre,.017)
                part(wall,(ex-.123,ey+.058,ez),(.016,.023,.113),warm,.003)
                for px,py,pz in points:
                    cylinder((px,py-.13,pz),(px,py+.13,pz),.16,dark[2])
                cable = [points[1],(x+.72,y-.15,z+sign*1.48),
                         (x+1.02,y-.31,z+sign*1.53),(x+1.35,y-.08,z+sign*1.51)]
                for a,c in zip(cable,cable[1:]):
                    cylinder(a,c,.036,gasket)
            if west:
                orient(list(set(b.bpy.context.scene.objects)-start_objects), pivot, Matrix.Rotation(math.pi, 3, "Y"))
                for item in hardware[start_hardware:]:
                    px,py,pz = item["position"]
                    item["position"] = (2*x-px,py,2*z-pz)
            x,y,z = panel["origin"]
        first = len(groups[wall])
        tiled(
            wall,
            (x, y, z),
            (2 * panel["halfWidth"], 2 * panel["halfHeight"], 0.024),
            enamel,
            1.16,
        )
        for sign in [-1, 1]:
            part(
                wall,
                (x + sign * (panel["halfWidth"] + (0.028 if level["id"] == "chamber02" else 0)), y, z),
                (0.055, 2 * panel["halfHeight"], 0.054),
                steel,
            )
        frame = Matrix([panel[k] for k in ["right", "up", "normal"]]).transposed()
        orient(groups[wall][first:], panel["origin"], frame)
        if level["id"] != "chamber01" or abs(panel["normal"][0]) < 0.999:
            continue
        # Steel skirting and panel vents occupy only the non-portable end strips.
        for start, end in [(0, z - panel["halfWidth"]), (z + panel["halfWidth"], d)]:
            span = end - start
            center = (start + end) / 2
            part(panel["wall"], (x, 0.067, center), (0.092, 0.134, span), steel)
            inset = x + 0.027 * panel["normal"][0]
            part(
                panel["wall"], (inset, 1.15, center), (0.06, 0.46, span * 0.62), gasket
            )
            for j in range(7):
                part(
                    panel["wall"],
                    (inset + 0.034 * panel["normal"][0], 0.984 + j * 0.053, center),
                    (0.035, 0.026, span * 0.55),
                    steel,
                    0.006,
                )
    ceiling_tiles = list(groups["ceiling"])
    nx, nz = math.ceil(w / 7.5), math.ceil(d / 6.5)
    # Between the coffer columns, clear of the dropper and portal landing zones.
    candidates = [(ix*w/nx, (iz+0.5)*d/nz) for iz in range(nz) for ix in range(1, nx)]
    # The advanced test halls admit daylight through two service wells.
    advanced = level.get("difficulty") in ("very-hard", "master", "grandmaster")
    if advanced:
        candidates = [candidates[0], candidates[-1]]
    for x, z in candidates:
        if any(abs(x-c["dropper"][0]) < 2.6 and abs(z-c["dropper"][2]) < 2.1
               for c in level["cubes"] if "dropper" in c):
            continue
        if any(p["wall"] == "ceiling" and abs(x-p["origin"][0]) < p["halfWidth"]+1.6
               and abs(z-p["origin"][2]) < p["halfHeight"]+1.1 for p in level["panels"]):
            continue
        opening(ceiling_tiles, (x,h+0.12,z), (3.1,0.55,2.0))
        part("ceiling", (x,h+1.62,z), (3.2,0.08,2.1), dark[0])
        for sign in (-1, 1):
            part("ceiling", (x+sign*1.55,h+0.8,z), (0.08,1.6,2.08), dark[0])
            part("ceiling", (x,h+0.8,z+sign), (3.16,1.6,0.08), dark[0])
            part("ceiling", (x+sign*0.72,h+0.64,z), (0.075,0.26,2.0), steel)
            for dy in (-0.13, 0.13):
                part("ceiling", (x+sign*0.72,h+0.64+dy,z), (0.19,0.04,2.0), steel)
            groups["ceiling"].append(b.cyl("Conduit", (x,-z+sign*0.31,h+1.18),
                                           0.086,3.1,steel,12,0.004,(1,0,0)))
            part("ceiling", (x+sign*1.45,h+0.88,z), (0.09,0.07,0.22), warm)
        for bar in range(-4, 5):
            part("ceiling", (x+bar*0.32,h+0.05,z), (0.045,0.09,2.04), steel, 0.003)
        for dz in (-0.48,0.48):
            part("ceiling", (x,h+0.11,z+dz), (3.14,0.05,0.04), steel, 0.003)
        if not advanced:
            break
        daylight = b.area("Daylight through service grille", (x, -z, h+1.49),
                          4800, (2.75, 1.40), (1, 0.83, 0.63), (0.23, -0.10, -1))
        daylight.data.spread = math.radians(40)
    for iz in range(nz):
        z = (iz + 0.5) * d / nz
        if iz:
            rib_z = iz * d / nz
            # Keep the ceiling target and pneumatic service openings clear.
            reserved = [(c["dropper"][0], 1.15) for c in level["cubes"]
                        if "dropper" in c and abs(c["dropper"][2]-rib_z)<1.15]
            reserved += [(p["origin"][0], p["halfWidth"]+0.15) for p in level["panels"]
                         if p["wall"]=="ceiling" and abs(p["origin"][2]-rib_z)<p["halfHeight"]+0.15]
            start = 0
            for end, resume in sorted((px-r, px+r) for px,r in reserved) + [(w,w)]:
                if end > start:
                    for dy, sy, sz in [(0.03, 0.06, 0.18), (0.42, 0.065, 0.18)]:
                        part("ceiling", ((start+end)/2, h-dy, rib_z), (end-start, sy, sz), steel)
                    count = max(1, round((end-start)/1.4))
                    pitch = (end-start)/count
                    for i in range(count):
                        brace = part("ceiling", (start+(i+0.5)*pitch, h-0.22, rib_z),
                                     (math.hypot(pitch,0.39), 0.053, 0.09), steel)
                        brace.rotation_euler.y = (-1)**i * math.atan2(0.39,pitch)
                start = max(start, resume)
        for ix in range(nx):
            x = (ix + 0.5) * w / nx
            if any(abs(x-c["dropper"][0])<1.4 and abs(z-c["dropper"][2])<2.5
                   for c in level["cubes"] if "dropper" in c):
                continue
            if any(p["wall"]=="ceiling" and abs(x-p["origin"][0])<p["halfWidth"]+0.4
                   and abs(z-p["origin"][2])<p["halfHeight"]+1.5 for p in level["panels"]):
                continue
            for j in range(7):
                repeated("ceiling",(x,h+.001,z+(j-3)*.39),(.65,.056,.028))
            # Open the tile and its backing; the reflector and tubes sit inside the slab.
            opening(ceiling_tiles, (x, h, z), (0.68, 0.44, 2.84))
            part("ceiling", (x, h + 0.102, z), (0.70, 0.075, 2.85), gasket)
            for sign in [-1, 1]:
                part(
                    "ceiling",
                    (x + sign * 0.34, h + 0.018, z),
                    (0.045, 0.135, 2.91),
                    steel,
                )
                part(
                    "ceiling",
                    (x + sign * 0.145, h + 0.042, z),
                    (0.095, 0.04, 2.68),
                    lamp,
                )
            coffer = b.area(
                "Ceiling coffer",
                (x, -z, h - 0.14),
                470,
                (0.52, 2.66),
                (0.79, 0.89, 1),
                (0.14*(-1)**ix, 0.11*(-1)**iz, -1),
            )
            coffer.data.spread = math.radians(68)
    if level["id"] == "chamber01":
        door = level["doors"][0]
        x, _, z = door["center"]
        width, height, depth = door["width"], door["height"], door["alcoveDepth"]
        for i in range(8):

            def pt(q):
                return Vector(
                    (
                        x + math.cos(q) * width * 0.67,
                        -0.15,
                        height / 2 + math.sin(q) * height * 0.57,
                    )
                )

            a, c = [pt((i + j + 0.5) * math.pi / 4) for j in [0, 1]]
            delta = c - a
            for offset, size, mat in [
                (0, (delta.length * 0.986, 0.21, 0.155), steel),
                (-0.114, (delta.length * 0.68, 0.022, 0.03), lamp),
            ]:
                p = (a + c) / 2
                o = b.box("Lock segment", (p.x, p.y + offset, p.z), size, mat, 0.016)
                o.rotation_euler.y = -math.atan2(delta.z, delta.x)
                groups.setdefault("Chamberlock", []).append(o)
        for i in range(17):
            angle = i * math.pi / 16
            o = part(
                "Chamberlock",
                (
                    x + math.cos(angle) * width * 0.49,
                    height / 2,
                    -depth * 0.54 - math.sin(angle) * depth * 0.43,
                ),
                (0.22, height, 0.09),
                steel if i % 4 == 0 else gasket,
            )
            o.rotation_euler.z = angle + math.pi / 2
        groups["Chamberlock"].append(
            b.cyl("Lift deck", (x, depth * 0.54, 0.019), width * 0.483, 0.038, steel)
        )
        b.area(
            "Bay downlight",
            (x, depth * 0.55, height - 0.10),
            65,
            (1.2, 0.65),
            (1, 0.76, 0.42),
        )
    else:
        for door in level["doors"]:
            if door.get("alcoveDepth"):
                x, y, z = door["center"]
                direction = rotation(door) @ Vector((0, 0, -door["alcoveDepth"] * 0.6))
                b.area("Bay downlight", (x + direction.x, -z - direction.z, y + door["height"] - 0.12),
                       115, (1.35, 0.7), (1, 0.78, 0.46))
    if level.get("difficulty") == "architect":
        # Separate high bays need local fill below the overhead partition beams.
        for fraction in (.16, .50, .84):
            b.area("Service bay fill", (w*fraction, -d*.65, h*.68), 1250,
                   (3.8, 2.4), (.83, .90, 1), (.10, .22, -1))
    # The storage pockets and lower working floors sit in the shadow of the galleries.
    pocket_lamps = {
        "chamber18": [(24, 3.92, 1.5, 50)],
        "chamber19": [(19.4, 9.72, 13, 45), (6, 5.8, 11, 220), (36.5, 8.72, 6, 32)],
        "chamber20": [(5, 3.58, 5, 95), (24, 9.48, 11.4, 90)],
    }
    for lx, ly, lz, watts in pocket_lamps.get(level["id"], []):
        b.area("Service task light", (lx, -lz, ly), watts, (1.4, .46), (.83, .92, 1), (0, 0, -1))
    b.area("Cool service side key", (w*.95,-d*.25,h*.73), 3600*w*d/336, (1.0,3.5),
           (.66,.80,1), (-1,-.18,-.63))
    # The live divider uses the engine's glass material. Its static shadow belongs in the bake.
    for divider in level["glass"]:
        gx, gy, gz = divider["center"]
        thick, height, depth = divider["size"]
        proxies = []
        proxies.append(
            b.box(
                "Divider optical proxy",
                (gx, -gz, gy),
                (thick, depth, height),
                glazing,
                0.002,
            )
        )
        for y in [gy - height / 2 + 0.06, gy + height / 2 - 0.035]:
            proxies.append(
                b.box(
                    "Divider rail shadow",
                    (gx, -gz, y),
                    (thick + 0.04, depth, 0.07),
                    steel,
                    0.006,
                )
            )
        for i in range(5):
            proxies.append(
                b.box(
                    "Divider stile shadow",
                    (gx, -gz + depth * (i / 4 - 0.5), gy),
                    (thick + 0.006, 0.017, height),
                    steel,
                    0.002,
                )
            )
        orient(proxies, divider["center"], rotation(divider))
    if len(b.args) == 1 or "probes" in b.args:
        minimum, maximum = map(Vector, (level["room"]["min"], level["room"]["max"]))
        center = Vector(level["probePosition"]) if "probePosition" in level else (minimum + maximum) / 2
        b.bpy.ops.object.camera_add(location=(center.x, -center.z, center.y))
        camera = b.bpy.context.object
        # Three's equirectangular longitude zero (+X) is the image center.
        camera.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
        camera.data.type = "PANO"
        camera.data.panorama_type = "EQUIRECTANGULAR"
        scene.camera = camera
        scene.cycles.samples = 80
        scene.render.resolution_x, scene.render.resolution_y = 512, 256
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = "HDR"
        scene.render.filepath = str((b.out / (level["id"] + "-env.hdr")).resolve())
        b.bpy.ops.render.render(write_still=True)
        scene.cycles.samples = 192
    if len(b.args) > 1 and "shell" not in b.args:
        return
    meshes = [b.merge(parts, name) for name, parts in groups.items()]
    b.atlas(meshes, True)
    # Standard-view sRGB PNG stores linear irradiance divided by four. Runtime reverses it.
    resolution = 2048
    # All islands share one target. Cycles extends margins after each bake
    # object, so separate walls could paint over a neighbor's valid texels.
    b.select(meshes)
    b.bpy.ops.object.duplicate(linked=False)
    receiver = b.merge(list(b.bpy.context.selected_objects), "Combined bake receiver")
    receivers = [receiver]
    for original in meshes:
        original.hide_render = True
        original.hide_set(True)
    b.direction_atlas(receivers, level["id"])
    scene.cycles.samples = 384
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.cycles.sample_clamp_indirect = 1.6
    padding = 6
    irradiance = b.bake(receivers, level["id"] + "-light", resolution, "DIFFUSE", padding)
    scene.world.light_settings.distance = 0.65
    ao = b.bake(receivers, "corner-occlusion", resolution, "AO", padding)
    b.denoise_lightmap(irradiance, ao)
    scene.view_settings.exposure = -2
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    irradiance.save_render(str(b.out / (level["id"] + "-light.png")), scene=scene)
    b.bpy.data.objects.remove(receiver, do_unlink=True)
    for original in meshes:
        original.hide_render = False
        original.hide_set(False)
    for o in meshes:
        o.data.uv_layers.active_index = 0
        o.data.uv_layers[0].active_render = True
    import json
    (b.out / (level["id"]+"-hardware.json")).write_text(json.dumps(hardware))
    b.export(meshes, level["id"])
