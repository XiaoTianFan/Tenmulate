"""Offline mesh tools for the tennis player. Positions are bind-space metres."""

import json
import struct
from dataclasses import dataclass

import numpy as np


class Glb:
    """Read the pinned, non-interleaved glTFs used by the character builder."""

    def __init__(self, path):
        raw = path.read_bytes()
        magic, version, size, n, kind = struct.unpack_from("<5I", raw)
        assert (magic, version, size, kind) == (0x46546C67, 2, len(raw), 0x4E4F534A)
        self.graph = json.loads(raw[20 : 20 + n])
        self.binary = bytearray(raw[28 + n :])
        skin = self.graph["skins"][0]
        self.joints = [self.graph["nodes"][j]["name"] for j in skin["joints"]]
        self.bind = self.read(skin["inverseBindMatrices"]).reshape(-1, 4, 4)
        node = next(n for n in self.graph["nodes"] if n["name"] == "NeutralOpponentBody")
        self.body = self.graph["meshes"][node["mesh"]]

    def read(self, index):
        a = self.graph["accessors"][index]
        view = self.graph["bufferViews"][a["bufferView"]]
        assert "byteStride" not in view and "sparse" not in a
        dtype = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[a["componentType"]]
        dims = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
        values = np.frombuffer(
            self.binary,
            dtype=dtype,
            count=a["count"] * dims,
            offset=view.get("byteOffset", 0) + a.get("byteOffset", 0),
        )
        return values.reshape(-1, dims)

    def skin(self, mesh=None):
        (prim,) = (self.body if mesh is None else self.graph["meshes"][mesh])["primitives"]
        attrs = prim["attributes"]
        faces = self.read(prim["indices"]).astype(int).reshape(-1, 3)
        pts = self.read(attrs["POSITION"]).astype(float)
        weights = np.zeros((len(pts), len(self.joints)))
        np.add.at(
            weights, (np.arange(len(pts))[:, None], self.read(attrs["JOINTS_0"])), self.read(attrs["WEIGHTS_0"])
        )
        # The base has duplicated vertices at UV seams. Merge before subdivision.
        xyz, remap = np.unique(pts, axis=0, return_inverse=True)
        remap = remap.ravel()
        w = np.zeros((len(xyz), weights.shape[1]))
        np.add.at(w, remap, weights)
        return Skin(xyz, w / w.sum(axis=1, keepdims=True), remap[faces])

    def replace(self, arrays):
        """Replace the only skinned primitive while preserving the other buffer views."""
        graph = self.graph
        self.body["name"] = "TennisAthlete"
        (primitive,) = self.body["primitives"]
        attrs = primitive["attributes"]
        graph["materials"][0]["name"] = "TennisKit"
        graph["materials"][0]["doubleSided"] = True
        accessors, views = graph["accessors"], graph["bufferViews"]
        assert list(attrs.values()) == [0, 1, 2, 3, 4] and primitive["indices"] == 5
        attr_types = {"u1": 5121, "u2": 5123, "f4": 5126}
        payloads = {}
        for label, values in arrays.items():
            if label not in attrs and label != "indices":
                attrs[label] = len(accessors)
                accessors.append({"bufferView": len(views)})
                views.append({"buffer": 0, "target": 34962})
            accessor = accessors[primitive["indices"] if label == "indices" else attrs[label]]
            dim = values.shape[1]
            accessor.update(
                componentType=attr_types[values.dtype.str[1:]],
                count=len(values),
                type="SCALAR" if dim == 1 else "VEC" + str(dim),
            )
            if label == "POSITION":
                accessor.update(min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist())
            if label in ("COLOR_0", "WEIGHTS_0"):
                accessor["normalized"] = True
            payloads[accessor["bufferView"]] = values.tobytes()

        data = bytearray()
        for i, view in enumerate(views):
            offset = view.get("byteOffset", 0)
            chunk = payloads.get(i)
            if chunk is None:
                chunk = self.binary[offset : offset + view["byteLength"]]
            view.update(byteLength=len(chunk), byteOffset=len(data))
            data.extend(chunk)
            data.extend(bytes(-len(data) % 4))
        graph["buffers"][0]["byteLength"] = len(data)
        graph["asset"]["generator"] = "Tenmulate athlete fitter"
        desc = json.dumps(graph, separators=(",", ":"), ensure_ascii=False).encode()
        desc += b" " * (-len(desc) % 4)
        header = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(data) + len(desc), len(desc), b"JSON")
        return header + desc + struct.pack("<I4s", len(data), b"BIN\0") + data


def unit(v):
    return v / np.maximum(1e-12, np.linalg.norm(v, axis=1)[:, None])


def normals(points, faces):
    a, b, c = points[faces.T]
    n = np.cross(b - a, c - a)
    # Angle weighting keeps long triangles at a hem from biasing adjacent normals.
    out = np.zeros_like(points)
    for i, u, v in ((0, b - a, c - a), (1, c - b, a - b), (2, a - c, b - c)):
        angle = np.arccos(np.clip((unit(u) * unit(v)).sum(axis=1), -1.0, 1.0))
        np.add.at(out, faces[:, i], unit(n) * angle[:, None])
    return unit(out)


def edges_of(faces):
    return np.sort(faces[:, (0, 1, 1, 2, 2, 0)].reshape(-1, 2), axis=1)


def topology(faces):
    edge, lookup = np.unique(edges_of(faces), axis=0, return_inverse=True)
    return edge, lookup.reshape(-1, 3)


def split_edges(faces, midpoint):
    """Conforming subdivision with zero, one, two or three marked edges."""
    flags = midpoint >= 0
    output = [faces[~flags.any(axis=1)]]
    for i in range(3):
        j, k = (i + 1) % 3, (i + 2) % 3
        single = flags[:, i] & ~flags[:, j] & ~flags[:, k]
        double = flags[:, i] & flags[:, j] & ~flags[:, k]
        a, b, c = faces[single][:, [i, j, k]].T
        p = midpoint[single, i]
        output.extend([np.stack((a, p, c), axis=1), np.stack((p, b, c), axis=1)])
        a, b, c = faces[double][:, [i, j, k]].T
        p, q = midpoint[double][:, [i, j]].T
        output.extend([np.stack((a, p, q), axis=1), np.stack((p, b, q), axis=1), np.stack((a, q, c), axis=1)])
    full = flags.all(axis=1)
    a, b, c = faces[full].T
    x, y, z = midpoint[full].T
    output.extend([np.stack(face, axis=1) for face in ((a, x, z), (b, y, x), (c, z, y), (x, y, z))])
    return np.concatenate(output)


@dataclass
class Skin:
    p: np.ndarray
    w: np.ndarray
    f: np.ndarray

    def part(self, keep):
        f = self.f[keep]
        ids, lookup = np.unique(f, return_inverse=True)
        return Skin(self.p[ids], self.w[ids], lookup.reshape(-1, 3))

    def subdivide(self, select):
        edges, lookup = topology(self.f)
        segment = self.p[edges]
        chosen = select(segment.mean(axis=1), np.linalg.norm(segment[:, 0] - segment[:, 1], axis=1))
        selected = np.full(len(edges), -1)
        selected[chosen] = np.arange(chosen.sum()) + len(self.p)
        faces = split_edges(self.f, selected[lookup])
        opposite = self.f[:, [2, 0, 1]].ravel()
        sides = opposite[np.argsort(lookup.ravel())].reshape(-1, 2)
        ends = edges[chosen]
        src, dst = np.concatenate([edges, edges[:, ::-1]]).T
        degree = np.bincount(src)
        beta = np.where(degree == 3, 3 / 16, 3 / (8 * degree))
        # Smooth the original row even at a transition to a coarser section.
        fraction = np.bincount(src, weights=np.tile(chosen, 2)) / degree
        beta *= np.minimum(1.0, fraction * 2.0)

        def smooth(rows):
            adjacent = np.zeros_like(rows)
            np.add.at(adjacent, src, rows[dst])
            original = rows + beta[:, None] * (adjacent - degree[:, None] * rows)
            middle = 0.375 * rows[ends].sum(axis=1) + 0.125 * rows[sides[chosen]].sum(axis=1)
            return np.concatenate([original, middle])

        return Skin(smooth(self.p), smooth(self.w), faces)

    def cut(self, signed):
        """Cut a garment along a contour, keeping matching positions and weights."""
        edges, lookup = topology(self.f)
        a, b = signed[edges].T
        crossing = (a < 0) != (b < 0)
        fraction = (a[crossing] / (a[crossing] - b[crossing]))[:, None]
        chosen = np.full(len(edges), -1)
        chosen[crossing] = np.arange(len(fraction)) + len(self.p)

        def interpolate(v):
            u, w = v[edges[crossing].T]
            return np.concatenate((v, u + (w - u) * fraction))

        new = Skin(interpolate(self.p), interpolate(self.w), split_edges(self.f, chosen[lookup]))
        signed = np.concatenate([signed, np.zeros(len(fraction))])
        mask = signed[new.f].sum(axis=1) < 0
        return new.part(mask), new.part(~mask)


class Model:
    """One skinned draw. Panel coordinates distinguish cloth and skin at seams."""

    def __init__(self, names):
        self.names = names
        self.parts = []

    def add(self, skin, panel, albedo, coord=0, normal=None):
        p = skin.p
        color = np.broadcast_to(albedo, p.shape)
        uv = np.empty((len(p), 2))
        uv[:, 0] = panel
        uv[:, 1] = coord
        n = normals(p, skin.f) if normal is None else normal
        self.parts.append((p, n, color, uv, skin.w, skin.f))

    def arrays(self, target):
        p, n, rgb, uv, w, faces = zip(*self.parts)
        offset = np.cumsum([0, *map(len, p)])
        assert offset[-1] < 65536
        w = np.concatenate(w)
        assert np.isfinite(w).all() and (w >= 0).all() and w.sum(axis=1).min() > 0.8
        joints = np.argsort(-w, axis=1, kind="stable")[:, :4]
        top = np.take_along_axis(w, joints, axis=1)
        weights = np.rint(top / top.sum(axis=1, keepdims=True) * 65535).astype(int)
        weights[:, 0] += 65535 - weights.sum(axis=1)
        remap = np.array([target.index(n) for n in self.names])
        joint_ids = remap[joints]
        joint_ids[weights == 0] = 0
        xyz = np.concatenate(p)
        assert np.isfinite(xyz).all() and np.allclose(np.linalg.norm(np.concatenate(n), axis=1), 1)
        color = np.clip(np.concatenate(rgb), 0, 1)
        # Verify cut edges after quantization. A seam passing through a vertex
        # can leave a triangle that collapses at runtime precision.
        xyz = xyz.astype("<f4")
        indices = np.concatenate([f + k for k, f in zip(offset, faces)]).astype("<u2")
        a, b, c = xyz[indices.T]
        if np.any(np.linalg.norm(np.cross(b - a, c - a), axis=1) < 1e-12):
            raise ValueError("Collapsed triangle at the garment cut. Check the seam profile.")
        return {
            "POSITION": xyz,
            "NORMAL": np.concatenate(n).astype("<f4"),
            "COLOR_0": np.column_stack((np.rint(color * 255), np.full(len(xyz), 255))).astype("u1"),
            "JOINTS_0": joint_ids.astype("u1"),
            "WEIGHTS_0": weights.astype("<u2"),
            "indices": indices.reshape(-1, 1),
            "TEXCOORD_0": np.concatenate(uv).astype("<f4"),
        }
