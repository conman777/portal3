"""Rigid costume sections in Blender metres. Positive Y points down the barrel."""
import math

import bpy
import numpy as np
from mathutils import Vector

FABRIC, ORANGE, IVORY, GASKET, ALLOY, GLASS, PAINT, INK = range(8)
TAU = math.tau


def suit_material(b):
    # One draw per articulated part. Each tile carries a distinct finish, with a
    # guarded border for mip filtering. RGB values here are scene-linear.
    finishes = [
        ((.032,.044,.051), .81,.02), ((.86,.156,.023), .71,.03),
        ((.82,.84,.79), .34,.18), ((.017,.025,.029), .53,.08),
        ((.29,.35,.39), .28,.78), ((.048,.145,.19), .15,.69),
        ((.94,.39,.046), .42,.25), ((.012,.018,.021), .45,.13),
    ]
    size = 64
    albedo = np.ones((size*2, size*4, 4), dtype=np.float32)
    orm = np.ones_like(albedo)
    y,x = np.mgrid[:size,:size]
    rng = np.random.default_rng(47)
    for i,(rgb, rough, metal) in enumerate(finishes):
        tile = np.s_[i//4*size:(i//4+1)*size, i%4*size:(i%4+1)*size]
        grain = rng.normal(0,.009,(size,size))
        weave = np.cos(x*math.pi/2)*np.cos(y*math.pi/3)
        detail = grain + (weave*.076 if i in (FABRIC, ORANGE) else 0)
        if i == GLASS:
            detail += .32*np.cos(y/size*math.pi) + .32*np.exp(-((y/size-.73)/.075)**2)
        albedo[tile][:,:,:3] = np.array(rgb)*(1+detail[:,:,None])
        orm[tile][:,:,1] = rough + detail*.15
        orm[tile][:,:,2] = metal
    mat = b.material("Technical apparel", (1,1,1))
    tree = mat.node_tree
    shader = tree.nodes["Principled BSDF"]
    for name, data in [("SuitColor",albedo), ("SuitFinish",orm)]:
        im = bpy.data.images.new(name, size*4, size*2, alpha=False)
        if name == "SuitFinish":
            im.colorspace_settings.name = "Non-Color"
        im.pixels.foreach_set(data.ravel())
        im.pack()
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = im
        if name == "SuitColor":
            tree.links.new(tex.outputs[0], shader.inputs["Base Color"])
        else:
            split = tree.nodes.new("ShaderNodeSeparateColor")
            tree.links.new(tex.outputs[0], split.inputs[0])
            tree.links.new(split.outputs["Green"], shader.inputs["Roughness"])
            tree.links.new(split.outputs["Blue"], shader.inputs["Metallic"])
    return mat


class Section:
    """Accumulate profiled shells and surface details about one anatomical pivot."""
    def __init__(self, name, origin, parent=None):
        self.name, self.origin, self.parent = name, Vector(origin), parent
        self.vertices, self.faces, self.uvs, self.smooth = [], [], [], []

    def face(self, indices, tile, uvs, smooth=False):
        self.faces.append(indices)
        self.smooth.append(smooth)
        self.uvs.extend(((tile%4+.04+.92*u)/4, (tile//4+.04+.92*v)/2) for u,v in uvs)

    def rings(self, rings, tile, closed=True):
        first = len(self.vertices)
        n, count = len(rings[0]), len(rings)
        for row in rings:
            self.vertices.extend(row)
        steps = n if closed else n-1
        for j in range(count-1):
            for i in range(steps):
                a, b = first+j*n+i, first+j*n+(i+1)%n
                u,v = i/steps,j/(count-1)
                self.face((a,b,b+n,a+n), tile(j,i) if callable(tile) else tile,
                          [(u,v),((i+1)/steps,v),((i+1)/steps,(j+1)/(count-1)),(u,(j+1)/(count-1))],True)
        if closed:
            for j in [0,count-1]:
                order = range(n-1,-1,-1) if j==0 else range(n)
                self.face(tuple(first+j*n+i for i in order),tile(min(j,count-2),0) if callable(tile) else tile,
                          [(.5+.45*math.cos(i*TAU/n),.5+.45*math.sin(i*TAU/n)) for i in order])

    def loft(self, x, profile, tile, n=12):
        # Ascending profiles: height, fore/aft center, half-width, half-depth.
        self.rings([[(x+w*math.cos(i*TAU/n),y+d*math.sin(i*TAU/n),z)
                     for i in range(n)] for z,y,w,d in profile],tile)

    def tube(self, path, radii, tile, n=10):
        path = list(map(Vector,path))
        rings = []
        for j,(p,(w,d)) in enumerate(zip(path,radii)):
            axis = (path[min(j+1,len(path)-1)]-path[max(0,j-1)]).normalized()
            ref = Vector((0,1,0)) if abs(axis.x)>.94 else Vector((1,0,0))
            v = axis.cross(ref).normalized()
            u = v.cross(axis)
            rings.append([p+w*math.cos(i*TAU/n)*u+d*math.sin(i*TAU/n)*v for i in range(n)])
        self.rings(rings,tile)

    def build(self, mat):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([Vector(p)-self.origin for p in self.vertices], [], self.faces)
        mesh.materials.append(mat)
        uv = mesh.uv_layers.new()
        for loop,coords in zip(uv.data,self.uvs):
            loop.uv = coords
        for f,smooth in zip(mesh.polygons,self.smooth):
            f.use_smooth = smooth
        self.obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(self.obj)
        if self.parent:
            self.obj.parent = self.parent.obj
            self.obj.location = self.origin-self.parent.origin
        else:
            self.obj.location = self.origin
        return self.obj


def build_avatar(b):
    b.reset()
    mat = suit_material(b)
    glow = b.material("Ion chamber", (.016,.48,1), .21,.16,2.3)
    sections = []

    def part(name, origin, parent=None):
        node = Section(name,origin,parent)
        sections.append(node)
        return node

    pelvis = part("Pelvis",(0,0,.87))
    pelvis.loft(0,[(.78,-.008,.105,.077),(.82,-.012,.155,.114),(.88,-.015,.172,.125),
                   (.94,-.008,.162,.112),(.99,0,.135,.103)], ORANGE,16)
    torso = part("Torso",(0,0,.96),pelvis)
    torso.loft(0,[(.928,0,.147,.104),(.96,0,.157,.111),(.99,.001,.14,.103),
                  (1.045,-.002,.134,.10),(1.13,-.01,.15,.11),(1.22,-.006,.178,.128),
                  (1.305,-.004,.196,.13),(1.37,-.012,.203,.107),(1.405,-.011,.15,.088),
                  (1.428,0,.077,.074)],
               lambda j,i: GASKET if j==0 else FABRIC if i%8 in (0,7) and j<7 else IVORY if j>=5 or i in (3,4) else ORANGE,16)
    # Reinforced binding at the waist, front zip and collar.
    torso.loft(0,[(.955,0,.158,.114),(.966,0,.159,.115),(.981,0,.153,.113)],GASKET,16)
    torso.tube([(0,.112,.98),(0,.102,1.046),(0,.103,1.13),(0,.124,1.22),
                (0,.128,1.305),(0,.098,1.37),(0,.077,1.406)],[(.005,.003)]*7,INK,6)
    torso.loft(0,[(1.39,0,.093,.078),(1.406,0,.095,.083),(1.446,.003,.081,.072),
                  (1.456,.005,.074,.07)],lambda j,i: IVORY if j==2 else GASKET)
    # Sewn shoulder webbing follows the chest and carries the two harness clasps.
    for side in [-1,1]:
        path = [(side*x,y,z) for x,y,z in [
            (.105,.066,.978),(.125,.055,1.052),(.143,.051,1.13),(.15,.07,1.215),
            (.146,.087,1.292),(.144,.076,1.343),(.149,.044,1.389),
            (.143,-.015,1.407),(.137,-.077,1.372),(.119,-.105,1.311),
            (.083,-.12,1.221),(.045,-.117,1.135)]]
        torso.tube(path,[(.017,.005)]*len(path),FABRIC,6)
        torso.tube([path[4],Vector(path[4]).lerp(Vector(path[5]),.36)],
                   [(.02,.008),(.02,.008)],ALLOY,8)
    torso.tube([(-.023,.111,.971),(.023,.111,.971)],[(.007,.016)]*2,ALLOY,8)
    # Eight swept shutter leaves on both the chest patch and the back yoke.
    for side,cx,cy,cz,r in [(1,-.083,.115,1.305,.031),(-1,0,-.136,1.292,.05)]:
        for i in range(8):
            a = i*TAU/8
            corners = [(a,r),(a+.69,r),(a+1.30,r*.39),(a+.74,r*.39)]
            k = len(torso.vertices)
            for theta,rad in corners:
                dx,dz = rad*math.cos(theta),rad*math.sin(theta)
                torso.vertices.append((cx+dx,cy+(.35*dx if side==1 else 0),cz+dz))
            order = [0,3,2,1] if side==1 else [0,1,2,3]
            torso.face([k+i for i in order], INK,[(0,0),(1,0),(1,1),(0,1)])

    head = part("Head",(0,0,1.431),torso)
    head.loft(0,[(1.427,.026,.069,.069),(1.457,.03,.091,.093),(1.49,.015,.114,.111),
                 (1.55,-.001,.128,.13),(1.62,-.009,.127,.132),(1.677,-.018,.109,.116),
                 (1.707,-.016,.078,.085),(1.723,-.013,.029,.038)],
              lambda j,i: GASKET if j<2 else ORANGE if i in (4,5,14,15) else IVORY,20)
    # Compound-curved panoramic visor tapers down at the chin and into the temples.
    rows = []
    for z,w,d,rise in [(1.496,.117,.135,.044),(1.507,.122,.142,.039),
                        (1.56,.133,.151,.006),(1.608,.134,.147,-.015),(1.622,.129,.138,-.02)]:
        rows.append([(w*math.sin(a),-.005+d*math.cos(a),z+rise*abs(math.sin(a))**2)
                     for a in np.linspace(1.70,-1.70,19)])
    head.rings(rows,lambda j,i: GASKET if j in (0,3) else GLASS,False)
    for s in [-1,1]:
        head.tube([(s*.117,-.028,1.555),(s*.134,-.028,1.555),(s*.138,-.028,1.555)],
                  [(.043,.043),(.043,.043),(.034,.034)],lambda j,i: GASKET if j==0 else ALLOY,14)

    for s,tag in [(-1,"L"),(1,"R")]:
        x = s*.097
        hip = part("Hip"+tag,(x,0,.86),pelvis)
        hip.loft(x,[(.447,.014,.066,.074),(.48,.015,.077,.082),(.516,.01,.079,.085),
                    (.58,.001,.083,.096),(.68,-.009,.094,.110),(.78,-.014,.101,.115),
                    (.838,-.012,.101,.103),(.884,-.004,.079,.084)],
                 lambda j,i: FABRIC if j==0 or (i+(6 if s<0 else 0))%12 in (0,11) else ORANGE)
        # Gusseted side pockets with a bound flap and contrast topstitch.
        hip.tube([(x+s*.066,-.009,.591),(x+s*.081,-.014,.614),
                  (x+s*.087,-.018,.697),(x+s*.083,-.017,.717)],
                 [(.015,.033),(.022,.053),(.023,.055),(.018,.05)],FABRIC,8)
        hip.tube([(x+s*.091,-.017,.675),(x+s*.093,-.017,.69),(x+s*.087,-.017,.717)],
                 [(.015,.043),(.018,.055),(.019,.05)],ORANGE,8)
        hip.tube([(x+s*.04,.074,.505),(x+s*.053,.08,.562),(x+s*.061,.079,.648),
                  (x+s*.066,.078,.72),(x+s*.073,.074,.801)],
                 [(.003,.002)]*5,PAINT,6)
        knee = part("Knee"+tag,(x,.011,.459),hip)
        knee.loft(x,[(.081,0,.043,.054),(.117,-.004,.052,.064),(.21,-.013,.055,.072),
                     (.299,-.023,.07,.083),(.378,-.005,.078,.082),(.434,.01,.069,.076),
                     (.477,.015,.064,.067),(.49,.008,.045,.055)],
                  lambda j,i: IVORY if j in (2,3,4) and i in range(0,6) else GASKET)
        knee.loft(x,[(.399,.052,.048,.039),(.424,.061,.068,.044),(.46,.061,.069,.04),
                     (.482,.049,.047,.033)],IVORY)
        # Laminated spring diverges behind the calf, arcs back under the heel.
        knee.tube([(x,-.045,.384),(x,-.101,.346),(x,-.133,.287),(x,-.16,.194),
                   (x,-.172,.115),(x,-.158,.065),(x,-.132,.038),(x,-.099,.026),(x,-.073,.027)],
                  [(.052,.012),(.049,.013),(.038,.011),(.031,.01),(.029,.011),
                   (.029,.012),(.03,.011),(.031,.01),(.03,.009)],IVORY,8)
        knee.tube([(x,-.044,.185),(x,-.118,.095),(x,-.141,.071)],
                  [(.026,.024),(.014,.014),(.019,.018)],ALLOY,8)
        for z,y,w,d in [(.198,-.011,.058,.073),(.34,-.013,.077,.084)]:
            knee.loft(x,[(z,y,w,d),(z+.005,y,w+.002,d+.002),(z+.021,y,w+.001,d+.001)],
                      GASKET)
        # Exposed transverse mounting pin, floating knee cup and lower shock collar.
        knee.tube([(x+s*.056,.005,.443),(x+s*.073,.005,.443),(x+s*.078,.005,.443)],
                  [(.03,.03),(.03,.03),(.024,.024)],ALLOY,12)
        knee.tube([(x+s*.078,.005,.443),(x+s*.08,.005,.443)],
                  [(.011,.011)]*2,INK,6)
        knee.tube([(x,-.061,.164),(x,-.092,.125)],[(.027,.026),(.022,.022)],GASKET,8)
        ankle = part("Ankle"+tag,(x,0,.087),knee)
        ankle.loft(x,[(.002,.047,.068,.131),(.012,.046,.076,.139),(.029,.044,.077,.14),
                      (.048,.043,.077,.137),(.07,.032,.069,.116),(.085,.006,.056,.08),
                      (.111,0,.049,.061)],lambda j,i: PAINT if j==0 else GASKET if j in (1,2) else IVORY)
        for y,z in [(.069,.075),(.098,.064)]:
            ankle.tube([(x-.063,y,z-.025),(x-.045,y,z-.008),(x,y,z+.005),
                        (x+.045,y,z-.008),(x+.063,y,z-.025)],[(.007,.009)]*5,FABRIC,6)
        arm = part("Arm"+tag,(s*.186,-.005,1.359),torso)
        elbow = (s*.233,.034,1.10)
        arm.tube([(s*.173,-.007,1.364),(s*.202,-.004,1.344),(s*.218,.002,1.299),
                  (s*.221,.014,1.24),(s*.226,.025,1.164),elbow],
                 [(.058,.067),(.082,.082),(.082,.078),(.065,.066),(.05,.055),(.052,.053)],
                 lambda j,i: IVORY if j<2 else ORANGE if j==2 else FABRIC)
        fore = part("Elbow"+tag,elbow,arm)
        wrist = (s*.067+.049,.245+(1-s)*.024,1.16)
        mid = Vector(elbow).lerp(Vector(wrist),.48)
        fore.tube([elbow,Vector(elbow).lerp(mid,.32),mid,Vector(mid).lerp(Vector(wrist),.84),wrist],
                  [(.047,.048),(.061,.064),(.057,.054),(.041,.043),(.045,.042)],
                  lambda j,i: FABRIC if j==0 else GASKET if j==3 else IVORY)
        fore.tube([wrist,(wrist[0],wrist[1]+.046,1.163),(wrist[0]*.8+.01,wrist[1]+.07,1.171)],
                  [(.044,.038),(.043,.041),(.033,.032)],GASKET)
    gun = part("Gun",(.055,.19,1.188),torso)
    def barrel(node, profile, tile, n=16):
        node.tube([(.055,y,1.193+dz) for y,w,d,dz in profile],[(w,d) for y,w,d,dz in profile],tile,n)
    barrel(gun,[(.139,.032,.037,0),(.157,.067,.077,0),(.194,.087,.092,0),
                (.252,.092,.093,0),(.294,.082,.082,0),(.317,.055,.056,0)],
           lambda j,i: GASKET if i in (2,3,4,5,6) and j in (2,3) else IVORY)
    barrel(gun,[(.293,.059,.061,0),(.323,.064,.064,0),(.362,.046,.048,0),
                (.401,.048,.048,0),(.432,.059,.056,0),(.454,.064,.06,0),
                (.495,.063,.058,0),(.512,.045,.045,0),(.532,.042,.042,0)],lambda j,i:
           IVORY if j in (4,5) else ALLOY if j in (1,7) else INK)
    core = part("GunCore",(.055,.36,1.193),gun)
    barrel(core,[(.35,.05,.05,0),(.359,.052,.053,0),(.403,.052,.053,0),(.409,.05,.05,0)],0)
    barrel(core,[(.5322,.03,.03,0),(.533,.03,.03,0)],0)
    for i in range(3):
        a = TAU*i/3+math.pi/2
        gun.tube([(.055+math.cos(a)*r,y,1.193+math.sin(a)*r) for y,r in
                  [(.461,.052),(.485,.072),(.519,.08),(.557,.077),(.58,.062)]],
                 [(.012,.013),(.013,.014),(.009,.011),(.007,.008),(.002,.003)],GASKET,7)
    b.export([section.build(glow if section==core else mat) for section in sections],"avatar")
