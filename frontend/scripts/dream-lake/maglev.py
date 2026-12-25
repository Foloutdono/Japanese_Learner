"""夢の湖 — the train and the beam it holds, as numbers (plan 360).

The train is a lofted shell: open sections from its skirt's edge on one side,
over the roof, to its skirt's edge on the other, so that it wraps the beam it
runs on and shows no wheel, for it has none. What is painted on it is drawn
here too, seen from the side: its glass, its lamps' recess, its lines. x to
its right, y ahead, z over the beam's top; its tail at y = 0 and, on the lead
car, its nose's tip at LEN. scene.py stands it up and lights it.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter, zoom

LEN, HALF, TOP, LOW = 16.4, 1.58, 2.92, -1.04
GAP = .42                  # between two cars
FLOOR = .22                # what its passengers stand on
NOSE = 6.6                 # how long the nose is
TIP = .60                  # and how high its tip
BEAM = .62                 # half the beam's width
CHANNEL = .84              # half the channel that holds it


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# The section behind the nose, from the skirt's edge up to the crown.
SEC = np.array([(1.16, -1.04), (1.27, -1.01), (1.375, -.84), (1.475, -.42), (1.55, .12), (1.58, .72), (1.565, 1.32), (1.50, 1.90),
                (1.36, 2.36), (1.10, 2.69), (.72, 2.865), (.36, 2.912), (0, 2.92)])


def section(n=97):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(SEC, axis=0).T))]
    c = CubicSpline(d, SEC, bc_type='natural')(np.linspace(0, d[-1], n))
    c[-1] = SEC[-1]
    return c


def nose(q):
    """The nose `q` metres back from its tip: how wide it is and how high,
    of the whole, and where its edge is: its mouth, which is over the beam
    until it is wide enough to come down on both sides of it."""
    t = np.clip(q / NOSE, 0, 1)
    wide = (1 - (1 - np.clip(t / .80, 0, 1)) ** 2.7) ** (1 / 2.25)
    tall = (1 - (1 - t) ** 2.25) ** (1 / 1.80)
    return wide, tall, LOW + 1.46 * (1 - smooth(.10, .32, t)) ** 1.5


def shell(lead, side=-1):
    """Half the shell, (along, up, 3): its `side`, -1 its left."""
    x, z = section().T
    if lead:
        q = np.concatenate([[0, .003, .010, .022, .04, .065, .10, .14, .19, .25, .32, .40, .50, .62, .74, .84], np.arange(.92, 2.3, .07), np.arange(2.3, NOSE, .14), np.linspace(NOSE, LEN - .1, 26), [LEN - .05, LEN]])
    else:
        q = np.concatenate([[0, .05, .1], np.linspace(.4, LEN - .4, 30), [LEN - .1, LEN - .05, LEN]])
    out = []
    for k in q:
        w, h, e = nose(k) if lead else (1., 1., LOW)
        # Over its tip it comes down to it; under it, up.
        up = np.where(z > TIP, TIP + (z - TIP) * h, TIP + (z - TIP) * (TIP - e) / (TIP - LOW))
        r = np.clip(np.where(z > TIP, (z - TIP) / (TOP - TIP), (TIP - z) / (TIP - LOW)), 0, 1)
        px = x * w * (1 - (1 - w) * .42 * r ** 2.4)
        out.append(np.stack([side * px, np.full_like(px, LEN - k), up], -1))
    return np.array(out)


def lining(lead):
    """What is under it: in from its edge, up the channel, over the beam."""
    P = shell(lead)[:, 0]
    P = P[P[:, 1] < LEN - .24] if lead else P
    w, y, e = -P[:, 0], P[:, 1], P[:, 2]
    xi = np.minimum(CHANNEL, np.maximum(w * .80, w - .07))
    lid = np.maximum(.15, e + .10)
    rows = [(w, e), (w - .05 * np.minimum(1, w), e - .012), (xi + .02, e + .01), (xi, e + .06), (xi, lid - .08), (xi - .06, lid), (xi * 0, lid + .02)]
    rows += [(-a, b) for a, b in rows[::-1][1:]]
    return np.stack([np.stack([a, y, b], -1) for a, b in rows], 1)


# ── what is painted on it, seen from the side ──

PPM = 128                  # its pictures' points to the metre
SPAN = (LOW - .06, TOP + .10)

# A car's openings, from its tail: its doors, and its windows between them.
DOORS = (2.75, 12.05)
LEAD_DOORS = (2.75, 8.35)
DOOR = 1.30
SILL, HEAD = 1.00, 2.06


def box(y, z, a, b, r):
    """How far outside a rounded box a point is, in metres."""
    cy, cz, hy, hz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / 2 - r, (b[1] - a[1]) / 2 - r
    dy, dz = np.abs(y - cy) - hy, np.abs(z - cz) - hz
    return np.hypot(np.maximum(dy, 0), np.maximum(dz, 0)) + np.minimum(np.maximum(dy, dz), 0) - r


def windows(lead):
    """Its panes, each (from, to) along it, and its doors."""
    doors = LEAD_DOORS if lead else DOORS
    end = LEN - 5.3 if lead else LEN - .42
    panes, y = [], .42
    for d in (*doors, None):
        stop = end if d is None else d - .20
        n = max(1, round((stop - y) / 1.75))
        for i in range(n):
            a = y + (stop - y) * i / n
            panes.append((a + .05, a + (stop - y) / n - .05))
        if d is not None:
            y = d + DOOR + .20
    return panes, doors


# The lead's visor: its foot and its head, `q` metres back from the tip.
def visor(q):
    foot = SILL - .10 + .50 * smooth(3.3, .45, q)
    head = HEAD + .10 + 1.2 * smooth(5.0, 3.55, q)
    return foot, head


LAMPS = [(1.62, 1.02), (1.33, 1.045), (1.05, 1.08)]      # q, z: three a side
LAMP = .088


def paint(lead):
    """Its maps: colour, how black its glass is, its panes, its light, its
    roughness, and a height for its seams."""
    W, H = round(LEN * PPM), round((SPAN[1] - SPAN[0]) * PPM)
    z, y = np.meshgrid(SPAN[1] - (np.arange(H) + .5) / PPM, (np.arange(W) + .5) / PPM, indexing='ij')
    q = LEN - y
    aa = 1.2 / PPM
    on = lambda d: np.clip(.5 - d / aa, 0, 1)            # inside, of a distance
    line = lambda d, w: np.clip((w / 2 - np.abs(d)) / aa + .5, 0, 1)
    rng = np.random.default_rng(3)
    cloud = lambda s: (lambda n: n / n.std())(gaussian_filter(rng.standard_normal((H, W)), s))

    pearl, satin, black = np.array([.83, .865, .90]), np.array([.40, .47, .56]), np.array([.006, .009, .015])
    c = np.repeat(pearl[None, None], H, 0).repeat(W, 1) * (1 + .006 * cloud(60))[..., None]
    rough = np.full((H, W), .17) + .012 * cloud(40)
    # Its skirt, in a quieter tone, under a crease that lifts over the mouth.
    crease = -.36 + (0 if not lead else 1.0 * smooth(2.9, .75, q))
    s = smooth(crease + .012, crease - .012, z)[..., None]
    c = c * (1 - s) + satin * s
    rough = rough + s[..., 0] * .16
    # Road dirt: none on the pearl; a little under the crease, low down.
    low = smooth(-.45, -1.05, z)[..., None]
    c = c * (1 - low * (.16 + .05 * cloud((30, 3)))[..., None])
    # The ribbon of glass.
    foot, head = visor(q) if lead else (SILL - .10, HEAD + .10)
    if lead:
        g = np.minimum(on(foot - z), on(z - head))
    else:
        g = np.minimum(on(foot - z), on(z - head))
    panes, doors = windows(lead)
    clear = np.zeros((H, W))
    for a, b in panes:
        clear = np.maximum(clear, on(box(y, z, (a, SILL), (b, HEAD), .10)))
    seams = np.zeros((H, W))
    for d in doors:
        leaf = box(y, z, (d, .16), (d + DOOR, HEAD + .20), .10)
        seams = np.maximum(seams, line(leaf, .022))
        g = np.maximum(g, on(box(y, z, (d + .10, .42), (d + DOOR - .10, HEAD + .10), .10)))
        for a in (d + .16, d + DOOR / 2 + .035):
            clear = np.maximum(clear, on(box(y, z, (a, .50), (a + DOOR / 2 - .195, HEAD), .07)))
        seams = np.maximum(seams, line(y - d - DOOR / 2, .014) * (leaf < 0))
    if lead:
        # The cab's: dark, and one can just see in.
        clear = np.maximum(clear, .30 * on(foot + .10 - z) * on(z - head + .14) * smooth(4.86, 4.80, q))
    clear = clear * g
    c = c * (1 - g[..., None]) + black * g[..., None]
    rough = rough * (1 - g) + .035 * g
    # Its panels' seams, and a hatch here and there on the skirt.
    seams = np.maximum(seams, line(z - crease, .016) * (g < .5))
    seams = np.maximum(seams, line(z - 2.42, .010) * (g < .5) * (smooth(4.6, 5.0, q) if lead else 1))
    for k in np.arange(1.4, LEN - (5.2 if lead else 1), 2.72):
        seams = np.maximum(seams, line(y - k, .012) * (z < crease))
        seams = np.maximum(seams, line(box(y, z, (k + .55, -.92), (k + 1.45, -.50), .05), .010))
    if lead:
        # Where the nose is joined on, and its hatch over the coupler.
        seams = np.maximum(seams, line(q - 5.02 - .10 * (z - 1), .014) * (g < .5))
    c = c * (1 - .72 * seams[..., None])
    # A line of light under the glass, which runs into its lamps.
    lift = .56 + (.36 * smooth(4.2, 1.9, q) if lead else 0)
    lit = line(z - lift, .040) * (smooth(1.72, 1.95, q) if lead else 1)
    for d in doors:
        lit = lit * (1 - on(box(y, z, (d - .02, -2), (d + DOOR + .02, 4), .01)))
    c = c * (1 - lit[..., None]) + np.array([.42, .80, .05]) * lit[..., None]
    if lead:
        # The recess its lamps stand in.
        t = np.clip((1.74 - q) / .82, 0, 1)
        mid = np.interp(q, [a for a, _ in LAMPS[::-1]], [b for _, b in LAMPS[::-1]])
        d = np.hypot(np.maximum(np.maximum(q - 1.62, 1.05 - q), 0), z - mid) - .150
        r = on(d)
        c = c * (1 - r[..., None]) + black * r[..., None]
        rough = rough * (1 - r) + .05 * r
        lit = lit * (1 - r)
    return dict(colour=np.clip(c, 0, 1), black=g, clear=clear, lit=lit, rough=np.clip(rough, .03, 1), seams=gaussian_filter(seams, 1.0))


def surface(P, y, z):
    """The point of a half shell (`shell`) seen at (y, z) from its side, and
    which way it faces there."""
    i = np.argmin(np.hypot(P[..., 1] - y, P[..., 2] - z).ravel())
    a, b = np.unravel_index(i, P.shape[:2])
    a, b = np.clip(a, 1, P.shape[0] - 2), np.clip(b, 1, P.shape[1] - 2)
    # From its nearest corner, along its own two ways, to the very point.
    u, v = (P[a + 1, b] - P[a - 1, b]) / 2, (P[a, b + 1] - P[a, b - 1]) / 2
    k = np.linalg.lstsq(np.stack([u[1:], v[1:]], 1), np.array([y, z]) - P[a, b][1:], rcond=None)[0]
    n = np.cross(u, v)
    n /= np.linalg.norm(n)
    p = P[a, b] + k[0] * u + k[1] * v
    return p, n * np.sign(n[0] * p[0] + 1e-9)
