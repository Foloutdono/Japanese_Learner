"""夢の湖 — Dream lake's place, modelled and lit in Blender (plan 360).

The lakeside station Today's prints and the ambiance are about: a tiled
platform with its sign standing on it, one slim beam crossing the water on
its piers, a maglev coming in along the curve with people in it, and the
real Fuji over the far shore. The train and its beam are maglev.py's, the
people folk.py's, the land its own survey's (land.py); the sky is sky.cpp's
with clouds.py's clouds on it, looked at from the same camera; the sign's
face is sign.html's.

    scene.py OUT W H SAMPLES DAY key=value ...

It is called by build.mjs from the folder the sign and the two skies are
in, and writes two ints and linear floats, top row first, which art.py
finishes. x right, y forward, z up, in metres; the water is z = 0.

The lake moves in the app, so the same place is also drawn in parts, each
over nothing, that the app lays one on the other (part=, with its alpha):

    far      what the train runs before: Fuji, the shore, the lake and its
             mills (their rotors are the app's to turn), the beam on its piers
    town0-2  the far shore's windows, in three hands, to shine by turns
    near     what it runs behind: the platform and all that stands on it
    water    the lake alone, cut out round what stands in it, at the wave's
             time t
    cast     what the place takes of the train's light, were the line all
             train, in the dark
    side     a car (lead=1, the first) as its side is seen through a window
             stood on it, its glass see-through
    inside   what is in it, at two depths, each on a plane of its own: the
             near seats and their people (near), all the rest (far). `kind`
             is who rides in it, `pose` a moment or the next
    flat     the whole of it on one plane, for what the water gives back
    nose     its nose, at the places nose.txt says, one under the other
"""
import math
import os
import pickle
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import land
import maglev

OUT, W, H, SPP, DAY = sys.argv[1], *(int(v) for v in sys.argv[2:6])
DAY = bool(DAY)
# The frame: f and hz as sky.cpp has them. The rest is where a thing stands
# in it, so that nothing of the screen drawn over the picture hides it.
K = dict(f=.5, hz=.665, sx=.5, sy=.267, eye=4., edge=10.5, sign=2.0, signy=7.3, yaw=17., lamp=-2.9, lampy=7.4, lampz=2.95, signz=.98,
         head=6., cars=7, fuji=1050., tall=1.45, bench=0., benchy=7.6, mills=-.13, turned=0., off=0., moon=.62, dusk=.80, warm=1., lead=0, rear=0, kind=0, pose=0, part='', t=0., top=0., foot=1.)
K.update((k, v if k == 'part' else float(v)) for k, v in (a.split('=') for a in sys.argv[6:]))
P = type('P', (), K)
FLOOR = 2.35     # the platform's: a grown-up's height under the eye
# The key: a moon, or a sun, up on our right and a little behind us. One light
# for all of it: sky.cpp's clouds have the same.
KEY = (.80, -.30, .52)


def lin(h):
    return tuple(((v / 255 + .055) / 1.055) ** 2.4 if v > 10 else v / 255 / 12.92 for v in (h >> 16 & 255, h >> 8 & 255, h & 255))


def pick(day, night):
    return day if DAY else night


CAST = P.part == 'cast'
AIR = (0, 0, 0) if CAST else lin(pick(0xb4defa, 0x3d7fbe))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = np.random.default_rng(5)


# ── noise, for what is grown rather than built ──

def value(x, y, seed=0):
    def h(i, j):
        n = np.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453
        return n - np.floor(n)
    i, j = np.floor(x), np.floor(y)
    u, v = x - i, y - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v


def fbm(x, y, octaves=5, seed=0):
    s, a, n = 0, .5, 0
    for o in range(octaves):
        s, n = s + a * value(x * 2 ** o, y * 2 ** o, seed + o), n + a
        a *= .5
    return s / n


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def once(name, make, *sources):
    """What takes long to work out and is the same for every part: made once
    in the work folder, and again when what makes it changes."""
    at = [os.path.getmtime(m.__file__) for m in sources]
    file = f'{name}.pickle'
    if os.path.exists(file):
        with open(file, 'rb') as f:
            was, made_ = pickle.load(f)
        if was == at:
            return made_
    made_ = make()
    with open(f'{OUT}.{file}', 'wb') as f:
        pickle.dump((at, made_), f, 5)
    os.replace(f'{OUT}.{file}', file)
    return made_


# ── materials ──

def image(name, data=True):
    im = bpy.data.images.load(name)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    return im


class Mat:
    """A material's nodes, by name, closed by the air in front of it."""

    def __init__(self, name, air=1 / 2600):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.air = air

    def node(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            self.put(n.inputs[k], v)
        return n

    def put(self, socket, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, socket)
        elif isinstance(v, (tuple, list)) and socket.type == 'RGBA' and len(v) == 3:
            socket.default_value = (*v, 1)
        else:
            socket.default_value = v

    def math(self, op, a, b=0.):
        return self.node('ShaderNodeMath', {0: a, 1: b}, operation=op).outputs[0]

    def mix(self, fac, a, b):
        n = self.node('ShaderNodeMix', data_type='RGBA')
        self.put(n.inputs[0], fac)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def close(self, shader):
        ray = self.node('ShaderNodeLightPath').outputs['Ray Length']
        fac = self.math('SUBTRACT', 1., self.math('EXPONENT', self.math('MULTIPLY', ray, -self.air)))
        far = self.node('ShaderNodeEmission', {'Color': AIR, 'Strength': 1.})
        mixed = self.node('ShaderNodeMixShader', {0: fac, 1: shader, 2: far.outputs[0]})
        self.t.links.new(mixed.outputs[0], self.node('ShaderNodeOutputMaterial').inputs[0])
        return self.m

    def plain(self, color, rough=.5, **more):
        keys = {'Base Color': color, 'Roughness': rough}
        keys.update({k.replace('_', ' '): v for k, v in more.items()})
        return self.close(self.node('ShaderNodeBsdfPrincipled', keys).outputs[0])

    def picture(self, name, data=False, uv=None, ext='EXTEND'):
        n = self.node('ShaderNodeTexImage', {'Vector': uv} if uv else None, extension=ext, interpolation='Cubic')
        n.image = image(name, data)
        return n.outputs[0]


def grey(name, h, rough=.6, metal=0.):
    return Mat(name).plain(lin(h), rough, Metallic=metal)


# ── meshes ──

def solid(name, verts, faces):
    """A mesh's own data: its faces a grid of quads, or a list of any."""
    me = bpy.data.meshes.new(name)
    v = np.asarray([tuple(a) for a in verts] if not isinstance(verts, np.ndarray) else verts, 'f4')
    sizes = np.full(len(faces), faces.shape[1]) if isinstance(faces, np.ndarray) else np.array([len(f) for f in faces])
    loops = np.asarray(faces).ravel() if isinstance(faces, np.ndarray) else np.concatenate([np.asarray(f) for f in faces])
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', v.ravel())
    me.loops.add(len(loops))
    me.loops.foreach_set('vertex_index', loops.astype('i4'))
    me.polygons.add(len(sizes))
    me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(sizes)[:-1]].astype('i4'))
    me.update(calc_edges=True)
    return me


def mesh(name, verts, faces, mat=None, soft=False, uv=None, colors=None):
    me = solid(name, verts, faces)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    if mat:
        for m in mat if isinstance(mat, list) else [mat]:
            me.materials.append(m)
    if soft:
        me.shade_smooth()
    if uv is not None:
        layer = me.uv_layers.new(name='UVMap')
        idx = np.empty(len(me.loops), 'i4')
        me.loops.foreach_get('vertex_index', idx)
        layer.data.foreach_set('uv', np.asarray(uv, 'f4')[idx].ravel())
    if colors is not None:
        layer = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        layer.data.foreach_set('color', np.concatenate([colors, np.ones((len(colors), 1))], 1).astype('f4').ravel())
    return ob


def lattice(nu, nv):
    a = np.arange(nu * nv).reshape(nu, nv)
    return np.stack([a[:-1, :-1], a[1:, :-1], a[1:, 1:], a[:-1, 1:]], -1).reshape(-1, 4)


def box(name, lo, hi, mat, bevel=0., at=None):
    x, y, z = zip(lo, hi)
    v = [(a, b, c) for a in x for b in y for c in z]
    ob = mesh(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat)
    if bevel:
        b = ob.modifiers.new('b', 'BEVEL')
        b.width, b.segments = bevel, 3
        ob.data.shade_smooth()
        ob.modifiers.new('n', 'WEIGHTED_NORMAL')
    if at is not None:
        ob.matrix_world = at
    return ob


def rod(name, path, r, mat, at=None, sides=12):
    """A tube along points, of one radius or of one at each."""
    path = [Vector(p) for p in path]
    r = r if isinstance(r, tuple) else (r,) * len(path)
    v, f = [], []
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
        b = d.cross(a)
        v += [p + (a * math.cos(t) + b * math.sin(t)) * r[i] for t in np.linspace(0, 2 * math.pi, sides, endpoint=False)]
    for i in range(len(path) - 1):
        f += [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for k in range(sides)]
    f += [tuple(range(sides)), tuple(range((len(path) - 1) * sides, len(path) * sides))]
    ob = mesh(name, v, f, mat, soft=True)
    if at is not None:
        ob.matrix_world = at
    return ob


def ball(name, c, r, mat, seg=32):
    t, p = np.meshgrid(np.linspace(0, math.pi, seg // 2 + 1), np.linspace(0, 2 * math.pi, seg + 1), indexing='ij')
    v = np.stack([c[0] + r * np.sin(t) * np.cos(p), c[1] + r * np.sin(t) * np.sin(p), c[2] + r * np.cos(t)], -1).reshape(-1, 3)
    return mesh(name, v, lattice(seg // 2 + 1, seg + 1), mat, soft=True)


# ── the line: where it runs ──

STEP = .25
S = np.arange(-60, 420, STEP)
TURN = np.radians(np.clip(62 - .30 * S, 9, 80))
XS = np.cumsum(np.cos(TURN)) * STEP
YS = np.cumsum(np.sin(TURN)) * STEP
i0 = int(60 / STEP)
XS, YS = XS - XS[i0] - 11.5 - P.off, YS - YS[i0] + 17.5
# Turned, it comes in from the left and goes by on the right.
if P.turned:
    XS, TURN = -XS, math.pi - TURN
NEAR = 1 if P.turned else -1          # which of the train's sides we see


def line(s, side=0., z=0.):
    """The point s metres along the line, `side` to its right (toward us)."""
    x, y, t = (np.interp(s, S, a) for a in (XS, YS, TURN))
    return np.stack(np.broadcast_arrays(x + side * np.sin(t), y - side * np.cos(t), np.asarray(z, float)), -1)


def frame(s, z=0.):
    """A matrix standing on the line at s: y back along it, x to its right."""
    t = float(np.interp(s, S, TURN))
    m = Matrix.Rotation(t - math.pi / 2, 4, 'Z')
    m.translation = Vector(line(s, 0, z).tolist())
    return m


def ribbon(name, s, sides, zs, mat, soft=False):
    """A strip along the line through a run of (side, z)."""
    v = np.concatenate([line(s, a, b)[None] for a, b in zip(sides, zs)]).transpose(1, 0, 2).reshape(-1, 3)
    return mesh(name, v, lattice(len(s), len(sides)), mat, soft=soft)


# ── the beam it runs on ──

SPAN_, TOPZ = 26., 3.70          # from pier to pier, and the beam's top


def guideway():
    """One slim beam over the water, deeper where it stands on its piers, and
    the lines the train is held by along its sides."""
    def concrete(name, tint, stain):
        m = Mat(name)
        uv = m.node('ShaderNodeUVMap').outputs[0]
        cast = m.picture(os.path.join(os.environ['DREAM_SOURCES'], 'tex/c34/Concrete034_2K-JPG_Color.jpg'), False, uv, 'REPEAT')
        stone = m.node('ShaderNodeHueSaturation', {'Saturation': .35, 'Value': 1., 'Color': cast}).outputs[0]
        stone = m.node('ShaderNodeMix', {0: .74, 6: stone, 7: (*lin(tint), 1)}, data_type='RGBA', blend_type='MULTIPLY').outputs[2]
        where = m.node('ShaderNodeNewGeometry').outputs['Position']
        z = m.node('ShaderNodeSeparateXYZ', {0: where}).outputs[2]
        # Rain has run down it, and the lake has wetted its foot.
        streak = m.node('ShaderNodeTexNoise', {'Vector': m.node('ShaderNodeMapping', {'Vector': uv, 'Scale': (9., .45, 1.)}).outputs[0], 'Scale': 2.2, 'Detail': 5.}).outputs[0]
        streak = m.node('ShaderNodeMapRange', {'Value': streak, 1: .46, 2: .72, 3: 0., 4: stain}).outputs[0]
        foot = m.node('ShaderNodeMapRange', {'Value': m.math('ADD', z, m.math('MULTIPLY', streak, -.8)), 1: .05, 2: .42, 3: .72, 4: 0.}).outputs[0]
        stone = m.mix(streak, stone, lin(pick(0x7d8790, 0x51606f)))
        stone = m.mix(foot, stone, lin(pick(0x3c4c4a, 0x223036)))
        bump = m.node('ShaderNodeBump', {'Height': cast, 'Strength': .12, 'Distance': .02}).outputs[0]
        return m.plain(stone, m.node('ShaderNodeMapRange', {'Value': foot, 1: 0., 2: .72, 3: .62, 4: .16}).outputs[0], Normal=bump)
    stone = concrete('stone', pick(0xf6f8fa, 0xe6eef8), .30)
    pier = concrete('pier', pick(0xf1f4f6, 0xdfe8f3), .42)
    steel = grey('steel', pick(0xc2ccd6, 0xaebccb), .24, 1.)
    dark = grey('joint', 0x141b24, .8)
    b = maglev.BEAM
    s = np.arange(-58, 330, .25)
    q = np.abs((s / SPAN_ + .5) % 1 - .5) * SPAN_                      # from the nearest pier
    deep = 1.22 + .86 * np.clip(1 - q / (SPAN_ / 2), 0, 1) ** 2.1       # over it, deeper
    low = TOPZ - deep
    # Its section: chamfered at the head, drawn in at the foot.
    rows = [(-b + .05, TOPZ), (-b, TOPZ - .05), (-b, TOPZ - .34), (-b + .06, TOPZ - .40), (-b + .06, None, .30), (-b + .20, None, 0.),
            (b - .20, None, 0.), (b - .06, None, .30), (b - .06, TOPZ - .40), (b, TOPZ - .34), (b, TOPZ - .05), (b - .05, TOPZ), (-b + .05, TOPZ)]
    pts, along, run = [], [], 0.
    for i, r in enumerate(rows):
        z = np.full(len(s), r[1]) if r[1] is not None else low + r[2]
        pts.append(line(s, r[0], z))
        run += 0 if i == 0 else math.hypot(r[0] - rows[i - 1][0], .4)
        along.append(np.stack([s / 3.2, np.where(np.abs(r[0]) > .3, z, run) / 3.2], -1))
    v, uv = np.stack(pts, 1).reshape(-1, 3), np.stack(along, 1).reshape(-1, 2)
    ob = mesh('beam', v, lattice(len(s), len(rows)), stone, uv=uv)
    for e in (-1, 1):
        # The rail it is held by, let into the head, and a line of light in
        # the step under it.
        ribbon(f'guide {e}', s, [e * a for a in (b + .004, b + .03, b + .03, b + .004)], [TOPZ - a for a in (.12, .12, .27, .27)], steel)
        glow = Mat(f'thread {e}', 1 / 5200)
        glow = glow.close(glow.node('ShaderNodeEmission', {'Color': lin(pick(0xd8f6ff, 0x9fe6ff)), 'Strength': 0. if CAST else pick(1.0, 3.2)}).outputs[0])
        ribbon(f'thread {e}', s, [e * a for a in (b - .035, b - .035)], (TOPZ - .435, TOPZ - .47), glow)
    for k in range(-2, 13):
        at = frame(k * SPAN_)
        # One length of beam to the next.
        box(f'joint {k}', (-b - .002, -.005, TOPZ - 2.0), (b + .002, .005, TOPZ - .02), grey('groove', pick(0x6f7a84, 0x27323f), .9), 0., at)
        # The pier: a stem that opens like a stalk into the cradle the beam
        # lies in, and a foot the ice and the boats keep off.
        h = np.linspace(-1.2, 1, 34)
        top = TOPZ - 2.10
        rows_ = []
        t = np.linspace(0, 2 * math.pi, 49)
        for g in h:
            z = g * top if g > 0 else g
            f = max(g, 0.)
            wx = .46 + .42 * f ** 3.2 + .10 * (1 - min(1, f * 3)) ** 2
            wy = .30 + .66 * f ** 3.6 + .06 * (1 - min(1, f * 3)) ** 2
            n = 2.6
            rows_.append(np.stack([wx * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / n), wy * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / n), np.full_like(t, z)], -1))
        v = np.array(rows_)
        uv = np.stack(np.broadcast_arrays(t[None] * .16, v[..., 2] / 3.2), -1).reshape(-1, 2)
        ob = mesh(f'pier {k}', v.reshape(-1, 3), lattice(len(h), len(t)), pier, soft=True, uv=uv)
        ob.matrix_world = at
        box(f'cap {k}', (-.90, -.98, top - .02), (.90, .98, top + .13), pier, .05, at)
        for e in (-.36, .36):
            box(f'bearing {k}', (e - .16, -.6, top + .10), (e + .16, .6, top + .32), dark, .02, at)
        rod(f'collar {k}', [(0, 0, -.10), (0, 0, .16)], .74, pier, at, 40)


# ── the train ──

LEN, APART = maglev.LEN, maglev.LEN + maglev.GAP
WARM = (1, .78, .50)


def paint(lead):
    """The shell: its paint, its black glass, and its panes, which one sees
    in through. From within it is lined."""
    name = 'lead' if lead else 'car'
    maps = once(f'paint-{name}', lambda: maglev.paint(lead), maglev)
    for k, a in maps.items():
        a = a if a.ndim == 3 else np.repeat(a[..., None], 3, 2)
        keep(f'{name}-{k}', a[::-1])
    m = Mat(name)
    uv = m.node('ShaderNodeUVMap').outputs[0]

    def tex(k):
        t = m.node('ShaderNodeTexImage', {'Vector': uv}, extension='EXTEND', interpolation='Cubic')
        t.image = bpy.data.images[f'{name}-{k}']
        return t.outputs[0]
    bump = m.node('ShaderNodeBump', {'Height': m.math('MULTIPLY', tex('seams'), -1.), 'Strength': .5, 'Distance': .012}).outputs[0]
    color = tex('colour')
    skin = m.node('ShaderNodeBsdfPrincipled', {'Base Color': color, 'Roughness': tex('rough'), 'Coat Weight': .9, 'Coat Roughness': .025, 'Normal': bump, 'Coat Normal': bump,
                                               'Emission Color': lin(0xb6ff3c), 'Emission Strength': m.math('MULTIPLY', tex('lit'), 0. if CAST else pick(1.6, 5.))}).outputs[0]
    fres = m.node('ShaderNodeFresnel', {'IOR': 1.62}).outputs[0]
    pane = m.node('ShaderNodeMixShader', {0: fres, 1: m.node('ShaderNodeBsdfTransparent', {'Color': pick((.80, .88, .90), (.86, .90, .92))}).outputs[0], 2: m.node('ShaderNodeBsdfGlossy', {'Color': (1., 1., 1.), 'Roughness': 0.}).outputs[0]}).outputs[0]
    wall = m.node('ShaderNodeBsdfDiffuse', {'Color': lin(0xe9e4da)}).outputs[0]
    clear = tex('clear')
    out = m.node('ShaderNodeMixShader', {0: clear, 1: skin, 2: pane}).outputs[0]
    # From within, by night, a pane gives the lit car back more than it shows
    # the lake: its people stand against the glow. The cab is kept dark.
    far_ = m.node('ShaderNodeBsdfTransparent', {'Color': (.85, .9, .92)}).outputs[0]
    if not DAY and not CAST:
        far_ = m.node('ShaderNodeMixShader', {0: m.math('MULTIPLY', m.math('GREATER_THAN', clear, .6), .84), 1: far_, 2: m.node('ShaderNodeEmission', {'Color': lin(0xe6ac66)}).outputs[0]}).outputs[0]
    within = m.node('ShaderNodeMixShader', {0: m.math('GREATER_THAN', clear, .2), 1: wall, 2: far_}).outputs[0]
    back = m.node('ShaderNodeNewGeometry').outputs['Backfacing']
    return m.close(m.node('ShaderNodeMixShader', {0: back, 1: out, 2: within}).outputs[0])


def cloth(name, pic=None, color=None, rough=.85):
    m = Mat(name)
    if pic is None:
        return m.plain(color, rough)
    t = m.node('ShaderNodeTexImage')
    t.image = bpy.data.images.load(pic, check_existing=True)
    bsdf = m.node('ShaderNodeBsdfPrincipled', {'Base Color': t.outputs[0], 'Alpha': t.outputs[1], 'Roughness': rough})
    return m.close(bsdf.outputs[0])


# The passengers: who they are, what they wear, and how they sit or stand
# (folk.py). `head` is how far each looks round, to its left, and down; `then`,
# a moment later (P.pose), for the app to have them turn.
def crowd():
    import folk as F
    f, m = dict(sex='female'), dict(sex='male')
    both = lambda way: (('L', way), ('R', way))
    lap, hang, phone = both(F.LAP), both(F.HANG), both(F.PHONE)
    sit, cross, rest = 'callharvey3d_sittingdefault', 'callharvey3d_sittinglegscrossed', 'callharvey3d_sittingnatural'
    seated = [
        dict(shape=f, wear=['toigo_female_suit', 'bob01'], skin_name='young_asian_female', pose=sit, arms=phone, head=(10, 12), phone='L', then=(44, 2)),
        dict(shape=m, wear=['toigo_male_suit_3', 'short02'], skin_name='young_asian_male', pose=rest, head=(38, 0), then=(-26, 6)),
        dict(shape=f, wear=['toigo_fisherman_sweater', 'toigo_wool_pants', 'toigo_blunt_bob_with_bangs'], skin_name='young_asian_female', pose=cross, head=(46, -4), then=(8, 10)),
        dict(shape=dict(sex='male', old=.4), wear=['male_casualsuit05', 'short04'], skin_name='middleage_asian_male', pose='anrico_sitting04'),
        dict(shape=dict(sex='female', old=.3), wear=['mindfront_kimono', 'rehmanpolanski_hair_bun_brown'], skin_name='middleage_asian_female', pose='milkman_sit_01a', head=(10, 4), then=(40, -2)),
        dict(shape=m, wear=['male_casualsuit02', 'short01'], skin_name='young_asian_male', pose=sit, arms=phone, head=(-6, 30), phone='R'),
        dict(shape=f, wear=['female_casualsuit01', 'ponytail01'], skin_name='young_asian_female', pose=rest, head=(-34, -6), then=(28, 0)),
        dict(shape=dict(sex='male', old=1.), wear=['toigo_male_suit_tie_and_jacket', 'short03'], skin_name='old_asian_male', pose=rest, head=(6, 30), then=(2, 36)),
        dict(shape=dict(sex='female', old=1.), wear=['female_casualsuit02', 'rehmanpolanski_hair_bun_brown'], skin_name='old_asian_female', pose=sit, arms=lap, head=(24, 6)),
        dict(shape=dict(sex='female', age='child'), wear=['female_casualsuit02', 'bob02'], skin_name='young_asian_female', pose=sit, arms=lap, head=(62, -4), then=(20, -14)),
        dict(shape=f, wear=['toigo_shift_dress', 'long01'], skin_name='young_asian_female', pose=cross, head=(30, 8), then=(-18, 2)),
        dict(shape=dict(sex='male', weight=.4), wear=['namuhekam_male_polo_shirt', 'male_casualsuit04', 'short01'], skin_name='middleage_asian_male', pose=rest, head=(-30, 0), then=(24, 4)),
        # The driver, who sits alone.
        dict(shape=m, wear=['toigo_male_suit_tie_and_jacket', 'short02'], skin_name='young_asian_male', pose=sit, arms=both(((.30, -1, .55), (-.12, .10, 1))), head=(12, 2)),
    ]
    stood = [
        dict(shape=m, wear=['toigo_male_double-breasted_suit', 'short02'], skin_name='young_asian_male', arms=(('L', F.STRAP), ('R', F.HANG)), head=(16, 4)),
        dict(shape=f, wear=['toigo_female_double-breasted_suit', 'long01'], skin_name='young_asian_female', arms=(('L', F.PHONE), ('R', F.HANG)), head=(8, 28), phone='L'),
        dict(shape=m, wear=['male_casualsuit03', 'short04'], skin_name='young_asian_male', arms=(('R', F.POLE), ('L', F.HANG)), head=(-40, -3)),
        dict(shape=f, wear=['female_casualsuit01', 'toigo_curled_under_bob'], skin_name='middleage_asian_female', arms=(('R', F.STRAP), ('L', F.HANG)), head=(-24, 0)),
        dict(shape=dict(sex='male', old=.6), wear=['toigo_suit_with_jacket_and_bowtie', 'short03'], skin_name='middleage_asian_male', arms=hang, head=(30, 6)),
    ]
    def made_(i, who):
        then = who.pop('then', None)
        if P.pose and then:
            who['head'] = then
        parts, held, foot = F.person(**who)
        out = []
        for n, v, faces, uv, pic in parts:
            me = solid(n, v, [f_[0] for f_ in faces])
            layer = me.uv_layers.new(name='UVMap')
            layer.data.foreach_set('uv', np.concatenate([uv[f_[1]] for f_ in faces]).astype('f4').ravel())
            me.shade_smooth()
            hair = n[:3] in ('bob', 'sho', 'lon', 'pon') or 'hair' in n or '_bob' in n
            me.materials.append(cloth(f'{n} {i}', pic, rough=.45 if hair else .6 if n == 'skin' else .9, color=(.05, .04, .04)))
            out.append(me)
        if held is not None:
            out.append(slab('phone', held + np.array([0, .01, .05]), (.036, .004, .075), PHONE_[0]))
            out.append(slab('screen', held + np.array([0, .018, .05]), (.032, .002, .070), PHONE_[1]))
        return out, foot
    glow = Mat('screen', 1e-6)
    PHONE_ = grey('phone', 0x10141a, .4), glow.close(glow.node('ShaderNodeEmission', {'Color': lin(0xbfe0ff), 'Strength': pick(1.2, 2.6)}).outputs[0])
    return [made_(i, w)[0] for i, w in enumerate(seated)], [made_(i + 20, w) for i, w in enumerate(stood)]


def slab(name, c, half, mat):
    v = [(c[0] + a * half[0], c[1] + b * half[1], c[2] + d * half[2]) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
    me = solid(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    me.materials.append(mat)
    return me


class Cars:
    """A car's meshes, made once: every car is the same, stood elsewhere."""

    def __init__(self):
        self.half, self.fit, self.crowd = {}, {}, None

    def shells(self, lead):
        if lead not in self.half:
            mat = paint(lead)
            h = (maglev.SPAN[1] - maglev.SPAN[0])
            out = []
            for e in (-1, 1):
                P = maglev.shell(lead, e)
                f = lattice(*P.shape[:2])
                f = f if e > 0 else f[:, ::-1]
                v = P.reshape(-1, 3)
                me = solid(f'shell {e}', v, f)
                layer = me.uv_layers.new(name='UVMap')
                idx = np.empty(len(me.loops), 'i4')
                me.loops.foreach_get('vertex_index', idx)
                uv = np.stack([v[:, 1] / LEN, (v[:, 2] - maglev.SPAN[0]) / h], 1)
                layer.data.foreach_set('uv', uv[idx].astype('f4').ravel())
                me.shade_smooth()
                me.materials.append(mat)
                # Which way it faces, from its own middle: out.
                n = np.empty(len(me.polygons) * 3, 'f4')
                me.polygons.foreach_get('normal', n)
                n = n.reshape(-1, 3)
                if (n[:, 0] * e).sum() < 0:
                    me.flip_normals()
                out.append(me)
            self.half[lead] = out
        return self.half[lead]

    def fittings(self, lead):
        """All that is in it and under it but its passengers: (mesh, which
        of what the app moves apart it belongs to)."""
        if lead in self.fit:
            return self.fit[lead]
        before = set(bpy.data.objects)
        F, end = maglev.FLOOR, LEN - (5.2 if lead else .12)
        P = maglev.lining(lead)
        under = grey('lining', pick(0x1c232c, 0x10161e), .8)
        mesh('lining', P.reshape(-1, 3), lattice(*P.shape[:2]), under, soft=False)
        floor_, cream, trim = grey('cabin floor', 0x5d6772, .5), grey('cream', 0xece7dc, .6), grey('trim', 0xc4ccd4, .3, .8)
        box('cabin floor', (-1.45, .10, F - .06), (1.45, end, F), floor_)
        box('ceiling', (-1.02, .10, 2.52), (1.02, end, 2.56), cream)
        for e in (-1, 1):
            m = Mat('strip', 1e-6)
            m = m.close(m.node('ShaderNodeEmission', {'Color': pick((1, .92, .80), (1, .77, .50)), 'Strength': 0. if CAST else pick(16., 34.)}).outputs[0])
            box('strip', (e * .58 - .09, .25, 2.495), (e * .58 + .09, end - .15, 2.515), m)
            rod('rail', [(e * .62, .3, 2.02), (e * .62, end - .3, 2.02)], .014, trim)
            box('rack', (e * 1.40 - .22, .45, 2.14), (e * 1.40 + .10, end - .4, 2.16), trim, .008)
        doors = maglev.LEAD_DOORS if lead else maglev.DOORS
        for d in doors:
            for y in (d - .14, d + maglev.DOOR + .14):
                for e in (-1, 1):
                    rod('pole', [(e * .80, y, F), (e * .80, y, 2.5)], .016, trim)
                    box('screen', (e * 1.18 - .28, y - .012, F + .1), (e * 1.18 + .28, y + .012, 1.36), cream, .01)
        # A strap to hold, every so often over the doors.
        loop = grey('strap', 0xf4f2ea, .5)
        for d in doors:
            for y in np.arange(d - .35, d + maglev.DOOR + .36, .28):
                for e in (-1, 1):
                    box('strap', (e * .62 - .010, y - .014, 1.86), (e * .62 + .010, y + .014, 2.02), loop)
                    a = np.linspace(0, 2 * math.pi, 15)
                    rod('loop', [(e * .62, y + .055 * math.cos(t), 1.805 + .055 * math.sin(t)) for t in a], .009, loop, sides=6)
        self.seats = {**getattr(self, 'seats', {}), lead: self.chairs(lead)}
        if lead:
            # The wall behind the driver, cut to the shell.
            x, z = maglev.section(65).T
            x, z = x[z > F] * .965, F + (z[z > F] - F) * .955
            mesh('bulkhead', np.stack([np.stack([e * x, np.full_like(x, end), z], -1) for e in (-1, 1)], 1).reshape(-1, 3), lattice(len(x), 2), grey('bulkhead', 0x2a323c, .7), soft=False)
            box('desk', (-.95, LEN - 3.0, F), (.95, LEN - 2.35, 1.22), grey('desk', 0x1d2733, .5), .12)
        # Each end: a wall, and the door to the next car, its glass dull: a clear
        # one mirrors the ceiling's strips, a white V in the last window.
        for y in (.08,) if lead else (.08, LEN - .08):
            wall = 'end wall' if y < 1 else 'front wall'
            box(wall, (-1.42, y - .02, F), (-.45, y + .02, 2.1), cream)
            box(wall, (.45, y - .02, F), (1.42, y + .02, 2.1), cream)
            box(wall, (-1.16, y - .02, 2.1), (1.16, y + .02, 2.5), cream)
            box(wall, (-.45, y - .01, F), (.45, y + .01, 2.1), grey('end door', 0xb4aca0, .6))
            box(wall, (-.24, y - .016, F + .55), (.24, y + .016, 1.98), grey('smoked', 0x3c4854, .7), .01)
        bellows = grey('bellows', 0x151c26, .9)
        # Round as the car is, and a hand smaller; pleated.
        x, z = maglev.section(33).T
        x, z = np.r_[x, -x[::-1][1:]] * .90, np.r_[z, z[::-1][1:]] * .93 + .02
        ys = np.linspace(.03, -maglev.GAP - .03, 25)
        pleat = 1 - .022 * (np.arange(25) % 2)
        for e in (-1, 1):
            half = np.sign(x) == e
            v = np.stack([np.stack([x[half] * k, np.full(half.sum(), y), z[half]], -1) for y, k in zip(ys, pleat)]).reshape(-1, 3)
            mesh('gangway' if e == NEAR else 'far gangway', v, lattice(len(ys), int(half.sum())), bellows)
        obs = [ob for ob in bpy.data.objects if ob not in before]
        # Each a mesh of its own, its modifiers done.
        now = bpy.context.evaluated_depsgraph_get()
        out = [(ob.name.split('.')[0], bpy.data.meshes.new_from_object(ob.evaluated_get(now)), ob.matrix_world.copy()) for ob in obs]
        bpy.data.batch_remove(obs)
        self.fit[lead] = out
        return out

    def chairs(self, lead):
        """Pairs of seats that face each other, one bay to a pane; and where
        in each a passenger sits: (x, y, which way it faces)."""
        fabric, cover, frame_ = grey('seat', 0x2f6f8f, .95), grey('head cover', 0xf5f2e8, .9), grey('seat frame', 0x8d99a6, .4, .6)
        F, places = maglev.FLOOR, []
        panes, _ = maglev.windows(lead)
        for a, b in panes:
            if b - a < 1.1:
                continue
            for y, way in ((a + .16, 1), (b - .16, -1)):
                for x in (-1.20, -.72, .72, 1.20):
                    box('seat', (x - .225, min(y, y + way * .50), F + .30), (x + .225, max(y, y + way * .50), F + .44), fabric, .045)
                    box('seat', (x - .225, y - .05, F + .36), (x + .225, y + .05, F + .98), fabric, .045)
                    box('head cover', (x - .20, y - .056, F + .82), (x + .20, y + .056, F + .985), cover, .04)
                    places.append((x, y + way * .20, way))
                box('seat frame', (-1.40, y - .03, F), (-.50, y + .03, F + .3), frame_)
                box('seat frame', (.50, y - .03, F), (1.40, y + .03, F + .3), frame_)
        return places

    def riders(self, lead, kind):
        """Who rides in it: (mesh, where). The same each time for a `kind`."""
        if self.crowd is None:
            self.crowd = crowd()
        seated, stood = self.crowd
        r, F_ = np.random.default_rng(100 + kind * 7 + (50 if lead else 0)), maglev.FLOOR
        self.fittings(lead)
        out, last = [], []
        for x, y, way in self.seats[lead]:
            near = abs(x) > 1
            if r.random() > (.80 if near else .42):
                continue
            pick_ = [i for i in range(len(seated) - 1) if i not in last[-6:]]
            i = int(r.choice(pick_))
            last.append(i)
            at = Matrix.Translation((x + r.uniform(-.02, .02), y, maglev.FLOOR + .555)) @ Matrix.Rotation(math.pi if way > 0 else 0, 4, 'Z') @ Matrix.Rotation(r.uniform(-.06, .06), 4, 'Z')
            # Whoever looks out looks out of its own window.
            if (x < 0) == (way > 0):
                at = at @ Matrix.Scale(1, 4)
            else:
                at = at @ Matrix.Scale(-1, 4, (1, 0, 0))
            out += [(me, at, x) for me in seated[i]]
        spots = []
        for d in (maglev.LEAD_DOORS if lead else maglev.DOORS):
            spots += [(-.55, d + .15), (-.10, d + .95), (.55, d + .45), (.62, d + 1.15), (-.95, d + .72)]
        for x, y in spots:
            if r.random() > .62:
                continue
            i = int(r.integers(len(stood)))
            me_, foot = stood[i]
            at = Matrix.Translation((x, y, maglev.FLOOR - foot)) @ Matrix.Rotation(r.uniform(-math.pi, math.pi), 4, 'Z')
            out += [(me, at, x) for me in me_]
        if lead:
            at = Matrix.Translation((.0, LEN - 3.75, F_ + .60)) @ Matrix.Rotation(math.pi, 4, 'Z')
            out += [(me, at, 0.) for me in seated[-1]]
        return out


cars = Cars()
LAMPS = maglev.LAMPS


def depth(x):
    """Which of a car's depths a thing `x` metres to its right is at."""
    return 'near' if x < -.3 else 'far'


def car(k, at, lead, inside=True, rear=False):
    """A car, stood at `at`, or the last of them turned about there (`rear`):
    its objects, by what the app moves apart."""
    at = at @ ABOUT if rear else at
    out = {}

    def put(kind, me, where=None):
        ob = bpy.data.objects.new(me.name, me)
        scene.collection.objects.link(ob)
        ob.matrix_world = at @ where if where is not None else at
        out.setdefault(kind, []).append(ob)
        return ob
    for me, side in zip(cars.shells(lead), ('shell', 'off')):
        put(side, me)
    for name, me, where in cars.fittings(lead):
        kind = 'cabin'
        if name in ('lining', 'gangway', 'far gangway', 'front wall'):
            kind = 'under' if name == 'gangway' else 'hidden'
        elif name in ('seat', 'head cover', 'seat frame', 'pole', 'strap', 'loop', 'rail', 'rack', 'screen'):
            x = np.empty(len(me.vertices) * 3, 'f4')
            me.vertices.foreach_get('co', x)
            kind = depth(x[::3].mean() + where.translation.x)
        put(kind, me, where)
    if inside:
        for me, where, x in cars.riders(lead, k % 2):
            put(depth(x), me, where)
    if lead:
        P = maglev.shell(True, -1)
        for q, z in LAMPS:
            p, n = maglev.surface(P, LEN - q, z)
            for e in (-1, 1):
                pe, ne = p * [-e, 1, 1], n * [-e, 1, 1]
                put('lamp' if (e > 0) == rear else 'far lamp', lamp(pe, ne, rear))
    return out


def lamp(p, n, rear=False):
    """A round lamp let into the nose: a chrome ring, a bright lens, red behind."""
    p, n = Vector(p.tolist()), Vector(n.tolist())
    lens = 'tail lens' if rear else 'lens'
    glass = bpy.data.materials.get(lens)
    if glass is None:
        glass = Mat(lens, 1e-5)
        hue, power = ((1., .05, .03), pick(3., 9.)) if rear else ((.86, .95, 1.), pick(5., 26.))
        glass = glass.close(glass.node('ShaderNodeEmission', {'Color': hue, 'Strength': 0. if CAST else power}).outputs[0])
        glass.name = lens
    r = maglev.LAMP
    a = rod('ring', [p - n * .05, p + n * .014], r, bpy.data.materials.get('ring') or named(grey('ring', 0xd8e2ec, .15, 1.), 'ring'), sides=36)
    b = rod('lens', [p - n * .02, p + n * .017], r * .80, glass, sides=36)
    for ob in (a, b):
        ob.data.shade_flat()
    with bpy.context.temp_override(active_object=a, selected_editable_objects=[a, b]):
        bpy.ops.object.join()
    me = a.data
    bpy.data.objects.remove(a)
    return me


def named(m, name):
    m.name = name
    return m


# The last car is a lead that looks the other way: turned about where it stands.
ABOUT = Matrix.Translation((0, LEN, 0)) @ Matrix.Rotation(math.pi, 4, 'Z')


def place(s0):
    """Where a car stands with its nose `s0` metres up the line."""
    a, b = Vector(line(s0 + 2.6, 0, TOPZ).tolist()), Vector(line(s0 + LEN - 2.6, 0, TOPZ).tolist())
    d = (a - b).normalized()              # the way it goes: toward us
    at = Matrix.Rotation(math.atan2(d.y, d.x) - math.pi / 2, 4, 'Z')
    at.translation = (a + b) / 2 - d * (LEN / 2)
    return at


def lamplight(at):
    """What its lamps throw ahead, and what comes off the beam under it."""
    if DAY:
        return []
    out = []
    for e in (-1, 1):
        l = bpy.data.lights.new('beam', 'SPOT')
        l.energy, l.spot_size, l.spot_blend, l.color, l.shadow_soft_size = 2600, .62, .9, (.90, .96, 1.), .25
        ob = bpy.data.objects.new('beam', l)
        scene.collection.objects.link(ob)
        ob.matrix_world = at @ Matrix.Translation((e * 1.0, LEN - .6, 1.0)) @ Vector((0, 1, -.075)).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
        out.append(ob)
    return out


def train():
    for k in range(int(P.cars)):
        at = place(P.head + k * APART)
        rear = k == P.cars - 1
        car(k, at, k == 0 or rear, rear=rear)
        if k == 0:
            lamplight(at)


# ── far off: Fuji, the hills of the other shore, its lights ──

def far():
    lit = Mat('lit', 1e-6)
    lit = lit.close(lit.node('ShaderNodeEmission', {'Color': lit.node('ShaderNodeVertexColor', layer_name='col').outputs[0]}).outputs[0])
    at = P.fuji / 4200
    v, c, wet = once(f'land-{at:.4f}-{P.tall}-{int(DAY)}', lambda: land.land(at, P.tall, DAY), land)
    v = v[..., :3] + np.array([0, 0, -.5])
    f = lattice(*v.shape[:2])
    f = f[~wet.ravel()[f].all(1)]
    mesh('shore', v.reshape(-1, 3), f, lit, soft=True, colors=c.reshape(-1, 3))
    # A town along the shore and up its first slopes: small white walls by
    # day, its windows by night, in three hands.
    x, y, z, r = land.streets(v, wet, rng)
    for k, (hue, power) in enumerate(((0xffc987, 34.), (0xffe6bd, 30.), (0xd9f0ff, 26.))):
        m = Mat(f'window {k}', 1e-5)
        m = m.close(m.node('ShaderNodeEmission', {'Color': lin(hue), 'Strength': power}).outputs[0]) if not DAY else grey(f'wall {k}', (0xf6fafc, 0xe9eef2, 0xdfe9f0)[k], .9)
        v_, f_ = [], []
        for i in range(k, len(x), 3):
            s = r[i] / 1080 * (rng.uniform(.30, .72) if not DAY else rng.uniform(.5, 1.2))
            w, up = (s, s) if not DAY else (s * 1.6, s)
            d = np.array([x[i], y[i]]) / math.hypot(x[i], y[i])
            a, n = np.array([d[1], -d[0]]), len(v_)
            p = np.array([x[i], y[i]]) - d * 12
            v_ += [(*(p + a * e * w), z[i] + h) for e, h in ((-1, 0), (1, 0), (1, 2 * up), (-1, 2 * up))]
            f_.append((n, n + 1, n + 2, n + 3))
        mesh(f'town {k}', v_, f_, m)


# Three mills out on the water, off to the side of Fuji: how far round from
# the first each is, how far off, and how it is turned at rest. Theirs is the
# one part that turns, so the app draws it (print/dreamLake.js, MILLS).
MILLS = ((0., 1500., 10.), (.080, 1850., 47.), (.152, 1660., 81.))
HUB, BLADE, FACING = 112., 62., .44


def mills():
    white = Mat('mill', 1 / 7000).plain(lin(0xf8fbfd), .5)
    for i, (round_, r, rest) in enumerate(MILLS):
        t = P.mills + round_
        d = np.array([t, 1.]) / math.hypot(t, 1.)
        x, y = d * r
        rod(f'mill {i}', [(x, y, -1), (x, y, HUB * .5), (x, y, HUB)], (3.2, 2.5, 1.8), white)
        # It looks at us, near enough, and into the wind.
        look = -math.atan2(d[0], d[1]) + FACING
        a, n = np.array([math.cos(look), math.sin(look), 0.]), np.array([math.sin(look), -math.cos(look), 0.])
        hub = np.array([x, y, HUB]) + n * 4
        ball(f'mill hub {i}', tuple(hub - n * 2), 3.2, white, 16)
        up = np.array([0., 0., 1.])
        for k in range(3):
            q = math.radians(rest + 120 * k)
            along, across = a * math.sin(q) + up * math.cos(q), a * math.cos(q) - up * math.sin(q)
            shape = ((0., -1.3, 1.3), (.12, -1.5, 3.6), (.3, -1.2, 2.9), (.7, -.8, 1.5), (1., -.2, .4))
            v = [tuple(hub + along * BLADE * s + across * e) for s, lo, hi in shape for e in (lo, hi)]
            mesh(f'rotor {i}{k}', v, [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(len(shape) - 1)], white)


# ── the lake ──

def lake():
    m = Mat('water', 1 / 5200)
    where = m.node('ShaderNodeNewGeometry').outputs['Position']
    away = m.node('ShaderNodeVectorMath', {0: where}, operation='LENGTH').outputs[1]
    fade = m.math('DIVIDE', 1., m.math('ADD', 1., m.math('MULTIPLY', away, .030)))
    # Drawn in parts, the lake is drawn at several times (t, in seconds): a
    # wave comes on toward us, and changes as it comes. The still one is its own.

    def rip(sx, sy, scale, detail, comes=0., turns=0.):
        at = m.node('ShaderNodeMapping', {'Vector': where, 'Location': (P.t * comes * .4 * sx, P.t * comes * sy, 0.), 'Scale': (sx, sy, 1.)}).outputs[0]
        when = {'W': P.t * turns} if P.part else {}
        return m.node('ShaderNodeTexNoise', {'Vector': at, **when, 'Scale': scale, 'Detail': detail, 'Roughness': .5}, noise_dimensions='4D' if P.part else '3D').outputs[0]
    # A long slow swell, the breeze's ripples on it, and still patches
    # where it does not reach.
    calm = m.node('ShaderNodeMapRange', {'Value': rip(.35, 1., .055, 2.), 1: .40, 2: .62, 3: .22, 4: 1.}).outputs[0]
    height = m.math('ADD', m.math('MULTIPLY', rip(.55, 1.5, .85, 3., .30, .16), calm), m.math('MULTIPLY', rip(.4, 1., .16, 2., .75, .05), 1.3))
    bump = m.node('ShaderNodeBump', {'Height': height, 'Strength': m.math('MULTIPLY', fade, pick(.44, .42)), 'Distance': .16}).outputs[0]
    fres = m.node('ShaderNodeFresnel', {'IOR': 1.36, 'Normal': bump}).outputs[0]
    tone = m.mix(m.node('ShaderNodeMapRange', {'Value': away, 1: 8., 2: 260.}).outputs[0], lin(pick(0x22b4d2, 0x0f5f8e)), lin(pick(0x1c84c8, 0x0b3f7c)))
    deep = m.node('ShaderNodeMixShader', {0: .5, 1: m.node('ShaderNodeEmission', {'Color': tone, 'Strength': 0. if CAST else pick(.75, .42)}).outputs[0], 2: m.node('ShaderNodeBsdfDiffuse', {'Color': tone}).outputs[0]}).outputs[0]
    gloss = m.node('ShaderNodeBsdfGlossy', {'Color': (1., 1., 1.), 'Roughness': m.node('ShaderNodeMapRange', {'Value': away, 1: 10., 2: 900., 3: .02, 4: .16}).outputs[0], 'Normal': bump}).outputs[0]
    m = m.close(m.node('ShaderNodeMixShader', {0: fres, 1: deep, 2: gloss}).outputs[0])
    mesh('lake', [(-9000, -40, 0), (9000, -40, 0), (9000, 9000, 0), (-9000, 9000, 0)], [(0, 1, 2, 3)], m)


# ── the platform, and what stands on it ──

def tiles():
    """Two by two gloss tiles and their joints, and a block of the yellow
    strip's domes: their colours, and their heights for the light."""
    n = 512
    y, x = np.mgrid[0:2 * n, 0:2 * n]
    joint = np.minimum(np.minimum(x % n, n - 1 - x % n), np.minimum(y % n, n - 1 - y % n))
    odd = (x // n + y // n) % 2 == 0
    tone = np.where(odd[..., None], lin(pick(0xe4eff6, 0xe3eff8)), lin(pick(0x6db8ea, 0x2c62b4)))
    tone = tone * (.97 + .06 * fbm(x / 170, y / 170, 4, 3))[..., None]
    grout = smooth(5, 2, joint)[..., None]
    floor = tone * (1 - grout) + np.array(lin(pick(0xb9cbd8, 0x5d7ca4))) * grout
    keep('floor', floor)
    keep('floor-h', np.repeat(smooth(1, 12, joint)[..., None], 3, 2))
    y, x = np.mgrid[0:n, 0:n]
    joint = np.minimum(np.minimum(x, n - 1 - x), np.minimum(y, n - 1 - y))
    c = n / 5
    r = np.hypot(x % c - c / 2, y % c - c / 2) / c
    dome = smooth(.36, .22, r)
    keep('strip', (np.array(lin(0xf7c92f)) * (.86 + .14 * dome)[..., None]) * (1 - .45 * smooth(5, 1, joint))[..., None])
    keep('strip-h', np.repeat((dome * smooth(1, 8, joint))[..., None], 3, 2))


def keep(name, a):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0], float_buffer=True, is_data=True)
    im.pixels.foreach_set(np.concatenate([a, np.ones((*a.shape[:2], 1))], 2).astype('f4').ravel())
    return im


def floor(name, x0, x1, y0, y1, size, gloss):
    m = Mat(name)
    uv = m.node('ShaderNodeUVMap').outputs[0]

    def tex(n):
        t = m.node('ShaderNodeTexImage', {'Vector': uv}, extension='REPEAT')
        t.image = bpy.data.images[n]
        return t.outputs[0]
    bump = m.node('ShaderNodeBump', {'Height': tex(f'{name}-h'), 'Strength': .16 if name == 'floor' else .6, 'Distance': .012}).outputs[0]
    mat = m.plain(tex(name), gloss, Normal=bump, Coat_Weight=pick(.55, .8) if name == 'floor' else .15, Coat_Roughness=.04)
    z = FLOOR
    mesh(name, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], mat, uv=[((a - x0) / size, (b - y1) / size) for a, b in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))])


def stood(x, y, build):
    """What `build` stands on the platform about (x, y), turned as the
    platform is: it goes away to the right as the line does (to the left,
    where the line does), so that all of it closes on one side with the
    beam. Seen square on, it was a stage before a painted lake."""
    was = set(bpy.data.objects)
    build()
    at = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(P.yaw) * (-1 if P.turned else 1), 4, 'Z')
    bpy.context.view_layer.update()
    for ob in set(bpy.data.objects) - was:
        ob.matrix_world = at @ ob.matrix_world


def platform():
    tiles()
    metal = grey('chrome', pick(0xe4edf4, 0xa9c0d8), .22, pick(.6, 1.))

    def deck():
        far_ = 60.
        kerb = grey('kerb', pick(0xeef4f7, 0xc4d6e8), .45)
        floor('floor', -far_, far_, -24, -1.05, 1.2, .22)
        floor('strip', -far_, far_, -1.05, -.65, .4, .5)
        # The kerb is laid in stones, whose joints go away with it.
        for k in range(-20, 20):
            box('kerb', (k * 1.8 + .006, -.65, FLOOR - .24), (k * 1.8 + 1.794, 0, FLOOR + .004), kerb, .02)
        box('line', (-far_, -.24, FLOOR), (far_, -.12, FLOOR + .008), grey('white', 0xffffff, .4))
        box('slab', (-far_, -.5, -1), (far_, -.18, FLOOR - .24), grey('slab', pick(0x9fb2c2, 0x4a6a90), .9))
    stood(0, P.edge, deck)

    def board():
        # The sign, on two legs, lit from within: read at a glance by who
        # stands before it.
        m = Mat('sign')
        uv = m.node('ShaderNodeUVMap').outputs[0]
        pic = m.picture('sign.png', False, uv)
        sign = m.plain(pic, .6, Emission_Color=pic, Emission_Strength=pick(.06, .80), Specular_IOR_Level=.2)
        w, tall, low = 1.08, .975, FLOOR + P.signz
        mesh('sign', [(-w, -.071, low), (w, -.071, low), (w, -.071, low + tall), (-w, -.071, low + tall)], [(0, 1, 2, 3)], sign, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
        box('case', (-w - .035, -.07, low - .035), (w + .035, .07, low + tall + .035), metal, .025)
        for e_ in (-.86, .86):
            rod('leg', [(e_, 0, FLOOR), (e_, 0, low + .02)], .042, metal, sides=20)
            rod('plate', [(e_, 0, FLOOR), (e_, 0, FLOOR + .03)], .11, metal, sides=24)
    stood(P.sign, P.signy, board)

    def lamp():
        # A globe of milk glass on a slim post.
        top = FLOOR + P.lampz
        rod('post', [(0, 0, FLOOR), (0, 0, top)], .045, metal, sides=20)
        rod('foot', [(0, 0, FLOOR), (0, 0, FLOOR + .42)], .085, metal, sides=24)
        rod('cup', [(0, 0, top - .05), (0, 0, top + .07)], .12, metal, sides=24)
        m = Mat('globe')
        milk = m.plain(lin(0xffffff), .12, Emission_Color=lin(pick(0xffffff, 0xffe2b0)), Emission_Strength=pick(.25, 7.), Coat_Weight=1.)
        globe = ball('globe', (0, 0, top + .25), .23, milk, 48)
        globe.visible_shadow = False         # the light below is inside it
        # A ball at the side of a wide frame is drawn out into an egg, as a lens
        # has it and no eye does: it is as much narrower, across the frame.
        way = Matrix.Rotation(math.radians(P.yaw) * (-1 if P.turned else 1), 4, 'Z')
        globe.matrix_world = way.inverted() @ Matrix.Diagonal((P.lampy / math.hypot(P.lamp, P.lampy), 1, 1, 1)) @ way
        if not DAY:
            # What it gives all round, and the pool it makes at its foot.
            for kind, power, color in (('POINT', 420, (1, .74, .42)), ('SPOT', 1500, (1, .64, .28))):
                glow = bpy.data.lights.new('glow', kind)
                glow.energy, glow.color, glow.shadow_soft_size = power, color, .24
                if kind == 'SPOT':
                    glow.spot_size, glow.spot_blend = 1.25, 1.
                ob = bpy.data.objects.new('glow', glow)
                scene.collection.objects.link(ob)
                ob.location = (0, -.1, top + .25)
    stood(P.lamp, P.lampy, lamp)

    def bench():
        wood = grey('wood', pick(0xe9f3f8, 0xcfe0ef), .35)
        for k in range(4):
            box('slat', (-.95, -.02 + k * .115, FLOOR + .43), (.95, .075 + k * .115, FLOOR + .47), wood, .012)
        for k in range(3):
            box('back', (-.95, .46 + k * .02, FLOOR + .56 + k * .125), (.95, .49 + k * .02, FLOOR + .655 + k * .125), wood, .012)
        for e_ in (-.75, .75):
            rod('bench leg', [(e_, .02, FLOOR), (e_, .02, FLOOR + .43), (e_, .42, FLOOR + .43), (e_, .53, FLOOR + .93)], .024, metal)
            rod('bench foot', [(e_, .42, FLOOR), (e_, .42, FLOOR + .43)], .024, metal)
    if P.bench:
        stood(P.bench, P.benchy, bench)


# ── the light, the camera ──

def floats(name):
    w, h = np.fromfile(name, '<i4', 2)
    return np.fromfile(name, '<f4', offset=8).reshape(h, w, 3)


def lights():
    dome = keep('dome', floats('env.bin')[::-1])
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    t = world.node_tree
    tex = t.nodes.new('ShaderNodeTexEnvironment')
    tex.image = dome
    bg = next(n for n in t.nodes if n.type == 'BACKGROUND')
    bg.inputs['Strength'].default_value = pick(.86, P.dusk)
    t.links.new(tex.outputs[0], bg.inputs['Color'])

    def sun(to, power, color, soft):
        l = bpy.data.lights.new('sun', 'SUN')
        l.energy, l.color, l.angle = power, color, soft
        ob = bpy.data.objects.new('sun', l)
        scene.collection.objects.link(ob)
        ob.rotation_euler = Vector(to).to_track_quat('Z', 'Y').to_euler()
        return ob
    disc = ((P.sx - .5) * W / H / P.f, 1, (P.hz - P.sy) / P.f)
    # The disc is before us, so it lights edges and the water; the rest is the
    # key's.
    ink, power = pick((1, .97, .9), (.62, .80, 1)), pick(1.2, 1.0)
    low = sun(disc, power, ink, .03)
    if P.turned:
        # In the public page's front it stands where the platform's gloss
        # throws it straight at us, a white hole in the floor: it keeps its
        # light, and a hundredth of its glint.
        low.visible_glossy = False
        sun(disc, power * .01, ink, .03).visible_diffuse = False
    sun(KEY, pick(2.6, P.moon), pick((1, .955, .87), (.70, .85, 1)), .03)


def settings(samples):
    scene.render.engine = 'CYCLES'
    scene.render.film_transparent = True
    scene.render.use_persistent_data = True     # the nose alone is thirty of them
    scene.render.resolution_percentage = 100
    c = scene.cycles
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, .02
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 5, 2, 3, 12
    c.sample_clamp_indirect, c.blur_glossy, c.caustics_reflective = 6., .3, False
    c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.seed = 1


def render(w, h):
    """The scene as it stands, w by h: linear floats, its alpha with them,
    top row first."""
    r = scene.render
    r.resolution_x, r.resolution_y = w, h
    r.image_settings.file_format, r.image_settings.color_depth, r.image_settings.color_mode = 'OPEN_EXR', '32', 'RGBA'
    r.filepath = OUT + '.exr'
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(OUT + '.exr')
    w, h = im.size
    px = np.empty(w * h * 4, 'f4')
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(h, w, 4)[::-1].copy()


def keep_floats(name, a):
    with open(name, 'wb') as f:
        np.array([a.shape[1], a.shape[0]], '<i4').tofile(f)
        a.astype('<f4').tofile(f)


def camera():
    cam = bpy.data.cameras.new('c')
    ob = bpy.data.objects.new('c', cam)
    scene.collection.objects.link(ob)
    scene.camera = ob
    cam.clip_start, cam.clip_end = .1, 40000
    return ob


def shoot(alpha=False):
    """The frame: all of it, or a band of it (`top` to `foot`)."""
    ob = camera()
    cam = ob.data
    ob.location, ob.rotation_euler = (0, 0, P.eye), (math.pi / 2, 0, 0)
    cam.sensor_fit, cam.sensor_height, cam.lens = 'VERTICAL', 24, 24 * P.f
    cam.shift_y = P.hz - .5
    settings(SPP)
    r = scene.render
    if P.top or P.foot < 1:
        r.use_border = r.use_crop_to_border = True
        r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = 0, 1, 1 - P.foot, 1 - P.top
    px = render(W, H)
    # A part keeps its alpha; the whole has the sky behind it, from the
    # same camera.
    if not alpha:
        px = px[..., :3] + floats('view.bin')[round(P.top * H):][:len(px)] * (1 - np.clip(px[..., 3:], 0, 1))
    keep_floats(OUT, px)


def onto(ob, corner, right, w, h):
    """Turn the camera `ob` so that what it takes is what is seen, from where
    the eye is, through a window stood up in the scene: its top left corner,
    which way its top edge runs, its width and its height, in metres. Laid
    back on that window, it is what the eye saw."""
    eye = Vector((0, 0, P.eye))
    u, v = Vector(right).normalized(), Vector((0, 0, 1))
    n = u.cross(v)                        # toward us
    if n.dot(eye - Vector(corner)) < 0:
        n = -n
    away = (eye - Vector(corner)).dot(n)
    mid = Vector(corner) + u * (w / 2) - v * (h / 2) - eye
    ob.matrix_world = Matrix((u, v, n)).transposed().to_4x4()
    ob.location = eye
    cam = ob.data
    cam.sensor_fit, cam.sensor_width, cam.lens = 'HORIZONTAL', 36, 36 * away / w
    cam.shift_x, cam.shift_y = mid.dot(u) / w, mid.dot(v) / w


# ── in parts ──

def made(build):
    """What a builder stands in the scene."""
    before = set(bpy.data.objects)
    build()
    return [ob for ob in bpy.data.objects if ob not in before and ob.type == 'MESH']


def spill(s0):
    """A car's light with no car: its windows', on both sides, and what comes
    out from under its skirt."""
    at = place(s0)
    for e in (-1, 1):
        for a, z0, z1, hue, power in ((1.50, 1.05, 2.05, WARM, 9.), (1.26, maglev.LOW - .02, maglev.LOW + .10, (.45, .85, 1.), 10.)):
            m = Mat('spill', 1e-6)
            m = m.close(m.node('ShaderNodeEmission', {'Color': hue, 'Strength': power}).outputs[0])
            ob = mesh('spill', [(e * a, .3, z0), (e * a, LEN - .3, z0), (e * a, LEN - .3, z1), (e * a, .3, z1)], [(0, 1, 2, 3)], m)
            ob.matrix_world = at
            ob.visible_camera = False


def parts():
    """One part of the place, over nothing. What is not in it is unseen by
    the camera alone: it is still in the light, the water and the tiles.
    The train is in none of them: it runs, in the app, before the beam it
    holds and behind the platform."""
    shore, water, line_, stand = made(far) + made(mills), made(lake), made(guideway), made(platform)
    for ob in shore:
        ob.hide_render = ob.name.startswith('rotor')
    town = [ob for ob in shore if ob.name.startswith('town')]
    seen = {'far': [ob for ob in shore if ob not in town or DAY] + water + line_, 'near': stand, 'cast': water + line_ + stand, 'water': water}.get(P.part)
    if seen is None:
        seen = [town[int(P.part[-1])]]
    for ob in shore + water + line_ + stand:
        ob.visible_camera = ob in seen
    if CAST:
        # Nothing shines but the train, and it is everywhere.
        scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.
        for ob in list(bpy.data.objects):
            if ob.type == 'LIGHT':
                bpy.data.objects.remove(ob)
            elif ob.name in ('sign', 'globe'):
                ob.data.materials.clear()
                ob.data.materials.append(grey('unlit', 0x8a94a0, .6))
        for k in range(-3, 9):
            spill(P.head + k * APART)
    if P.part == 'water':
        for ob in line_ + stand:
            ob.is_holdout, ob.visible_camera = True, True


# ── the train, for the app to run ──

# How the app stands its pictures up, on the car (dreamTrain.js has the
# same): its side, and across its nose. Each is its top left corner as we
# see it, which way its top edge runs, its width and its height.
TOP_, FOOT_ = maglev.TOP + .10, maglev.LOW - .06
SIDE = ((-maglev.HALF, LEN, TOP_), (0, -1, 0), LEN + maglev.GAP, TOP_ - FOOT_)
_a, _b = Vector((-maglev.HALF, LEN - 4.9, 0)), Vector((1.0, LEN + .1, 0))
_u = (_a - _b).normalized()
TIP = 2.4
FACE_W, FACE_BACK = 6.0, .55
FACE = (tuple(_a - _u * (FACE_W - FACE_BACK) + Vector((0, 0, TOP_))), tuple(_u), FACE_W, TOP_ - FOOT_)
# Its windows' band, and how far across the car each thing seen in them is
# taken to be: from their glass, what is on a plane behind it slides on it.
BAND = (2.13, .42)
DEPTHS = {'near': -1.0, 'far': 1.0}
SEEN = 16.                 # where on the line a car is when it is seen the best
BACK = 3.6                 # how far past its tail the eye looks, through it


def seen_on(ob, at, window, w, h):
    corner, right, wide, tall = window
    onto(ob, at @ Vector(corner), at.to_3x3() @ Vector(right), wide, tall)
    return render(w, h)


def studio():
    """The train alone, over nothing, in the light of the place: its nose at
    `n` places down the line (P.n), as each is seen from the platform; or a
    car's side, its glass see-through; or, for each way the passengers sit,
    what is in it at three depths."""
    place_ = made(lake) + made(guideway)
    for ob in place_:
        ob.visible_camera = False
    if P.part == 'nose':
        # The beam runs in at its mouth, and is the place's own.
        for ob in place_:
            if ob.name.split(' ')[0] in ('beam', 'guide', 'thread'):
                ob.visible_camera = ob.is_holdout = True
    cam = camera()
    settings(SPP)
    if P.part == 'nose':
        at = place(8.)
        lead, second = car(0, at, True), car(1, place(8. + APART), False, inside=False)
        body = [ob for g in lead.values() for ob in g]
        rest = [ob for g in second.values() for ob in g]
        lights_ = lamplight(at)
        out, was = [], 8.
        for s in (float(v) for v in open('nose.txt').read().split()):
            for group, back in ((body + lights_, 0.), (rest, APART)):
                move = place(s + back) @ place(was + back).inverted()
                for ob in group:
                    ob.matrix_world = move @ ob.matrix_world
            was = s
            out.append(seen_on(cam, place(s), FACE, W, H))
        keep_floats(OUT, np.concatenate(out))
        return
    # A car where it is seen the best, and the ones before and behind it.
    lead, s0 = P.lead > 0, SEEN
    at = place(s0)
    here = car(int(P.kind), at, lead or P.rear > 0, inside=P.part != 'side', rear=P.rear > 0)
    beside = [car(1, place(s0 + k * APART), False, inside=False) for k in (-1, 1) if not (lead and k < 0 or P.rear and k > 0)]
    for kind, ob in ((kind, ob) for g in beside for kind, obs in g.items() for ob in obs):
        ob.visible_camera = P.part == 'side' and kind in ('shell', 'under')
    if lead:
        lamplight(at)
    show = lambda *kinds: [setattr(ob, 'visible_camera', kind in kinds) for kind, g in here.items() for ob in g]
    if P.part == 'side':
        # What it mirrors is on it, as it is from there: the sky on its crown,
        # the shore along its middle, the lake under it. What joins it to the
        # next is there too, and the front of that one: where it ends, each of
        # its rows, art.py's `coach` is told.
        show(*(('off', 'lamp') if P.rear else ('shell', 'under')))
        eye = np.array(at.inverted() @ cam.matrix_world.translation)
        x, z = maglev.section(129).T
        end = np.stack([NEAR * x, 0 * x, z], -1)
        seen = eye + (end - eye) * ((-maglev.HALF - eye[0]) / (end[:, 0] - eye[0]))[:, None]
        # Past its crown it is behind itself, and so it is under its skirt.
        a, b = sorted((seen[:, 2].argmin(), seen[:, 2].argmax()))
        seen = seen[a:b + 1]
        seen = seen[np.argsort(-seen[:, 2])]
        keep_floats(f'{OUT}.tail', np.stack([TOP_ - seen[:, 2], LEN - seen[:, 1]], -1)[None])
        keep_floats(OUT, seen_on(cam, at, SIDE, W, H))
        return
    if P.part == 'flat':
        show(*here)
        corner, right, wide, tall = SIDE
        ahead = TIP if lead else 0.          # its nose, from before it, is seen further on
        keep_floats(OUT, seen_on(cam, at, ((corner[0], corner[1] + ahead, corner[2]), right, wide + ahead, tall), W, H))
        return
    for name, x in DEPTHS.items():
        if P.pose and name == 'far':
            continue
        show(*((name, 'cabin', 'off') if name == 'far' else (name,)))
        window = ((x, LEN, BAND[0]), (0, -1, 0), LEN + BACK, BAND[0] - BAND[1])
        keep_floats(f'{OUT}.{name}', seen_on(cam, at, window, W, H))


lights()
if P.part in ('nose', 'side', 'inside', 'flat'):
    studio()
elif P.part:
    parts()
    shoot(alpha=True)
else:
    far()
    mills()
    lake()
    guideway()
    train()
    platform()
    shoot()
