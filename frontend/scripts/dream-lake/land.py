"""Fuji and the far shore, from their own terrain (SRTM, 1 arc second), seen
over Lake Kawaguchi from its north shore. x right, y away, z over the lake."""
import gzip, os, math
import numpy as np
from scipy import ndimage as ndi

HGT = os.path.join(os.environ['DREAM_SOURCES'], 'dem/N35E138.hgt.gz')
EYE = (35.5232, 138.7470)
SUMMIT = (35.3628, 138.7307)
LAKE = 832.

def lin(h):
    return np.array([((v / 255 + .055) / 1.055) ** 2.4 if v > 10 else v / 255 / 12.92 for v in (h >> 16 & 255, h >> 8 & 255, h & 255)])

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def noise(shape, scale, seed, o=4):
    r = np.random.default_rng(seed); s = 0; n = 0; a = 1
    for k in range(o):
        g = ndi.gaussian_filter(r.standard_normal(shape), scale / 2 ** k, mode='wrap'); s = s + a * g / g.std(); n += a * a; a *= .62
    return s / math.sqrt(n)

def ground(e, n, scale, seed, o=4):
    """The same, laid on the ground: `scale` in metres. Cut to the way we
    look instead, it runs down a steep slope in streaks."""
    cell = scale / 5
    return ndi.map_coordinates(noise((2048, 2048), 5, seed, o), [e / cell, n / cell], order=1, mode='grid-wrap')

def land(at, tall, day, nu=3000, nv=940, wide=1.15):
    """`at`: where Fuji's top stands, right of ahead, as a tangent; `tall`:
    how much higher than life it is."""
    H = np.frombuffer(gzip.open(HGT).read(), '>i2').reshape(3601, 3601).astype('f4')
    H = ndi.median_filter(H, 3)
    ky = 111320.; kx = ky * math.cos(math.radians(EYE[0]))
    to = np.array([(SUMMIT[1] - EYE[1]) * kx, (SUMMIT[0] - EYE[0]) * ky]); d = np.hypot(*to)
    face = math.atan2(to[0], to[1]) - math.atan(at)          # the way we look, from north
    az = np.linspace(-wide, wide, nu); az = np.arctan(np.linspace(math.tan(-wide), math.tan(wide), nu))
    r = np.concatenate([np.geomspace(700, 9000, nv * 3 // 5, endpoint=False), np.linspace(9000, 26000, nv - nv * 3 // 5)])
    A, R = np.meshgrid(az, r, indexing='ij')
    e, n = R * np.sin(face + A) , R * np.cos(face + A)
    lat, lon = EYE[0] + n / ky, EYE[1] + e / kx
    row, col = (36 - lat) * 3600, (lon - 138) * 3600
    inside = (row >= 0) & (row <= 3600) & (col >= 0) & (col <= 3600)
    z = ndi.map_coordinates(H, [np.clip(row, 0, 3600), np.clip(col, 0, 3600)], order=3, mode='nearest')
    z = np.where(inside, z, np.minimum(z, 1100)) - LAKE
    # The survey has the roofs and the trees along the water: a wall round
    # the lake. The ground comes down to it instead, over its last stretch.
    wet = H - LAKE < 7
    step = (ky / 3600, kx / 3600)
    out = ndi.distance_transform_edt(~wet, step) - ndi.distance_transform_edt(wet, step)
    out = ndi.map_coordinates(ndi.gaussian_filter(out, 1.), [np.clip(row, 0, 3600), np.clip(col, 0, 3600)], order=1, mode='nearest')
    lake = out <= 0
    z = np.clip(z, 1.5, None) * (.06 + .94 * smooth(0, 420, out))
    x, y = R * np.sin(A), R * np.cos(A)
    P = np.stack([x, y, z * tall], -1)
    # Its own relief, a little more than life, or it all lies flat in the haze.
    m = np.cross(np.gradient(P * [1, 1, 1.15], axis=0), np.gradient(P * [1, 1, 1.15], axis=1)); m /= np.linalg.norm(m, axis=-1, keepdims=True) + 1e-9; m *= np.sign(m[..., 2:] + 1e-9)
    low = np.array((.86, -.34, .40)); low /= np.linalg.norm(low)
    lit = np.clip((m * low).sum(-1), 0, 1)
    amb = .5 + .5 * m[..., 2]
    # Trees: what a wooded slope is made of, near.
    g0, g1, g2 = ground(e, n, 11, 5), ground(e, n, 34, 3), ground(e, n, 135, 4)
    near = np.exp(-R / 5200)
    lit = np.clip(lit * (1 + near * (.26 * g0 + .24 * g1 + .12 * g2)), 0, 1.3)
    alt = z + LAKE
    slope = 1 - m[..., 2]
    snowline = 2550 + 130 * g2 + 95 * g1 + 520 * smooth(.25, .75, slope) - 260 * lit
    snow = smooth(-150, 190, alt - snowline)[..., None]
    sh, li = ((0x35568c, 0x9fb6c9) if day else (0x0e2350, 0x3f69a8))
    rock = lin(sh) + (lin(li) - lin(sh)) * (lit ** 1.1)[..., None]
    ws, wl = ((0x7fa5da, 0xffffff) if day else (0x3a62ab, 0xdcebff))
    white = lin(ws) + (lin(wl) - lin(ws)) * smooth(.10, .92, lit)[..., None]
    ts, tl = ((0x1d4552, 0x78a392) if day else (0x061735, 0x1c4a72))
    wood = (lin(ts) + (lin(tl) - lin(ts)) * (lit ** .9)[..., None]) * (.75 + .4 * amb)[..., None]
    k = smooth(1500, 2350, alt + 90 * g2)[..., None]
    c = (wood * (1 - k) + rock * k) * (1 - snow) + white * snow
    # The air between: more of it low down than up there.
    hz = lin(0xb4dbf5 if day else 0x3f86bd)
    thick = (1 - np.exp(-R / (15500 if day else 17500) * np.exp(-np.clip(z, 0, None) / 2300)))
    veil = np.exp(-np.clip(z, 0, None) / 210) * smooth(2500, 9000, R) * .55
    a = np.clip(thick + veil * (1 - thick), 0, .985)[..., None]
    c = c * (1 - a) + hz * a
    P[lake, 2] = -30
    return P, c, lake


def streets(v, wet, rng, n=760):
    """Where the town's lights are: along the water and up the first slopes,
    in the flats, thick here and thin there."""
    r = np.hypot(v[..., 0], v[..., 1])
    flat = np.exp(-np.hypot(*np.gradient(v[..., 2], axis=(0, 1))) / 14)
    crowd = smooth(-.4, 1.6, noise(r.shape, 26, 9))
    w = np.where(wet | (r > 7600), 0, np.exp(-v[..., 2] / 62) * flat * crowd * np.exp(-(r - 1800) / 3600))
    i = rng.choice(w.size, n, p=(w / w.sum()).ravel())
    p = v.reshape(-1, 3)[i]
    return p[:, 0], p[:, 1], p[:, 2] + rng.uniform(1, 7, n), r.ravel()[i]
