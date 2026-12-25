"""夢の湖 — Dream lake's place, modelled and lit in Blender (plan 360).

The lakeside station Today's prints and the ambiance are about: a tiled
platform with its sign standing on it, the line crossing the water on a low
arched viaduct, a local coming in along the curve, Fuji over the far shore.
The sky over it is sky.cpp's, looked at from the same camera; the train's
paint and the sign's face are livery.html's and sign.html's.

    scene.py OUT W H SAMPLES DAY key=value ...

It is called by build.mjs from the folder the prints and the two skies are
in, and writes two ints and linear floats, top row first, which art.py
finishes. x right, y forward, z up, in metres; the water is z = 0.

The lake moves in the app, so the same place is also drawn in parts, each
over nothing, that the app lays one on the other (part=, with its alpha):

    far      what the train runs before: Fuji, the shore, the lake out
             there, the masts and the wire
    town0-2  the far shore's windows, in three hands, to shine by turns
    near     what it runs behind: the viaduct's face, the lake under it,
             the platform and all that stands on it
    water    the lake alone, cut out round what stands in it, at the wave's
             time t
    cast     what the near part takes of the train's light, were the line all
             train, in the dark
    side     a car seen square on from the side, in the light it stands in,
             and where its wheels are, nothing
    head     the lead car, the same
    face     its face, seen square on from ahead
    arm      what takes the current off the wire, which two cars carry
    wheel    one of its wheels, square on
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

OUT, W, H, SPP, DAY = sys.argv[1], *(int(v) for v in sys.argv[2:6])
DAY = bool(DAY)
# The frame: f and hz as sky.cpp has them. The rest is where a thing stands
# in it, so that nothing of the screen drawn over the picture hides it.
K = dict(f=.5, hz=.665, sx=.5, sy=.267, eye=4., edge=10.5, sign=2.0, signy=7.3, lamp=-2.9, lampy=7.4, lampz=3.85,
         head=6., cars=8, fuji=1050., fujih=1000., fujiw=2300., bench=0., benchy=7.6, turned=0., off=0., moon=.62, dusk=.80, warm=1., part='', t=0., top=0., foot=1.)
K.update((k, v if k == 'part' else float(v)) for k, v in (a.split('=') for a in sys.argv[6:]))
P = type('P', (), K)
FLOOR = 1.5      # the platform's
DECK = 2.6       # the viaduct's
RAIL = DECK + .32
WALL = DECK + .26  # the parapet's top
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

def mesh(name, verts, faces, mat=None, soft=False, uv=None, colors=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    me.update()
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
    """A tube along points."""
    path = [Vector(p) for p in path]
    v, f = [], []
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
        b = d.cross(a)
        v += [p + (a * math.cos(t) + b * math.sin(t)) * r for t in np.linspace(0, 2 * math.pi, sides, endpoint=False)]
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
XS, YS = XS - XS[i0] - 11.5 - P.off, YS - YS[i0] + 21
# A car drawn alone stands on a straight line, turned to the light as it is
# where it is seen the nearest.
STUDIO = P.part in ('side', 'head', 'face', 'arm', 'wheel')
if STUDIO:
    TURN = S * 0 + math.radians(55)
    XS, YS = S * math.cos(TURN[0]), S * math.sin(TURN[0])
# Turned, it comes in from the left and goes by on the right.
if P.turned:
    XS, TURN = -XS, math.pi - TURN
AWAY = 2.75 if P.turned else -2.75     # the masts' side, the far one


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


def viaduct():
    stone = Mat('stone')
    where = stone.node('ShaderNodeNewGeometry').outputs['Position']
    grain = stone.node('ShaderNodeTexNoise', {'Vector': where, 'Scale': .7, 'Detail': 6.}).outputs[0]
    wet = stone.node('ShaderNodeMapRange', {'Value': stone.node('ShaderNodeSeparateXYZ', {0: where}).outputs[2], 1: 0., 2: .55, 3: .55, 4: 1.}).outputs[0]
    color = stone.mix(grain, lin(pick(0xc6d3dd, 0x7b9ac6)), lin(pick(0xf4f8fa, 0xb4ccec)))
    color = stone.node('ShaderNodeVectorMath', {0: color, 1: stone.node('ShaderNodeCombineXYZ', {0: wet, 1: wet, 2: wet}).outputs[0]}, operation='MULTIPLY').outputs[0]
    stone = stone.plain(color, .8)
    dark = grey('ballast', pick(0x8d98a3, 0x5d6f86), .95)
    half, span, open_, crown = 2.35, 7.0, 5.5, DECK - .62
    s = np.arange(-56, 380, .125)
    q = (s / span) % 1 * span - span / 2
    u = np.abs(q) / (open_ / 2)
    # An arch springs from its pier a hand over the water.
    spring = .45
    soffit = np.where(u < 1, spring + (crown - spring) * np.sqrt(np.clip(1 - u ** 2, 0, 1)), -1.)
    for a, name in ((half, 'near'), (-half, 'far')):
        v = np.concatenate([line(s, a, soffit), line(s, a, DECK)], 1).reshape(-1, 3)
        mesh(f'wall {name}', v, lattice(len(s), 2), stone)
    v = np.concatenate([line(s, -half, soffit), line(s, half, soffit)], 1).reshape(-1, 3)
    mesh('soffit', v, lattice(len(s), 2), stone)
    ribbon('deck', s, (-half, half), (DECK, DECK), dark)
    # A course proud of the wall, and the low parapet over it.
    for e in (-1, 1):
        ribbon(f'course {e}', s, [e * a for a in (half, half + .14, half + .14, half)], (DECK - .3, DECK - .3, DECK - .08, DECK - .08), stone)
        ribbon(f'parapet {e}', s, [e * a for a in (half + .04, half + .04, half - .2, half - .2)], (DECK - .1, WALL, WALL, DECK - .1), stone)
        ribbon(f'rail {e}', s, [e * a for a in (.80, .80, .72, .72)], (DECK, RAIL, RAIL, DECK), grey('steel', 0xb7c4d2, .25, 1.))
    # A pier's foot stands wide in the water.
    for k in range(-8, 55):
        at = frame(k * span)
        w = (span - open_) / 2
        box(f'foot {k}', (-half - .28, -w - .16, -1), (half + .28, w + .16, spring), stone, .08, at)
    # The masts that hold the wire, on the far side, one to every other pier.
    pole, wire = grey('mast', pick(0x8fa1b3, 0x6f8aa8), .55), grey('wire', pick(0x54687c, 0x24405f), .6)
    posts = np.arange(-49, 380, 21.)
    top = RAIL + 6.4
    for m in posts:
        at = frame(float(m))
        rod(f'mast {m}', [(AWAY, 0, DECK - .5), (AWAY, 0, top)], .13, pole, at)
        rod(f'arm {m}', [(AWAY, 0, top - .35), (AWAY * -.036, 0, top - .72)], .05, pole, at)
        rod(f'brace {m}', [(AWAY, 0, top - 1.45), (AWAY * .036, 0, top - 1.25)], .04, pole, at)
        rod(f'stay {m}', [(AWAY, 0, top - .1), (AWAY * .4, 0, top - .55)], .025, pole, at)
    for name, z, sag, side in (('contact', top - 1.25, .06, 0.), ('messenger', top - .72, .62, 0.), ('feeder', top - .1, .55, AWAY)):
        t = np.arange(-49, 370, 1.05)
        g = ((t + 49) / 21) % 1
        rod(name, line(t, side, z - sag * 4 * g * (1 - g)).tolist(), .022, wire, sides=6)
    return stone


# ── the train ──

LEN, HALF, TALL, SILL = 19.5, 1.45, 2.8, .92


def ring(n=72):
    """A car's section: straight sides, round shoulders, a low crown."""
    pts, rb, rt = [], .10, .52
    for cx, cz, r, a, b in ((HALF - rb, rb, rb, -90, 0), (HALF - rt, TALL - rt, rt, 0, 78), (-HALF + rt, TALL - rt, rt, 102, 180), (-HALF + rb, rb, rb, 180, 270)):
        pts += [(cx + r * math.cos(math.radians(t)), cz + r * math.sin(math.radians(t))) for t in np.linspace(a, b, 14)]
    pts = np.array(pts)
    pts = np.concatenate([pts, pts[:1]])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    t = np.linspace(0, d[-1], n + 1)
    return np.stack([np.interp(t, d, pts[:, 0]), np.interp(t, d, pts[:, 1])], 1)


def paint(part):
    m = Mat(part)
    uv = m.node('ShaderNodeUVMap').outputs[0]
    glass = m.picture(f'{part}-glass.png', True, uv)
    rough = m.node('ShaderNodeMapRange', {'Value': glass, 3: .32, 4: .04}).outputs[0]
    keys = {'Base Color': m.picture(f'{part}-paint.png', False, uv), 'Roughness': rough, 'Coat Weight': .5, 'Coat Roughness': .05}
    if not DAY:
        keys |= {'Emission Color': m.picture(f'{part}-lit.png', False, uv), 'Emission Strength': 3.6 if part == 'face' else 1.9}
    else:
        # By day the lamps are on too, and no more than on.
        keys |= {'Emission Color': m.picture('face-lit.png', False, uv), 'Emission Strength': .9} if part == 'face' else {}
    return m.close(m.node('ShaderNodeBsdfPrincipled', keys).outputs[0])


def spill(s0):
    """What a car's windows throw on the line, the arches and the lake, at
    night: a strip of light along each side, leaning down, and on ours the
    lake's own share of it, which comes back up under the arches."""
    def strip(side, z, w, power, lean):
        l = bpy.data.lights.new('spill', 'AREA')
        l.shape, l.size, l.size_y, l.color, l.energy = 'RECTANGLE', LEN - 1.6, w, (1, .60, .24) if CAST else (1, .40, .06), power * P.warm
        ob = bpy.data.objects.new('spill', l)
        scene.collection.objects.link(ob)
        ob.visible_camera = ob.visible_glossy = False
        t = float(np.interp(s0 + LEN / 2, S, TURN))
        out = Vector((math.sin(t), -math.cos(t), 0)) * lean[0] + Vector((0, 0, lean[1]))
        along = Vector((math.cos(t), math.sin(t), 0))
        zed = -out.normalized()
        ob.matrix_world = Matrix((along, zed.cross(along), zed)).transposed().to_4x4()
        ob.location = line(s0 + LEN / 2, side, z)
    near = -math.copysign(1, AWAY)
    if P.warm:
        for e in (-1, 1):
            strip(e * 1.62, RAIL + 2.2, .9, 420, (e * .55, -1.))
        strip(near * 6., .25, 2., 130, (-near, .55))
        # Down our wall, which its own top would keep in the dark.
        strip(near * 2.95, RAIL + .50, .14, 520, (-near * .55, -1.))


def undercarriage(e, at, dark, light):
    """One side of a bogie: a beam that dips between its axles, a spring each
    side of an axle's box, the air spring the car rests on, a damper."""
    x = e * 1.14
    box('beam', (x - .08, -1.42, .60), (x + .08, 1.42, .76), dark, .05, at)
    box('belly', (x - .08, -.56, .42), (x + .08, .56, .68), dark, .08, at)
    rod('air spring', [(e * 1.06, 0, .74), (e * 1.06, 0, .95)], .25, grey('rubber', 0x1b232e, .8), at, 28)
    rod('damper', [(e * 1.27, -.95, .84), (e * 1.27, .55, .84)], .035, light, at)
    for w in (-1.05, 1.05):
        box('axle box', (x - .08, w - .17, .27), (x + .10, w + .17, .60), dark, .06, at)
        rod('cap', [(x + e * .09, w, .43), (x + e * .13, w, .43)], .105, light, at, 24)
        for q in (-.27, .27):
            rod('spring', [(x, w + q, .44), (x, w + q, .62)], .07, light, at, 16)


WHEEL = ('tread', 'lip', 'hub', 'spoke', 'well')


def wheel(e, w, at, r=.43):
    """A wheel: a bright tread, a dished web cut by five windows, a hub."""
    steel, web = grey('tread', 0xc9d6e2, .22, 1.), grey('web', pick(0x8b98a6, 0x93a7bf), .45, .3)
    n = 80
    a = np.linspace(0, 2 * math.pi, n + 1)
    x = e * .80
    def ring(name, r0, r1, x0, x1, mat):
        rr = (r0, r0, r1, r1)
        xx = (x - e * .1, x + e * x0, x + e * x1, x - e * .1)
        v = np.stack([np.stack([np.full(n + 1, b), w + c * np.cos(a), .43 + c * np.sin(a)], -1) for c, b in zip(rr, xx)], 1).reshape(-1, 3)
        ob = mesh(name, v, lattice(n + 1, 4), mat, soft=False)
        ob.matrix_world = at
    ring('tread', r - .055, r, .05, .05, steel)
    ring('lip', .30, r - .05, .0, .02, web)
    ring('hub', .0, .15, .05, .03, web)
    # Between the hub and the rim, five spokes: what is seen to turn.
    for k in range(5):
        t0 = k * 2 * math.pi / 5 + .3
        t = np.linspace(t0 - .33, t0 + .33, 9)
        lo, hi = .13, .32
        v = np.concatenate([np.stack([np.full(9, x), w + c * np.cos(t0 + (t - t0) * q), .43 + c * np.sin(t0 + (t - t0) * q)], -1)[:, None] for c, q in ((lo, 1.25), (hi, .8))], 1).reshape(-1, 3)
        ob = mesh('spoke', v, lattice(9, 2), web)
        ob.matrix_world = at
    rod('well', [(x - e * .09, w, .43), (x - e * .06, w, .43)], r - .06, grey('well', 0x10161f, .9), at, 40)


def train():
    side, head, face = paint('side'), paint('head-turned' if P.turned else 'head'), paint('face')
    white = grey('roof', pick(0xdfe8ee, 0xb7c9da), .5)
    under, light, black = grey('under', pick(0x4b5866, 0x4a5d74), .55), grey('cases', pick(0x5d6b79, 0x5d728b), .5), grey('gangway', 0x141d2a, .8)
    sec = ring()
    n = len(sec)

    def body(k, lead):
        # Straight from end to end; the lead car's face leans and rounds.
        ys = np.concatenate([[0, .02, .06, .12], np.linspace(.4, LEN - 1.2, 30), LEN - np.array([.9, .6, .35, .2])])
        v, uv, mats, f = [], [], [], []
        nose = lambda x, z: (.95 * np.clip((z - .95) / 1.85, 0, 1) ** 1.7 + .30 * np.abs(x / HALF) ** 2.6 + .16 * np.clip((.95 - z) / .95, 0, 1) ** 2) if lead else np.zeros_like(x)
        x, z = sec[:, 0], sec[:, 1]
        for y in ys:
            # The last metre follows the face back.
            back = nose(x, z) * smooth(LEN - 1.6, LEN, np.full(n, y))
            pinch = 1 - .012 * smooth(.12, 0, np.full(n, y))
            v.append(np.stack([x * pinch, y - back, TALL / 2 + (z - TALL / 2) * pinch], 1))
            uv.append(np.stack([1 - (y - back) / LEN if lead else (y - back) / LEN, z / TALL], 1))
        rows = len(ys)
        # The face: the section drawn in to its middle, its rim rounded.
        for q in (1., .985, .95, .90, .8, .68, .55, .42, .3, .18, .08, 0.):
            e = .20 if lead else .06
            r = e * (1 - math.sqrt(max(0, 1 - max(0, (q - (1 - e)) / e) ** 2)))
            px, pz = x * q, TALL / 2 + (z - TALL / 2) * q
            v.append(np.stack([px, LEN - nose(px, pz) - r, pz], 1))
            # Seen from ahead, its left is on our right.
            uv.append(np.stack([.5 - px / (2 * HALF), pz / TALL], 1))
        v, uv = np.concatenate(v), np.concatenate(uv)
        f = lattice(len(v) // n, n)
        mid = (f[:, 0] // n), sec[(f[:, 0] % n), 1], np.abs(sec[(f[:, 0] % n), 0])
        kind = np.where(mid[0] >= rows - 1, 2, np.where((mid[1] > TALL - .30) & (mid[2] < HALF - .16), 1, 0))
        ob = mesh(f'car {k}', v, f, [head if lead else side, white, face if lead else black], soft=True, uv=uv)
        ob.data.polygons.foreach_set('material_index', kind.astype('i4'))
        # The seam between the side and the face is two pictures: cut it.
        return ob

    for k in range(int(P.cars)):
        s0 = P.head + k * (LEN + .55)
        a, b = Vector(line(s0 + 2.9, 0, RAIL).tolist()), Vector(line(s0 + LEN - 2.9, 0, RAIL).tolist())
        d = (a - b).normalized()          # the way it goes: toward us
        at = Matrix.Rotation(math.atan2(d.y, d.x) - math.pi / 2, 4, 'Z')
        at.translation = (a + b) / 2 - d * (LEN / 2)
        body(k, k == 0).matrix_world = at @ Matrix.Translation((0, 0, SILL))
        for y in (2.9, LEN - 2.9):
            bogie = at @ Matrix.Translation((0, y, 0))
            box('motor', (-.62, -.86, .24), (.62, .86, .78), black, .06, bogie)
            for e in (-1, 1):
                undercarriage(e, bogie, under, light)
                # Drawn alone, a car leaves its near wheels out: they turn.
                if not STUDIO or e == math.copysign(1, AWAY):
                    for w in (-1.05, 1.05):
                        wheel(e, w, bogie)
        # What hangs under the floor: cases, close together, and a rail along
        # their feet.
        for y0, y1, z0 in ((4.75, 6.5, .34), (6.6, 8.5, .28), (8.62, 9.5, .42), (9.6, 11.9, .28), (12.0, 13.1, .36), (13.2, 14.7, .32)):
            for e in (-1, 1):
                box('gear', (e * 1.02 - .3, y0, z0), (e * 1.02 + .3, y1, .95), under, .05, at)
                for j in range(int((y1 - y0) / .42)):
                    box('lid', (e * 1.33 - .012, y0 + .12 + j * .42, z0 + .13), (e * 1.33 + .012, y0 + .42 + j * .42, .80), light, .02, at)
        box('cooler', (-1.0, 7.2, SILL + TALL - .12), (1.0, 11.2, SILL + TALL + .24), white, .12, at)
        if k < P.cars - 1:
            box('gangway', (-.62, -.6, SILL + .12), (.62, .1, SILL + 2.3), black, .04, at)
        if k == 0:
            box('skirt', (-1.41, LEN - 1.5, .30), (1.41, LEN - .42, .98), under, .12, at)
            box('coupler', (-.16, LEN - .6, .62), (.16, LEN + .12, .88), under, .05, at)
        if k in (1, 4) and P.part != 'side':
            z = SILL + TALL + .12
            rod('foot', [(-.5, 15.0, z), (.5, 15.0, z)], .06, under, at)
            rod('low arm', [(0, 15.0, z), (0, 16.5, z + .62)], .05, under, at)
            rod('high arm', [(0, 16.5, z + .62), (0, 15.1, z + 1.28)], .04, under, at)
            rod('shoe', [(-.85, 15.1, z + 1.20), (-.6, 15.1, z + 1.30), (.6, 15.1, z + 1.30), (.85, 15.1, z + 1.20)], .035, under, at)
    if not DAY:
        for k in range(int(P.cars)):
            spill(P.head + k * (LEN + .55))
    # What its lamps throw ahead.
    if not DAY:
        beam = bpy.data.lights.new('beam', 'SPOT')
        beam.energy, beam.spot_size, beam.spot_blend, beam.color, beam.shadow_soft_size = 5200, .7, .8, (1, .95, .82), .3
        ob = bpy.data.objects.new('beam', beam)
        scene.collection.objects.link(ob)
        ob.location = line(P.head - 1.2, 0, RAIL + 2.)
        ob.rotation_euler = (Vector(line(P.head - 16, 0, DECK).tolist()) - ob.location).to_track_quat('-Z', 'Y').to_euler()


# ── far off: Fuji, the hills of the other shore, its lights ──

def far():
    ink = Mat('grown', 1 / pick(13000, 9000))
    col = ink.node('ShaderNodeVertexColor', layer_name='col').outputs[0]
    ink = ink.plain(col, 1., Specular_IOR_Level=0.)
    lit = Mat('lit', 1e-6)
    lit = lit.close(lit.node('ShaderNodeEmission', {'Color': lit.node('ShaderNodeVertexColor', layer_name='col').outputs[0]}).outputs[0])
    d = 4200.
    a, r = np.meshgrid(np.linspace(math.pi, 2 * math.pi, 1500), np.linspace(0, 1, 260) ** 1.15, indexing='ij')
    ridge = lambda k, s: 1 - np.abs(value(a * k, r * 1.6, s) * 2 - 1)
    cut = .50 * ridge(9, 1) + .30 * ridge(21, 2) + .20 * ridge(47, 3)
    rim = .052
    body = np.clip((r - rim) / (1 - rim), 0, 1)
    h = np.where(r < rim, .985 - .02 * np.cos(r / rim * math.pi), (1 - body) ** 1.85)
    h = h + (cut - .55) * .16 * np.clip(body * 5, 0, 1) * (1 - body) ** 1.4 + (fbm(a * 40, r * 60, 4, 8) - .5) * .020 * (r > rim * .7)
    v = np.stack([P.fuji * d / 4200 + P.fujiw * r * np.cos(a), d + P.fujiw * r * np.sin(a) * .8, np.maximum(h, -.01) * P.fujih], -1).reshape(-1, 3)
    # Snow lies to an uneven line, lower down the gullies than on the ribs.
    snowline = .50 + (value(a * 7, r * 0, 4) - .5) * .16 + (value(a * 26, r * 0, 5) - .5) * .13 + (cut - .55) * .42 + (fbm(a * 60, r * 40, 4, 6) - .5) * .16
    snow = smooth(-.035, .035, h - snowline)[..., None]
    # So far off, the light is all that gives it a shape: it is laid on with
    # the paint, lower and more from the side than it falls, so that one flank
    # shines, the other is in its own shade, and every rib has two sides.
    g = v.reshape(*a.shape, 3)
    m = np.cross(np.gradient(g, axis=1), np.gradient(g, axis=0))
    m /= np.linalg.norm(m, axis=-1, keepdims=True) + 1e-9
    m *= np.sign(m[..., 2:] + 1e-9)
    low = np.array((.90, -.30, .30)) / np.linalg.norm((.90, -.30, .30))
    cone = np.stack([np.cos(a), np.sin(a), np.full(a.shape, .5)], -1) / math.hypot(1, .5)
    fall = smooth(-.10, .80, (cone * low).sum(-1) * .55 + (m * low).sum(-1) * .55)[..., None]
    grain = (.86 + .28 * fbm(a * 30, r * 30, 4, 7))[..., None]
    paint = lambda shade, lit: np.array(lin(shade)) * (1 - fall) + np.array(lin(lit)) * fall
    c = paint(*pick((0x3a69ad, 0x6d9bd6), (0x13306c, 0x3f72bd))) * grain * (1 - snow) + paint(*pick((0xa3c2ec, 0xffffff), (0x5a80c8, 0xeef6ff))) * snow
    # Its foot is in the haze over the lake, which thins as it climbs.
    mist = np.clip(1 - h / .50, 0, 1)[..., None] ** 1.35 * pick(.70, .74)
    c = c * (1 - mist) + np.array(lin(pick(0xbfe2f8, 0x4c97c6))) * mist
    mesh('fuji', v, lattice(*a.shape)[:, ::-1], lit, soft=True, colors=c.reshape(-1, 3))
    # Two folds of wooded hills, the nearer one down at the water.
    for y0, deep, tall, seed, tone in ((2300., 500., 118., 21, (0x7fb1c4, 0x2f6a96)), (1500., 420., 62., 33, (0x6aa596, 0x1d4f78))):
        x, t = np.meshgrid(np.linspace(-2600, 2600, 2200), np.linspace(0, 1, 26), indexing='ij')
        lie = .25 + .75 * fbm(x / 520, t * .6, 3, seed)
        lie = lie * (1 - .72 * np.exp(-((x - P.fuji * y0 / 4200) / (y0 * .24)) ** 2))
        z = tall * lie * np.sin(np.clip(t, 0, 1) * math.pi / 2) ** .7 + 7 * np.abs(fbm(x / 13, t * 22, 3, seed + 5) - .5) * smooth(0, .1, t)
        base = np.array(lin(pick(*tone)))
        c = base * (.70 + .62 * fbm(x / 17, t * 18, 4, seed + 9))[..., None]
        mesh(f'hills {seed}', np.stack([x, y0 + deep * t, z - .3], -1).reshape(-1, 3), lattice(*x.shape), ink, soft=True, colors=c.reshape(-1, 3))
    # A town along the shore: small white walls by day, its windows by night.
    for k, (hue, power) in enumerate(((0xffd08a, 60.), (0xffe9c0, 60.), (0xc8ff5a, 46.))):
        m = Mat(f'window {k}', 1e-5)
        m = m.close(m.node('ShaderNodeEmission', {'Color': lin(hue), 'Strength': power}).outputs[0]) if not DAY else grey(f'wall {k}', (0xf6fafc, 0xe9eef2, 0xdfe9f0)[k], .9)
        n = (70, 46, 14)[k]
        x = np.concatenate([rng.normal(-420, 190, n // 2), rng.uniform(-1500, 1500, n - n // 2)])
        v, f = [], []
        for px in x:
            z = rng.uniform(1.5, 16) if not DAY else 0
            w, tall = (1.05, 1.05) if not DAY else (rng.uniform(4, 9), rng.uniform(4, 8))
            i = len(v)
            v += [(px - w, 1490, z), (px + w, 1490, z), (px + w, 1490, z + 2 * tall), (px - w, 1490, z + 2 * tall)]
            f.append((i, i + 1, i + 2, i + 3))
        mesh(f'town {k}', v, f, m)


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
    bump = m.node('ShaderNodeBump', {'Height': height, 'Strength': m.math('MULTIPLY', fade, pick(.62, .60)), 'Distance': .16}).outputs[0]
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


def platform():
    tiles()
    e, far_ = P.edge, 45.
    kerb = grey('kerb', pick(0xeef4f7, 0xc4d6e8), .45)
    floor('floor', -far_, far_, -8, e - 1.35, 1.7, .22)
    floor('strip', -far_, far_, e - 1.35, e - .85, .5, .5)
    box('kerb', (-far_, e - .85, FLOOR - .32), (far_, e, FLOOR + .004), kerb, .03)
    box('line', (-far_, e - .30, FLOOR), (far_, e - .14, FLOOR + .008), grey('white', 0xffffff, .4))
    box('slab', (-far_, e - .6, -1), (far_, e - .25, FLOOR - .32), grey('slab', pick(0x9fb2c2, 0x4a6a90), .9))

    # The sign, on two legs, lit from within.
    m = Mat('sign')
    uv = m.node('ShaderNodeUVMap').outputs[0]
    pic = m.picture('sign.png', False, uv)
    sign = m.plain(pic, .6, Emission_Color=pic, Emission_Strength=pick(.06, .80), Specular_IOR_Level=.2)
    x, y, w, tall, low = P.sign, P.signy, 1.08, .975, FLOOR + 1.8
    metal = grey('chrome', pick(0xe4edf4, 0xa9c0d8), .22, pick(.6, 1.))
    mesh('sign', [(x - w, y - .071, low), (x + w, y - .071, low), (x + w, y - .071, low + tall), (x - w, y - .071, low + tall)], [(0, 1, 2, 3)], sign, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    box('case', (x - w - .035, y - .07, low - .035), (x + w + .035, y + .07, low + tall + .035), metal, .025)
    for e_ in (-.78, .78):
        rod('leg', [(x + e_, y, FLOOR), (x + e_, y, low + .02)], .042, metal, sides=20)
        rod('plate', [(x + e_, y, FLOOR), (x + e_, y, FLOOR + .03)], .11, metal, sides=24)

    # A lamp: a globe of milk glass on a slim post.
    x, y, top = P.lamp, P.lampy, FLOOR + P.lampz
    rod('post', [(x, y, FLOOR), (x, y, top)], .045, metal, sides=20)
    rod('foot', [(x, y, FLOOR), (x, y, FLOOR + .42)], .085, metal, sides=24)
    rod('cup', [(x, y, top - .05), (x, y, top + .07)], .12, metal, sides=24)
    m = Mat('globe')
    milk = m.plain(lin(0xffffff), .12, Emission_Color=lin(pick(0xffffff, 0xffe2b0)), Emission_Strength=pick(.25, 7.), Coat_Weight=1.)
    globe = ball('globe', (x, y, top + .25), .23, milk, 48)
    globe.visible_shadow = False         # the light below is inside it
    if not DAY:
        # What it gives all round, and the pool it makes at its foot.
        for kind, power, color in (('POINT', 420, (1, .74, .42)), ('SPOT', 1500, (1, .64, .28))):
            glow = bpy.data.lights.new('glow', kind)
            glow.energy, glow.color, glow.shadow_soft_size = power, color, .24
            if kind == 'SPOT':
                glow.spot_size, glow.spot_blend = 1.25, 1.
            ob = bpy.data.objects.new('glow', glow)
            scene.collection.objects.link(ob)
            ob.location = (x, y - .1, top + .25)

    if P.bench:
        x, y = P.bench, P.benchy
        wood = grey('wood', pick(0xe9f3f8, 0xcfe0ef), .35)
        for k in range(4):
            box('slat', (x - .95, y - .02 + k * .115, FLOOR + .43), (x + .95, y + .075 + k * .115, FLOOR + .47), wood, .012)
        for k in range(3):
            box('back', (x - .95, y + .46 + k * .02, FLOOR + .56 + k * .125), (x + .95, y + .49 + k * .02, FLOOR + .655 + k * .125), wood, .012)
        for e_ in (-.75, .75):
            rod('bench leg', [(x + e_, y + .02, FLOOR), (x + e_, y + .02, FLOOR + .43), (x + e_, y + .42, FLOOR + .43), (x + e_, y + .53, FLOOR + .93)], .024, metal)
            rod('bench foot', [(x + e_, y + .42, FLOOR), (x + e_, y + .42, FLOOR + .43)], .024, metal)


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


def shoot(alpha=False):
    cam = bpy.data.cameras.new('c')
    ob = bpy.data.objects.new('c', cam)
    scene.collection.objects.link(ob)
    scene.camera = ob
    ob.location, ob.rotation_euler = (0, 0, P.eye), (math.pi / 2, 0, 0)
    cam.sensor_fit, cam.sensor_height, cam.lens = 'VERTICAL', 24, 24 * P.f
    cam.shift_y = P.hz - .5
    cam.clip_start, cam.clip_end = .1, 20000
    if STUDIO:
        # Square on: the lead car (s from P.head), the one behind it, or the
        # lead's face, each with a hand of room round it (art.py's `train`).
        cam.type, cam.ortho_scale = 'ORTHO', max(STUDIO_BOX[P.part][2:])
        along, z = STUDIO_BOX[P.part][:2]
        cam.shift_y, cam.sensor_fit = 0, 'AUTO'
        at, on = Vector(line(along, 0, z).tolist()), Vector(line(along + 1, 0, z).tolist())
        look = on - at                    # up the line: into its face
        if P.part != 'face':
            look = Vector((-look.y, look.x, 0)) * math.copysign(1, -AWAY)
        ob.location, ob.rotation_euler = at - look * 40, (math.pi / 2, 0, math.atan2(-look.x, look.y))
    r = scene.render
    r.engine, r.resolution_x, r.resolution_y, r.resolution_percentage = 'CYCLES', W, H, 100
    r.film_transparent = True
    r.image_settings.file_format, r.image_settings.color_depth, r.image_settings.color_mode = 'OPEN_EXR', '32', 'RGBA'
    r.filepath = OUT + '.exr'
    # A band of the frame, for what stands in one.
    if P.top or P.foot < 1:
        r.use_border = r.use_crop_to_border = True
        r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = 0, 1, 1 - P.foot, 1 - P.top
    c = scene.cycles
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold = SPP, True, .015
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 5, 2, 4, 4
    c.sample_clamp_indirect, c.blur_glossy, c.caustics_reflective = 6., .4, False
    c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'
    c.seed = 1
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(OUT + '.exr')
    w, h = im.size
    px = np.empty(w * h * 4, 'f4')
    im.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[::-1]
    # A part keeps its alpha; the whole has the sky behind it, from the
    # same camera.
    out = px if alpha else px[..., :3] + floats('view.bin') * (1 - np.clip(px[..., 3:], 0, 1))
    with open(OUT, 'wb') as f:
        np.array([w, h], '<i4').tofile(f)
        out.astype('<f4').tofile(f)


# ── in parts ──

def made(build):
    """What a builder stands in the scene."""
    before = set(bpy.data.objects)
    build()
    return [ob for ob in bpy.data.objects if ob not in before and ob.type == 'MESH']


def parts():
    """One part of the place, over nothing. What is not in it is unseen by
    the camera alone: it is still in the light, the water and the tiles.
    The train is in none of them: it runs, in the app."""
    shore, water, line_, stand = made(far), made(lake), made(viaduct), made(platform)
    town = [ob for ob in shore if ob.name.startswith('town')]
    # The line's far side: the train runs before it.
    side = int(math.copysign(1, AWAY))
    back = [ob for ob in line_ if ob.name.split('.')[0].split(' ')[0] in ('mast', 'arm', 'brace', 'stay', 'contact', 'messenger', 'feeder', 'deck', 'rail')
            or ob.name in (f'course {side}', f'parapet {side}')]
    fore = [ob for ob in line_ if ob not in back]
    seen = {'far': [ob for ob in shore if ob not in town or DAY] + water + back, 'near': water + fore + stand, 'cast': water + fore + stand, 'water': water}.get(P.part)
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
            spill(P.head + k * (LEN + .55))
    if P.part in ('near', 'water', 'cast'):
        # What is seen over the parapet is the far part's.
        s = np.arange(-56, 380, .5)
        a = -side * (2.35 + .04)
        curtain = ribbon('curtain', s, (a, a), (WALL - .02, 80.), None)
        curtain.is_holdout = True
        for ray in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
            setattr(curtain, f'visible_{ray}', False)
    if P.part == 'water':
        for ob in fore + stand:
            ob.is_holdout, ob.visible_camera = True, True
    if P.part == 'far':
        # The lake out there, and nothing of what stands before the train.
        for ob in fore + stand:
            ob.visible_camera = False


# The studio's box: its middle along the car and over the rail, its width
# and its height, in metres.
STUDIO_BOX = {'side': (P.head + LEN * 1.5 + .55, RAIL + 2.55, 21.0, 5.6), 'head': (P.head + LEN / 2, RAIL + 2.55, 21.0, 5.6), 'face': (P.head, RAIL + 2.05, 4.0, 4.4),
              'arm': (P.head + LEN + .55 + 3.7, RAIL + 4.55, 2.4, 1.8), 'wheel': (P.head + LEN + .55 + 1.85, RAIL + .43, .90, .90)}

lights()
if STUDIO:
    # Over its own deck and the lake, which light it from below.
    s = np.arange(-56, 380, .5)
    under = made(lake) + [ribbon('deck', s, (-2.35, 2.35), (DECK, DECK), grey('ballast', pick(0x8d98a3, 0x5d6f86), .95))]
    for ob in under:
        ob.visible_camera = False
    car = made(train)
    if P.part == 'arm':
        for ob in car:
            ob.visible_camera = ob.name.split('.')[0] in ('foot', 'low arm', 'high arm', 'shoe')
    for ob in car:
        turns = ob.name.split('.')[0] in WHEEL
        if P.part == 'wheel':
            ob.visible_camera = turns
        elif turns:
            ob.is_holdout = True
    shoot(alpha=True)
elif P.part:
    parts()
    shoot(alpha=True)
else:
    far()
    lake()
    viaduct()
    train()
    platform()
    shoot()
