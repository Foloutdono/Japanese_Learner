"""夢の湖 — the passengers (plan 360), from MakeHuman's own parts, all CC0
(sources.py fetches them): its base mesh, grown by its targets, dressed, and
posed by its default rig. A person comes out as meshes in metres, z up,
facing -y, the seat of them at the origin.
"""
import glob
import gzip
import json
import math
import os

import numpy as np

ROOT = os.path.join(os.environ['DREAM_SOURCES'], 'people')
DATA = f'{ROOT}/mpfb/data'


def obj(path):
    """Vertices, uvs, and faces as (vertex ids, uv ids, group)."""
    v, t, f, g = [], [], [], ''
    for line in open(path, errors='ignore'):
        p = line.split()
        if not p:
            continue
        if p[0] == 'v':
            v.append([float(a) for a in p[1:4]])
        elif p[0] == 'vt':
            t.append([float(a) for a in p[1:3]])
        elif p[0] == 'g':
            g = p[1] if len(p) > 1 else ''
        elif p[0] == 'f':
            q = [a.split('/') for a in p[1:]]
            f.append(([int(a[0]) - 1 for a in q], [int(a[1]) - 1 if len(a) > 1 and a[1] else 0 for a in q], g))
    return np.array(v), np.array(t) if t else np.zeros((1, 2)), f


BASE, BASE_UV, BASE_F = obj(f'{DATA}/3dobjs/base.obj')
BODY = [f for f in BASE_F if max(f[0]) < 13380]
GROUPS = json.load(open(f'{DATA}/mesh_metadata/basemesh_vertex_groups.json'))
RIG = json.load(open(f'{DATA}/rigs/standard/rig.default.json'))
RIG = RIG.get('bones', RIG)
W = json.load(open(f'{DATA}/rigs/standard/weights.default.json'))['weights']


def target(name):
    out = np.zeros_like(BASE)
    with gzip.open(f'{DATA}/targets/{name}.target.gz', 'rt') as f:
        for line in f:
            p = line.split()
            if len(p) == 4 and not line.startswith('#'):
                out[int(p[0])] = [float(a) for a in p[1:]]
    return out


def grown(sex='female', age='young', race='asian', weight=0., height=0., muscle=0., old=0.):
    """The base mesh, grown: `weight` and `height` from -1 to 1, `old` how far
    from young to old."""
    v = BASE.copy()
    for a, k in ((age, 1 - old), ('old', old)):
        if not k:
            continue
        v += k * target(f'macrodetails/{race}-{sex}-{a}')
        heavy = 'maxweight' if weight > 0 else 'minweight'
        w = abs(weight)
        v += k * (1 - w) * target(f'macrodetails/universal-{sex}-{a}-averagemuscle-averageweight')
        if w:
            v += k * w * target(f'macrodetails/universal-{sex}-{a}-averagemuscle-{heavy}')
        if height:
            v += k * abs(height) * target(f'macrodetails/height/{sex}-{a}-averagemuscle-averageweight-{"max" if height > 0 else "min"}height')
    return v


def spans(group):
    return np.concatenate([np.arange(a, b + 1) for a, b in GROUPS[group]])


# ── the rig ──
ORDER = []
def _walk(b):
    if b in ORDER:
        return
    if RIG[b].get('parent'):
        _walk(RIG[b]['parent'])
    ORDER.append(b)
for b in RIG:
    _walk(b)
WM = np.zeros((len(BASE), len(ORDER)), 'f4')
for i, b in enumerate(ORDER):
    for vi, w in W.get(b, []):
        WM[int(vi), i] = w
WM /= np.maximum(WM.sum(1, keepdims=True), 1e-6)


def joint(v, b):
    h = RIG[b]['head']
    if h['strategy'] == 'CUBE':
        return v[spans(h['cube_name'])].mean(0)
    if h['strategy'] == 'MEAN':
        return v[h['vertex_indices']].mean(0)
    return v[h['vertex_index']]


def rot(axis, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])


def bvh(path):
    """A pose file's one frame: each bone's own turn, in the mesh's axes (y up)."""
    names, chans, offs = [], [], []
    lines = open(path).read().split('\n')
    motion = next(i for i, l in enumerate(lines) if l.strip().startswith('Frame Time'))
    for l in lines[:motion]:
        p = l.split()
        if not p:
            continue
        if p[0] in ('ROOT', 'JOINT'):
            names.append(p[1])
        elif p[0] == 'End':
            names.append(None)
        elif p[0] == 'OFFSET':
            offs.append([float(a) for a in p[1:]])
        elif p[0] == 'CHANNELS':
            chans.append((names[-1], p[2:]))
    vals = [float(a) for a in lines[motion + 1].split()]
    at = dict(zip([n for n in names], offs))
    # Up the back is up: y in MakeHuman's own files, z in Blender's.
    up = np.abs(np.array([at[n] for n in ('spine03', 'spine02', 'spine01') if n in at])).sum(0)
    zup = up[2] > up[1]
    C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]]) if zup else np.eye(3)      # y-up to theirs
    out, i = {}, 0
    for n, ch in chans:
        R = np.eye(3)
        for c in ch:
            if c.endswith('rotation'):
                R = R @ rot(c[0].lower(), vals[i])
            i += 1
        out[n] = C.T @ R @ C
    return out


def posed(v, turns):
    """The mesh's bones, turned: each bone's matrix, in the mesh's own space."""
    M = np.zeros((len(ORDER), 3, 4))
    for i, b in enumerate(ORDER):
        h = joint(v, b)
        R = turns.get(b, np.eye(3))
        own = np.concatenate([R, (h - R @ h)[:, None]], 1)
        p = RIG[b].get('parent')
        if p:
            P = M[ORDER.index(p)]
            own = np.concatenate([P[:, :3] @ own[:, :3], (P[:, :3] @ own[:, 3] + P[:, 3])[:, None]], 1)
        M[i] = own
    return M


def skin(v, w, M):
    T = np.einsum('vb,bij->vij', w, M)
    return np.einsum('vij,vj->vi', T[:, :, :3], v) + T[:, :, 3]


def clothes(path, v):
    """A garment on this body: its mesh there, its bones' weights, and which
    of the body it hides."""
    ids, ws, offs, scale, dele, mode = [], [], [], [1, 1, 1], [], ''
    for line in open(path, errors='ignore'):
        p = line.split()
        if not p or p[0].startswith('#'):
            continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'):
            k = 'xyz'.index(p[0][0])
            scale[k] = abs(v[int(p[1])][k] - v[int(p[2])][k]) / float(p[3])
        elif p[0] == 'verts':
            mode = 'v'
        elif p[0] == 'delete_verts':
            mode = 'd'
        elif p[0] == 'obj_file':
            file = os.path.join(os.path.dirname(path), line.split(None, 1)[1].strip())
        elif p[0] == 'material':
            mat = os.path.join(os.path.dirname(path), line.split(None, 1)[1].strip())
        elif mode == 'v' and p[0].lstrip('-').isdigit():
            if len(p) >= 9:
                ids.append([int(a) for a in p[:3]]); ws.append([float(a) for a in p[3:6]]); offs.append([float(a) for a in p[6:9]])
            else:
                ids.append([int(p[0])] * 3); ws.append([1, 0, 0]); offs.append([0, 0, 0])
        elif mode == 'd':
            q = [a for a in p if a != 'verts']; j = 0
            while j < len(q):
                if j + 2 < len(q) and q[j + 1] == '-':
                    dele += range(int(q[j]), int(q[j + 2]) + 1); j += 3
                else:
                    if q[j].isdigit():
                        dele.append(int(q[j]))
                    j += 1
    ids, ws, offs = np.array(ids), np.array(ws), np.array(offs)
    at = (v[ids] * ws[..., None]).sum(1) + offs * np.array(scale)
    bones = (WM[ids] * ws[..., None]).sum(1)
    bones = np.clip(bones, 0, None); bones /= np.maximum(bones.sum(1, keepdims=True), 1e-6)
    _, uv, f = obj(file)
    tex = {}
    for line in open(mat, errors='ignore'):
        p = line.split(None, 1)
        if len(p) == 2:
            tex[p[0]] = p[1].strip()
    pic = os.path.join(os.path.dirname(mat), tex['diffuseTexture']) if 'diffuseTexture' in tex else None
    return dict(v=at, w=bones, f=f, uv=uv, pic=pic, hides=dele)


def find(name):
    return glob.glob(f'{ROOT}/*/*/{name}/*.mhclo')[0]


def turn(axis, deg):
    """A turn round any axis of the mesh's (x its left, y up, z ahead)."""
    a = np.array(axis, float)
    a /= np.linalg.norm(a)
    t = math.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K


def to(rest, way):
    """The turn that takes one way to another."""
    a, b = np.array(rest, float), np.array(way, float)
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    x = np.cross(a, b)
    if np.linalg.norm(x) < 1e-6:
        return np.eye(3)
    return turn(x, math.degrees(math.atan2(np.linalg.norm(x), a @ b)))


# Which way its arms lie at rest, and where to put them: each its upper arm's
# way and its forearm's, for its left; its right is the mirror of it.
UPPER, LOWER = np.array([1.57, -1.79, -.02]), np.array([1.25, -1.18, 1.76])


def arm(side, upper, lower, hand=None):
    m = np.array([1 if side == 'L' else -1, 1, 1])
    A = to(UPPER * m, np.array(upper) * m)
    B = to(LOWER * m, A.T @ (np.array(lower) * m))
    out = {f'upperarm01.{side}': A, f'lowerarm01.{side}': B}
    if hand is not None:
        C = (A @ B).T
        out[f'wrist.{side}'] = to(LOWER * m, C @ (np.array(hand) * m))
    return out


HANG = ((.16, -1, -.05), (.05, -1, .22))
STRAP = ((.62, .62, .42), (-.18, 1, .22))
PHONE = ((.24, -1, .10), (-.42, .42, 1))
POLE = ((.22, -.62, .80), (-.10, .80, .75))
LAP = ((.20, -1, .22), (-.30, -.22, 1))


def look(yaw, nod=0.):
    """The head, turned: its neck's own share first."""
    a, b = turn((0, 1, 0), yaw * .30) @ turn((1, 0, 0), nod * .35), turn((0, 1, 0), yaw * .40) @ turn((1, 0, 0), nod * .65)
    return {'neck01': a, 'neck03': a, 'head': b}


def person(shape, wear, skin_name, pose=None, arms=(), head=(0, 0), phone=None, lean=0.):
    """Its meshes: (name, vertices, faces, uvs, picture)."""
    turns = {}
    if pose:
        turns = bvh(glob.glob(f'{ROOT}/poses01/poses/{pose}/*.bvh')[0])
    for side, way in arms:
        for b, R in arm(side, *way).items():
            turns[b] = R
    for b, R in look(*head).items():
        turns[b] = R if not pose else R @ turns.get(b, np.eye(3))
    if lean:
        turns['spine04'] = turn((1, 0, 0), lean) @ turns.get('spine04', np.eye(3))
    v = grown(**shape)
    M = posed(v, turns)
    parts, gone = [], set()
    for n in (*wear, 'low-poly'):
        c = clothes(find(n), v)
        gone |= set(c['hides'])
        parts.append((n, skin(c['v'], c['w'], M), c['f'], c['uv'], c['pic']))
    pic = glob.glob(f'{ROOT}/system/skins/{skin_name}/*.png')[0]
    parts.insert(0, ('skin', skin(v, WM, M), [f for f in BODY if not gone.issuperset(f[0])], BASE_UV, pic))

    def at(bone, p):
        m = M[ORDER.index(bone)]
        return m[:, :3] @ p + m[:, 3]
    seat = at('spine05', joint(v, 'spine05'))
    place = lambda a: (lambda b: np.stack([b[..., 0], -b[..., 2], b[..., 1]], -1))((a - seat) * .1)
    out = [(n, place(a), f, uv, p) for n, a, f, uv, p in parts]
    held = None
    if phone:
        w, f = (at(f'wrist.{phone}', joint(v, b)) for b in (f'wrist.{phone}', f'finger3-2.{phone}'))
        held = place(w + (f - w) * .9)
    return out, held, float(place(v[spans('body')]).min(0)[2]) if not pose else None
