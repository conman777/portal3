"""One tile per shell face. Albedos modulate the authored panel palette."""
import math


def bake_surfaces(b):
    for kind in ("dark", "white", "floor", "steel"):
        scene = b.reset()
        scene.cycles.samples = 4
        b.bpy.ops.mesh.primitive_plane_add()
        plane = b.bpy.context.object
        mat = b.material(kind, (1, 1, 1))
        plane.data.materials.append(mat)
        tree = mat.node_tree
        new = tree.nodes.new
        shader = tree.nodes.get("Principled BSDF")

        def connect(value, socket):
            if isinstance(value, b.bpy.types.NodeSocket):
                tree.links.new(value, socket)
            else:
                socket.default_value = value

        def op(operation, *values):
            node = new("ShaderNodeMath")
            node.operation = operation
            for socket, value in zip(node.inputs, values):
                connect(value, socket)
            return node.outputs[0]

        def ramp(value, start, end, low, high):
            node = new("ShaderNodeMapRange")
            node.interpolation_type = "SMOOTHERSTEP"
            for socket, v in zip(node.inputs, (value, start, end, low, high)):
                connect(v, socket)
            return node.outputs[0]

        uv = new("ShaderNodeSeparateXYZ")
        connect(new("ShaderNodeTexCoord").outputs["UV"], uv.inputs[0])
        u, v = uv.outputs[:2]
        # Embed both UV axes on circles for seamless Cycles noise at every scale.
        angles = [op("MULTIPLY", axis, math.tau) for axis in (u, v)]
        uc, us, vc, vs = [op(fn, a) for a in angles for fn in ("COSINE", "SINE")]

        def noise(freq_u, freq_v):
            coords = new("ShaderNodeCombineXYZ")
            for socket, axis, scale in zip(coords.inputs, (uc, us, vc), (freq_u, freq_u, freq_v)):
                connect(op("MULTIPLY", axis, scale / math.tau), socket)
            node = new("ShaderNodeTexNoise")
            node.noise_dimensions = "4D"
            connect(coords.outputs[0], node.inputs["Vector"])
            connect(op("MULTIPLY", vs, freq_v / math.tau), node.inputs["W"])
            node.inputs["Scale"].default_value = 1
            node.inputs["Detail"].default_value = 2
            return node.outputs["Fac"]

        grain = noise(180, 180)
        brush = noise(4, 230 if kind == "steel" else 105)
        broad = noise(3, 5)
        edges = [op("MINIMUM", axis, op("SUBTRACT", 1, axis)) for axis in (u, v)]
        edge = op("MINIMUM", *edges)
        bevel = ramp(edge, 0.001, 0.008, 0, 1)
        if kind == "dark":
            # A circular countersink and recessed center at all four corners.
            xy = [op("SUBTRACT", x, 0.046) for x in edges]
            radius = op("SQRT", op("ADD", *[op("MULTIPLY", x, x) for x in xy]))
            detail = op("ADD", ramp(radius, 0.009, 0.012, -0.38, 0),
                        ramp(radius, 0.003, 0.005, -0.42, 0))
            relief = op("MULTIPLY_ADD", grain, 0.19, detail)
            tone = op("MULTIPLY_ADD", relief, 0.45, op("MULTIPLY_ADD", brush, 0.13, 0.67))
            rough = op("MULTIPLY_ADD", grain, 0.31, 0.5)
        elif kind == "floor":
            chips = ramp(grain, 0.52, 0.64, 0, 1)
            relief = op("MULTIPLY", chips, 0.11)
            tone = op("MULTIPLY_ADD", chips, 0.08, op("MULTIPLY_ADD", grain, 0.13, 0.78))
            polish = op("MULTIPLY_ADD", broad, 0.14, 0.52)
            scuffs = ramp(brush, 0.59, 0.72, -0.035, 0.04)
            rough = op("ADD", op("ADD", polish, scuffs), ramp(edge, 0.002, 0.016, 0.52, 0))
        elif kind == "white":
            scuffs = ramp(brush, 0.64, 0.74, 0, 1)
            relief = op("MULTIPLY_ADD", scuffs, -0.065, op("MULTIPLY", grain, 0.08))
            tone = op("MULTIPLY_ADD", grain, 0.055, 0.91)
            rough = op("MULTIPLY_ADD", scuffs, 0.14, op("MULTIPLY_ADD", broad, 0.105, 0.255))
        else:
            groove = ramp(edges[1], .014, .024, -.30, 0)
            relief = op("MULTIPLY_ADD", brush, 0.08, groove)
            tone = op("MULTIPLY_ADD", brush, 0.25, 0.7)
            rough = op("MULTIPLY_ADD", brush, 0.14, 0.18)

        connect(op("MULTIPLY", tone, ramp(bevel, 0, 1, 0.80, 1)), shader.inputs["Base Color"])
        connect(rough, shader.inputs["Roughness"])
        bump = new("ShaderNodeBump")
        connect(op("MULTIPLY_ADD", bevel, 0.50, relief), bump.inputs["Height"])
        bump.inputs["Distance"].default_value = 0.007
        connect(bump.outputs[0], shader.inputs["Normal"])
        for channel, bake_type in (("albedo", "DIFFUSE"), ("normal", "NORMAL"), ("roughness", "ROUGHNESS")):
            name = kind + "-" + channel
            image = b.bake([plane], name, 1024, bake_type)
            image.filepath_raw = str((b.out / (name + ".png")).resolve())
            image.file_format = "PNG"
            image.save()
