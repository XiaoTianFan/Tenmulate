"""Tennis proportions and tailored clothing over the CC0 neutral base character."""

import numpy as np
from athlete_mesh import Skin, normals, topology

SKIN = [0.569, 0.274, 0.157]
CREAM = [0.84, 0.887, 0.9]
INK = [0.015, 0.038, 0.078]


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def profile(values, pairs):
    x, y = zip(*pairs)
    return np.interp(values, x, y)


def reshape(base, names):
    """Keep the centreline and socket reach of each segment while tapering its section."""
    x, y, z = base.p.T
    a, s = abs(x), np.sign(x)
    # Slender upper arm, gentle flare at the deltoid, rounder elbow and ulnar taper.
    arm = smooth(a, 0.148, 0.237) * smooth(y, 1.28, 1.363)
    radius_y = profile(
        a,
        [
            (0.17, 0.94),
            (0.225, 0.74),
            (0.28, 0.733),
            (0.34, 0.77),
            (0.4, 0.74),
            (0.445, 0.754),
            (0.468, 0.73),
            (0.497, 0.734),
            (0.54, 0.734),
            (0.60, 0.765),
            (0.67, 0.86),
            (0.71, 0.92),
            (0.746, 1),
        ],
    )
    radius_z = profile(
        a,
        [
            (0.17, 0.9),
            (0.23, 0.78),
            (0.28, 0.74),
            (0.34, 0.692),
            (0.4, 0.693),
            (0.455, 0.789),
            (0.49, 0.79),
            (0.54, 0.825),
            (0.607, 0.806),
            (0.66, 0.847),
            (0.704, 0.875),
            (0.752, 0.93),
        ],
    )
    arm_y = profile(
        a,
        [
            (0.18, 1.453),
            (0.24, 1.452),
            (0.273, 1.446),
            (0.32, 1.431),
            (0.38, 1.428),
            (0.45, 1.44),
            (0.55, 1.444),
            (0.64, 1.446),
            (0.717, 1.45),
        ],
    )
    arm_z = profile(
        a,
        [
            (0.19, -0.07),
            (0.285, -0.078),
            (0.378, -0.071),
            (0.45, -0.081),
            (0.5, -0.085),
            (0.61, -0.075),
            (0.72, -0.065),
        ],
    )
    arm_center = profile(
        a,
        [
            (0.185, 1.451),
            (0.23, 1.448),
            (0.27, 1.448),
            (0.32, 1.444),
            (0.38, 1.443),
            (0.45, 1.451),
            (0.55, 1.45),
            (0.64, 1.45),
            (0.717, 1.45),
        ],
    )
    ay = arm_center + (y - arm_y) * radius_y
    az = -0.066 - 0.005 * smooth(0.71 - a, 0, 0.22) + (z - arm_z) * radius_z

    # Lean ribcage, flowing over the lumbar hollow and into a higher waistband.
    torso_x = profile(
        y,
        [
            (0.83, 0.938),
            (0.95, 0.971),
            (1.01, 0.952),
            (1.086, 0.901),
            (1.145, 0.94),
            (1.19, 1.018),
            (1.25, 0.949),
            (1.3, 0.867),
            (1.365, 0.842),
            (1.412, 0.90),
            (1.476, 0.958),
            (1.556, 0.878),
        ],
    )
    torso_z = profile(
        y,
        [
            (0.79, 0.933),
            (0.973, 0.923),
            (1.037, 0.882),
            (1.124, 0.956),
            (1.19, 1.01),
            (1.26, 0.883),
            (1.32, 0.81),
            (1.38, 0.802),
            (1.47, 0.855),
            (1.515, 0.945),
            (1.56, 0.846),
        ],
    )
    tx = x * torso_x
    tz = -0.025 + (z + 0.025) * torso_z
    tz -= smooth(y, 1.09, 1.18) * smooth(y, 1.275, 1.19) * smooth(z, -0.108, -0.035) * 0.005
    tx = mix(tx, x, arm)
    ty = mix(y, ay, arm)
    tz = mix(tz, az, arm)

    # Vary calf, patella and lower thigh width independently of the hip spacing.
    px = profile(
        y,
        [
            (0.09, 0.122),
            (0.22, 0.127),
            (0.37, 0.126),
            (0.48, 0.126),
            (0.54, 0.121),
            (0.64, 0.115),
            (0.7, 0.111),
            (0.76, 0.105),
            (0.83, 0.1),
            (0.91, 0.096),
        ],
    )
    pz = profile(
        y,
        [
            (0.09, -0.084),
            (0.25, -0.086),
            (0.37, -0.084),
            (0.45, -0.073),
            (0.51, -0.058),
            (0.54, -0.045),
            (0.60, -0.039),
            (0.72, -0.032),
            (0.8, -0.027),
        ],
    )
    leg_x = profile(
        y,
        [
            (0.09, 0.858),
            (0.175, 0.917),
            (0.246, 0.858),
            (0.302, 0.827),
            (0.372, 0.791),
            (0.414, 0.815),
            (0.479, 0.801),
            (0.509, 0.855),
            (0.545, 0.824),
            (0.592, 0.783),
            (0.65, 0.80),
            (0.71, 0.841),
            (0.8, 0.854),
            (0.88, 0.895),
        ],
    )
    leg_z = profile(
        y,
        [
            (0.09, 0.72),
            (0.19, 0.745),
            (0.296, 0.776),
            (0.371, 0.81),
            (0.433, 0.774),
            (0.509, 0.748),
            (0.553, 0.726),
            (0.604, 0.766),
            (0.687, 0.793),
            (0.763, 0.819),
            (0.865, 0.89),
        ],
    )
    cx = profile(
        y,
        [
            (0.1, 0.115),
            (0.24, 0.116),
            (0.375, 0.117),
            (0.48, 0.116),
            (0.58, 0.112),
            (0.72, 0.103),
            (0.85, 0.095),
        ],
    )
    cz = profile(
        y,
        [
            (0.1, -0.087),
            (0.24, -0.076),
            (0.36, -0.072),
            (0.42, -0.064),
            (0.485, -0.049),
            (0.537, -0.034),
            (0.595, -0.028),
            (0.721, -0.028),
            (0.82, -0.03),
        ],
    )
    fraction = smooth(y, 0.923, 0.78)
    tx = mix(tx, s * (cx + (a - px) * leg_x), fraction)
    tz = mix(tz, cz + (z - pz) * leg_z, fraction)

    # Ease the deltoid into the trapezius and keep the neck narrow beneath
    # the jaw. The shoulder joint and the striking arm stay at their bind locations.
    trap = smooth(y, 1.39, 1.512) * (1 - smooth(y, 1.51, 1.579))
    ty += (0.031 * smooth(a, 0.21, 0.041) + 0.009 * smooth(a, 0.241, 0.15)) * trap
    tx *= 1.0 - 0.044 * trap * smooth(a, 0.23, 0.138)

    # Smooth neutral features and a rounded jaw, with no individual likeness.
    head = smooth(y, 1.512, 1.635) * smooth(a, 0.165, 0.092)
    hx = x * profile(
        y, [(1.524, 0.894), (1.58, 0.824), (1.614, 0.85), (1.655, 0.92), (1.71, 0.956), (1.792, 0.956)]
    )
    hy = y + profile(y, [(1.51, 0.02), (1.562, 0.054), (1.61, 0.05), (1.75, 0.041), (1.812, 0.03)])
    hz = (z + 0.01) * 0.94 - 0.007
    # Shorten the chin, fill the angle of the jaw, and soften the orbital ridge.
    jaw = smooth(hy, 1.595, 1.635) * smooth(hy, 1.712, 1.65)
    face = smooth(hz, -0.039, 0.032)
    hx *= 1 + 0.214 * jaw + 0.058 * face
    hz += (0.012 * smooth(hy, 1.69, 1.617) - 0.003 * smooth(hy, 1.69, 1.711)) * face
    hy += 0.014 * smooth(hy, 1.689, 1.61) * smooth(hz, -0.04, 0.044)
    hy -= 0.012 * smooth(hy, 1.677, 1.742) * smooth(hy, 1.837, 1.762)
    hy += smooth(hz, -0.025, 0.035) * smooth(hy, 1.665, 1.615) * (0.009 - 0.008 * smooth(abs(hx), 0.0, 0.035))
    hx *= 1.0 + 0.13 * smooth(hy, 1.667, 1.628) * smooth(hz, 0.015, 0.046)
    hz += (
        0.004
        * smooth(hy, 1.74, 1.676)
        * smooth(hy, 1.604, 1.645)
        * smooth(hz, 0.016, 0.026)
        * smooth(a, 0.015, 0.042)
    )
    hx *= 1.0 + smooth(hy, 1.61, 1.682) * (0.058 - 0.031 * smooth(abs(hx), 0.071, 0.081))
    lower = smooth(hy, 1.7, 1.628) * smooth(hz, -0.03, 0.056)
    hx *= 1.0 + 0.062 * lower
    hy -= (0.013 - 0.007 * smooth(abs(hx), 0.027, 0.0)) * lower
    hz += 0.006 * lower * smooth(hz, 0.083, 0.040)
    hy -= 0.006 * smooth(abs(hx), 0.066, 0.084) * smooth(hz, 0.043, 0.018)
    # Match the head weighting across lips, eyes and brow during neck turns.
    px = mix(tx, hx, head)
    py = mix(ty, hy, head)
    pz = mix(tz, hz, head)
    neck = smooth(py, 1.53, 1.593) * smooth(py, 1.665, 1.61) * smooth(abs(px), 0.14, 0.08)
    px *= 1.0 - 0.222 * neck
    pz += neck * (0.008 - 0.24 * np.minimum(0.0, pz + 0.045))
    # Oval cervical section. Reduce the bulge where the nape meets the skull.
    band = smooth(py, 1.537, 1.593) * smooth(py, 1.68, 1.626) * smooth(abs(px), 0.129, 0.078)
    axis = profile(py, [(1.55, -0.041), (1.588, -0.025), (1.612, -0.016), (1.632, -0.011), (1.66, -0.005)])
    rx = profile(
        py, [(1.548, 0.114), (1.567, 0.083), (1.588, 0.063), (1.606, 0.055), (1.625, 0.052), (1.649, 0.055)]
    )
    rz = profile(py, [(1.548, 0.073), (1.574, 0.061), (1.590, 0.056), (1.615, 0.054), (1.648, 0.055)])
    radius = np.sqrt((px / rx) ** 2 + ((pz - axis) / rz) ** 2)
    strength = 0.85 * band * (1 - smooth(py, 1.593, 1.615) * smooth(pz, -0.023, 0.04))
    weight = mix(1.0, 1 / np.maximum(0.61, radius), strength)
    px *= weight
    pz = axis + (pz - axis) * weight
    pz += 0.007 * smooth(pz, 0.0, -0.06) * smooth(py, 1.56, 1.626) * smooth(py, 1.716, 1.654)
    pz += 0.010 * smooth(pz, 0.003, -0.041) * smooth(py, 1.622, 1.663) * smooth(py, 1.709, 1.666)
    # Round the jaw and chin into the cheeks.
    chin = smooth(py, 1.59, 1.61) * smooth(py, 1.668, 1.62) * smooth(pz, -0.003, 0.042)
    py += 0.0065 * chin * smooth(abs(px), 0.037, 0.008)
    pz += chin * (0.007 * smooth(abs(px), 0.013, 0.042) - 0.002)
    px *= 1 + chin * 0.039 * smooth(abs(px), 0.07, 0.045)
    # Flare into the clavicles and expose the two sternocleidomastoid ridges.
    bridge = smooth(py, 1.518, 1.574) * smooth(py, 1.647, 1.601) * smooth(abs(px), 0.142, 0.069)
    px *= 1 + 0.042 * bridge
    line = 0.02 + 0.408 * (py - 1.574)
    pz += (
        0.0036
        * bridge
        * smooth(py, 1.567, 1.59)
        * smooth(pz, -0.035, 0.01)
        * smooth(abs(abs(px) - line), 0.02, 0.001)
    )
    # Reduce the deep lip shelf on the stock face.
    lip = (
        smooth(py, 1.647, 1.664)
        * smooth(py, 1.69, 1.678)
        * smooth(abs(px), 0.032, 0.013)
        * smooth(pz, 0.05, 0.08)
    )
    pz += lip * 0.47 * (0.089 - pz)
    pz -= 0.003 * smooth(pz, 0.096, 0.106)
    # Relax upper lids while keeping both eyes seated in their sockets.
    lid = smooth(py, 1.728, 1.735) * smooth(py, 1.747, 1.739) * smooth(pz, 0.033, 0.066)
    py -= 0.0008 * lid * smooth(abs(px), 0.009, 0.021)
    # Chin undercut.
    throat = smooth(py, 1.57, 1.606) * smooth(py, 1.646, 1.624) * smooth(pz, 0.002, 0.023)
    pz -= 0.006 * throat * smooth(pz, 0.075, 0.047)
    py -= 0.004 * throat * smooth(pz, 0.026, 0.061)
    # Keep neck out of scapula rotation when the arms go up.
    blend = smooth(py, 1.54, 1.603) * smooth(abs(px), 0.131, 0.079)
    joint = smooth(py, 1.576, 1.718)
    rigidity = np.maximum(
        smooth(py, 1.648, 1.697),
        smooth(pz, 0.014, 0.043) * smooth(py, 1.591, 1.61) * smooth(abs(px), 0.11, 0.081),
    )
    joint = mix(joint, 1.0, rigidity)
    w = base.w * (1 - blend)[:, None]
    w[:, names.index("neck_01")] += (1.0 - joint) * blend
    w[:, names.index("Head")] += joint * blend
    points = np.column_stack((px, py, pz))
    # Relax the lower face and nape without smoothing the mouth or eyelids.
    relax = np.maximum(
        chin,
        smooth(py, 1.624, 1.638)
        * smooth(py, 1.72, 1.678)
        * smooth(pz, 0.04, 0.017)
        * smooth(abs(px), 0.085, 0.055),
    )
    edges, _ = topology(base.f)
    src, dst = np.concatenate((edges, edges[:, ::-1])).T
    degree = np.bincount(src)
    for _ in range(3):
        adjacent = np.zeros_like(points)
        np.add.at(adjacent, src, points[dst])
        points = mix(points, adjacent / degree[:, None], relax[:, None] * 0.35)
    drape_shoulders(points, w, names, src, dst, degree)
    return Skin(points, w, base.f)


def drape_shoulders(points, w, names, src, dst, degree):
    """Fit the raglan across the shoulder girdle before cutting the shirt."""
    # The back of the sleeve follows the shoulder blade until the arm socket.
    # Reduce how much gets pulled across the torso during deep rotations.
    x, y, z = points.T
    a = abs(x)
    insertion = (
        smooth(a, 0.095, 0.159) * smooth(a, 0.261, 0.173) * smooth(z, -0.075, -0.117) * smooth(y, 1.316, 1.423)
    )
    for side in ("l", "r"):
        arm = names.index("upperarm_" + side)
        shifted = w[:, arm] * insertion * 0.56
        w[:, arm] -= shifted
        w[:, names.index("clavicle_" + side)] += shifted * 0.58
        w[:, names.index("spine_03")] += shifted * 0.42

    # Soften the deltoid and let the fabric bridge the ridges of the rib cage.
    back = smooth(a, 0.105, 0.19) * smooth(a, 0.34, 0.24) * smooth(y, 1.351, 1.436)
    z += 0.009 * back * smooth(z, -0.071, -0.127)
    y -= 0.005 * back * smooth(y, 1.463, 1.514)
    cloth = smooth(y, 1.04, 1.20) * smooth(y, 1.59, 1.517) * smooth(a, 0.32, 0.24)
    for _ in range(4):
        mean = np.zeros_like(points)
        np.add.at(mean, src, points[dst])
        points += 0.43 * cloth[:, None] * (mean / degree[:, None] - points)

    # Spread the socket weights along the front of the sleeve and underarm.
    # Keep the neck, back, lower torso and sleeve hems stable.
    ease = smooth(a, 0.103, 0.172) * smooth(a, 0.327, 0.251) * smooth(y, 1.311, 1.393)
    ease *= 0.09 + 0.91 * smooth(z, -0.135, -0.049)
    mask = ease[src] > 0
    region, indices = np.unique(src[mask], return_inverse=True)
    neighbors = dst[mask]
    mean = np.empty_like(w[region])
    for _ in range(46):
        mean.fill(0)
        np.add.at(mean, indices, w[neighbors])
        w[region] += ease[region, None] * 0.69 * (mean / degree[region, None] - w[region])


def hemmed(model, piece, panel, color, distance, clearance, extra=0):
    """Turn open fabric edges back to the shared seam of the underlying skin."""
    p = piece.p
    n = normals(p, piece.f)
    lifted = p + n * (clearance + extra)[:, None]
    model.add(Skin(lifted, piece.w, piece.f), panel, color, distance)
    _, lookup = topology(piece.f)
    # Use the directed half-edges so the underside has consistent winding.
    boundary = piece.f[:, (0, 1, 1, 2, 2, 0)].reshape(-1, 2)[np.bincount(lookup.ravel())[lookup.ravel()] == 1][
        :, ::-1
    ]
    ids, ij = np.unique(boundary, return_inverse=True)
    i, j = ij.reshape(-1, 2).T
    k = len(ids)
    base = p[ids]
    strip = Skin(
        np.vstack((lifted[ids], base)),
        np.tile(piece.w[ids], (2, 1)),
        np.vstack((np.stack((i, j, i + k), axis=1), np.stack((i + k, j, j + k), axis=1))),
    )
    model.add(strip, panel, np.asarray(color) * 0.56, np.tile(distance[ids], 2))


def skin_normals(head):
    """Smooth shading at the cheek, mouth and ears with no extra draw or skin weights."""
    p = head.p
    n = normals(p, head.f)
    edges, _ = topology(head.f)
    src, dst = np.concatenate((edges, edges[:, ::-1])).T
    x, y, z = p.T
    # Respect creases around the eyes and ears. Bound the influence of long edges.
    soft = smooth(y, 1.595, 1.643) * (1 - smooth(y, 1.718, 1.723) * smooth(z, 0.032, 0.067))
    soft *= 1.0 - 0.60 * smooth(z, 0.084, 0.101) * smooth(y, 1.68, 1.69)
    soft *= 1.0 - 0.36 * smooth(abs(x), 0.067, 0.079) * smooth(y, 1.64, 1.66)
    lip = smooth(np.abs(x), 0.043, 0.019) * smooth(z, 0.052, 0.078) * smooth(abs(y - 1.67), 0.021, 0.012)
    soft += lip * 0.47
    weight = np.clip((n[src] * n[dst]).sum(axis=1) + 0.42, 0, 1)
    weight *= 0.010 / (0.01 + np.linalg.norm(p[src] - p[dst], axis=1))
    total = np.maximum(np.bincount(src, weights=weight), 0.001)
    for _ in range(3):
        local = np.zeros_like(n)
        np.add.at(local, src, n[dst] * weight[:, None])
        n = mix(n, local / total[:, None], 0.46 * soft[:, None])
        n /= np.linalg.norm(n, axis=1)[:, None]
    return n


def skinned_body(model, raw):
    # Refine the bends, collar and long triangles below the cheekbones.
    # Keep the existing dense rows around the eyes and on the fingers.
    def refine(p, length):
        x, y, _ = p.T
        knee = abs(y - 0.54) < 0.068
        elbow = (abs(abs(x) - 0.456) < 0.064) & (y > 1.36)
        collar = (y > 1.516) & (abs(x) < 0.205)
        limit = np.where(knee | elbow | collar, 0.017, 0.025)
        face = (y >= 1.6) & (y < 1.691) & (p[:, 2] > -0.01) & (length > 0.018)
        return face | ((abs(x) < 0.716) & (y < 1.60) & (y > 0.09) & (length > limit))

    raw = raw.subdivide(refine)
    body = reshape(raw, model.names)
    _, body = body.cut(body.p[:, 1] - 0.059)
    legs, upper = body.cut(body.p[:, 1] - 1.018)

    def hem(p):
        x, y, z = p.T
        return y - 0.70 + 0.023 * smooth(abs(x), 0.153, 0.197) - 0.011 * smooth(z, -0.04, 0.068)

    low, shorts = legs.cut(hem(legs.p))
    socks, bare = low.cut(low.p[:, 1] - 0.237)
    model.add(bare, 0, SKIN)
    sock = socks.p[:, 1] - 0.237
    thick = 0.002 + 0.0013 * smooth(sock, -0.015, -0.009)
    hemmed(model, socks, 1, CREAM, -sock, thick)
    x, y, z = shorts.p.T
    # Taper the inseam into the crotch where the legs pass on a long stride.
    inseam = smooth(y, 0.715, 0.84) * smooth(y, 0.912, 0.87)
    x += 0.007 * np.tanh(x / 0.014) * smooth(abs(x), 0.078, 0.024) * inseam
    d = hem(shorts.p)
    # Leave space between the inside hems through crossover and backpedal steps.
    fullness = (0.005 + 0.014 * smooth(y, 0.906, 0.70)) * smooth(abs(x), 0.027, 0.096)
    side = smooth(abs(x), 0.021, 0.09)
    pleat = side * (
        0.002 * np.cos(95 * x + 3 * np.sin(14 * y) + 6 * z)
        + 0.002 * np.sin(86 * z + 18 * y - 4 * np.cos(21 * x))
    )
    hemmed(model, shorts, 2, INK, d, fullness, 0.001 + pleat + side * 0.0025 * smooth(d, 0.014, 0.003))

    def collar(p):
        x, y, z = p.T
        return y - 1.6025 + 0.034 * smooth(z, -0.068, 0.026) - 0.005 * smooth(abs(x), 0.011, 0.058)

    shirt, head = upper.cut(collar(upper.p))
    x, y, z = head.p.T
    # Soft shadow at the chin and lip.
    jaw = smooth(y, 1.606, 1.622) * smooth(y, 1.664, 1.631) * smooth(z, -0.017, 0.032)
    mouth = smooth(abs(y - 1.67), 0.016, 0.005) * smooth(abs(x), 0.036, 0.018) * smooth(z, 0.053, 0.075)
    falloff = 1 - 0.22 * jaw * smooth(z, 0.088, 0.06) - 0.145 * mouth
    model.add(head, 3, np.array(SKIN) * falloff[:, None], normal=skin_normals(head))
    shirt, arms = shirt.cut(abs(shirt.p[:, 0]) - 0.339)
    arm, hand = arms.cut(abs(arms.p[:, 0]) - 0.65)
    model.add(arm, 0, SKIN)
    band, fingers = hand.cut(abs(hand.p[:, 0]) - 0.699)
    model.add(fingers, 0, SKIN)
    cuff = abs(band.p[:, 0]) - 0.65
    hemmed(model, band, 4, INK, cuff, 0.006 + 0.003 * np.sin(cuff * np.pi / 0.049))
    x, y, z = shirt.p.T
    sleeve = 0.339 - abs(x)
    d = np.minimum(np.minimum(sleeve, -collar(shirt.p)), y - 1.018)
    waist = 1.0 - smooth(y, 1.018, 1.29)
    fold = 0.0025 * np.cos(54 * y + np.sin(23 * x) * 2.3 + 5 * z + 4 * x) + 0.0016 * np.cos(
        102 * y - 40 * x + 7 * z
    )
    fullness = 0.006 + 0.002 * smooth(abs(x), 0.23, 0.32) + (0.007 + 0.44 * fold) * waist
    fullness *= 0.38 + 0.62 * smooth(-collar(shirt.p), 0, 0.082)
    hemmed(model, shirt, 5, CREAM, d, fullness, 0.002 * smooth(d, 0.006, 0.0008) + fold * (0.12 + 0.23 * waist))


def eyes(model, base):
    # Reuse the base kit's eyes, which are inactive in the source scene.
    eyes = reshape(base.skin(1), model.names)
    model.add(eyes, 6, [0.57, 0.494, 0.412])


def trainers(model, carrier):
    # Longitudinal sections of the court shoe. Dimensions in mm. Rear tread
    # height follows the calibrated heel-to-toe supports of the motion carrier.
    tread = float(carrier.read(0)[:, 1].min()) * 1000
    # z, centre x, half width, tread height, upper height, collar hollow
    stations = np.array(
        [
            [-146, 116, 4, -8.0, 62, 0],
            [-143, 116, 20, -10.8, 78, 0],
            [-135, 116, 33, -13.7, 91, 0],
            [-122, 116, 40, -15.6, 90, 14],
            [-105, 116, 43, tread, 80, 40],
            [-86, 116, 43, -15.7, 76, 38],
            [-66, 117, 43, -13.4, 77, 35],
            [-53, 117, 43, -9.7, 88, 26],
            [-44, 117, 43, -6.5, 98, 6],
            [-32, 118, 43, -3.8, 95, 0],
            [-18, 119, 45, -2.6, 81, 0],
            [0, 120, 48, -2.5, 70, 0],
            [23, 121, 51, -2.3, 59, 0],
            [44, 122, 54, -2.1, 51, 0],
            [63, 122, 55, -1.6, 48, 0],
            [79, 120, 54, -1.1, 48, 0],
            [95, 119, 51, 0.1, 47, 0],
            [111, 116, 47, 1.6, 45, 0],
            [125, 113, 41, 3.6, 43, 0],
            [136, 110, 33, 5.2, 40, 0],
            [143, 107, 23, 6.3, 33, 0],
            [147, 106, 5, 7.8, 27, 0],
        ],
        float,
    )
    rings = []
    for z, x, rx, y, top, dip in stations:
        rear = smooth(z, 23, -86)
        side = top - (12 + 7 * rear) + min(16, dip * 0.6)
        midsole = y + 16 + 8 * rear - 5 * smooth(z, 117, 148)
        u = smooth(dip, 0, 24)
        rim = 0.58 + 0.22 * u
        # x radius, elevation, distance along the surface from the welt.
        half = [
            (0, y, -2.0),
            (0.67, y + 0.15, -2.0),
            (0.925, y + 1.2, -1.7),
            (1.0, y + 4.8, -1.18),
            (1.0, midsole - 2, -0.19),
            (0.963, midsole, 0),
            (0.94, midsole + 1.1, 0.1),
            (0.926, (side + midsole) * 0.5, 0.43),
            (0.907, side, 0.7),
            (rim, top - 2, 1.0),
            (0.52, top - dip * 0.4 - 0.72, 1.14),
            (0, top - dip, 1.28),
        ]
        ring = half + [(-q, h, d) for q, h, d in half[-2:0:-1]]
        rings.append(
            [
                (x + rx * q, h + q * smooth(z, -24, 25), z + smooth(z, -102, -146) * smooth(h, 36, 88) * 7, d)
                for q, h, d in ring
            ]
        )
    u = np.array(rings).reshape(-1, 4)
    pts = u[:, :3] / 1000
    count = len(rings[0])
    # Connect matching trim rows across the tip and heel.
    caps = [[0, 1, count - 1]]
    for i in range(1, count // 2 - 1):
        caps.extend([[i, i + 1, count - i], [i + 1, count - i - 1, count - i]])
    i = count // 2
    caps = np.array(caps + [[i - 1, i, i + 1]])
    faces = np.vstack((grid_faces(len(stations), count), caps[:, ::-1], caps + len(pts) - count))
    _, y, z = pts.T
    toe = smooth(z, 0.008, 0.094)
    heel = smooth(z, -0.028, -0.166)
    calf = heel * 0.198 + smooth(y, 0.011, 0.123) * smooth(z, -0.018, -0.079) * 0.681
    for sign, side in [(1, "l"), (-1, "r")]:
        w = np.zeros((len(pts), len(model.names)))
        w[:, model.names.index("calf_" + side)] = calf
        w[:, model.names.index("ball_" + side)] = toe
        w[:, model.names.index("foot_" + side)] = 1.0 - calf - toe
        model.add(Skin(pts * [sign, 1, 1], w, faces if sign == 1 else faces[:, ::-1]), 7, CREAM, u[:, 3])


def grid_faces(rows, cols, wrap=True, reverse=False):
    i = np.arange(cols * (rows - 1)).reshape(rows - 1, cols)
    if not wrap:
        i = i[:, :-1]
    i = i.ravel()
    j = np.where(i % cols == cols - 1, i - cols + 1, i + 1)
    faces = np.vstack((np.stack((i, j, i + cols), axis=1), np.stack((i + cols, j, j + cols), axis=1)))
    return faces[:, ::-1] if reverse else faces


def cap(model, top):
    def rigid(p, f, panel, color, uv):
        w = np.zeros((len(p), len(model.names)))
        w[:, model.names.index("Head")] = 1
        model.add(Skin(p, w, f), panel, color, uv)

    # Lower edge of a six-panel performance cap. The saddle rises over the ears.
    count = 48
    a = np.arange(count) * np.pi * 2 / count
    dx, dz = np.sin(a), np.cos(a)
    low = 1.752 + 0.025 * dz + 0.013 * abs(dx) ** 8
    levels = [
        (0.961, 0.038),
        (0.99, 0),
        (1.0, 0.012),
        (1.0, 0.145),
        (0.998, 0.168),
        (0.999, 0.187),
        (0.974, 0.38),
        (0.908, 0.59),
        (0.788, 0.747),
        (0.64, 0.864),
        (0.45, 0.934),
        (0.237, 0.981),
        (0.062, 0.992),
    ]
    pts = []
    for size, t in levels:
        seam = 0.0016 * np.cos(6 * a) * smooth(t, 0.16, 0.36)
        r = size * (1.0 - 0.025 * abs(dx) * abs(dz))
        pts.append(
            np.stack(
                (r * dx * (0.084 + seam), low + (top - low) * t, r * dz * (0.104 + seam) - 0.005 - 0.012 * t),
                axis=1,
            )
        )
    p = np.vstack((*pts, [0, top, -0.017]))
    faces = grid_faces(len(levels), count)
    last = np.arange(count) + (len(levels) - 1) * count
    faces = np.vstack((faces, np.stack((last, np.roll(last, -1), np.full_like(last, len(p) - 1)), axis=1)))
    rigid(p, faces, 8, INK, np.append(np.repeat([t for _, t in levels], count), 1))

    # Rolled, double-faced brim, a continuous edge and a light underside.
    rows, cols = 6, 31
    v, u = np.mgrid[0 : 1 : complex(rows), -1 : 1 : complex(cols)]
    x = u * (0.069 + 0.024 * v - 0.008 * v**3)
    y = 1.782 - 0.008 * v - 0.006 * v * v - (0.011 + 0.012 * v) * u**2
    z = 0.066 - 0.029 * u * u + v * (0.103 - 0.072 * u**4)
    points = np.stack((x, y, z), axis=-1).reshape(-1, 3)
    top_faces = grid_faces(rows, cols, False, True)
    rim = np.arange(rows * cols).reshape(rows, cols)
    route = np.hstack((rim[0, :-1], rim[:-1, -1], rim[-1, :0:-1], rim[:0:-1, 0]))
    side = np.r_[route, route + len(points)][grid_faces(2, len(route))]
    both = np.vstack((points, points - [0, 0.003, 0]))
    rigid(
        both,
        np.vstack((top_faces, top_faces[:, ::-1] + len(points), side)),
        9,
        INK,
        np.r_[v.ravel(), -v.ravel()],
    )
