"""Fit the CC0 tennis player offline. Run with Python, NumPy and npm ci installed."""

import argparse
import json
import subprocess
from hashlib import sha256
from pathlib import Path

import numpy as np
from athlete_mesh import Glb, Model, unit
from tennis_athlete import cap, eyes, skinned_body, trainers

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "public/assets/opponents"
CONTENT = ROOT / "src/content"
SOURCE = "quaternius-neutral-male.glb"
RIG = "quaternius-mannequin.glb"
CLIPS = "tennis-local-v1.64f3bc37161d.glb"
HASHES = {
    SOURCE: "7cea6c92d2f78b07096948f0270bb4db7340505d27da6ffa52e292da858b33c4",
    RIG: "2bb334ab39970c8b1eae2a3cfb793513c3cf07b7b61bc0c88fff1b736cd0d850",
    CLIPS: "64f3bc37161dfc2fcf536e80a6e39465792bdc6a822dd26493d04d2ab2bd3eaf",
}

# Fitted to the octagonal handle in its local frame. First knuckle rotation vector,
# then flexion of the two distal joints, all in degrees. No wrist or socket edits.
CURL = {
    "index": (-63.7, -10.6, 31.2, -2.3, -5.2),
    "middle": (-37.1, 4.9, 18.4, 5.2, 3.0),
    "ring": (-14.7, 12.9, 5.7, -1.8, 1.6),
    "pinky": (-4.5, 14.8, 0.4, -12.3, 1.8),
    "thumb": (-1.4, 2.6, 3.9, -32.0, -20.2),
}


def fit_grip(motion):
    """Follow the authored guide-hand release. Leave open fingers and key times alone."""

    def channels(clip):
        for ch in clip["channels"]:
            target = ch["target"]
            name = motion.graph["nodes"][target["node"]]["name"]
            if target["path"] == "rotation" and name.split("_")[0] in CURL and "leaf" not in name:
                yield name, clip["samplers"][ch["sampler"]]["output"]

    clips = motion.graph["animations"]
    ready = next(c for c in clips if c["name"] == "ready")
    closed = unit(motion.read(dict(channels(ready))["index_01_l"])[:1].astype(float))[0]
    seen = set()
    for clip in clips:
        tracks = dict(channels(clip))
        index = unit(motion.read(tracks["index_01_l"]).astype(float))
        angle = 2 * np.arccos(np.clip(abs(index @ closed), 0, 1))
        # The guide index opens by .746 radians on release in the pinned library.
        curl = np.clip(1.0 - angle / 0.746, 0, 1)
        for name, accessor in tracks.items():
            if accessor in seen:
                continue
            seen.add(accessor)
            q = motion.read(accessor)
            digit, number, side = name.split("_")
            turns = CURL[digit]
            v = np.radians(turns[:3] if number == "01" else [turns[int(number) + 1], 0.0, 0.0])
            if side == "l":
                assert len(q) == len(curl)
                v *= [1, -1, -1]
            length = np.linalg.norm(v)
            half = 0.5 * length * (curl if side == "l" else np.ones(len(q)))
            # Post-multiply in the local joint frame, preserving quaternion signs.
            axis = np.sin(half[:, None]) * v / length
            c = np.cos(half[:, None])
            xyz, w = q[:, :3], q[:, 3:]
            result = np.column_stack(
                (xyz * c + w * axis + np.cross(xyz, axis), w * c - (xyz * axis).sum(axis=1)[:, None])
            )
            q[:] = unit(result)


def order_for_gpu(arrays):
    """Group triangles for the vertex cache and reorder every matching stream."""
    encoder = """
        import { MeshoptEncoder } from 'meshoptimizer'
        import { readFileSync } from 'node:fs'
        await MeshoptEncoder.ready
        const indices = new Uint32Array(new Uint8Array(readFileSync(0)).buffer)
        const [remap] = MeshoptEncoder.reorderMesh(indices, true, false)
        process.stdout.write(Buffer.concat([Buffer.from(indices.buffer), Buffer.from(remap.buffer)]))
    """
    indices = arrays["indices"]
    result = subprocess.run(
        ["node", "--input-type=module", "-e", encoder],
        cwd=ROOT,
        check=True,
        input=indices.astype("<u4").tobytes(),
        stdout=subprocess.PIPE,
    )
    values = np.frombuffer(result.stdout, "<u4")
    remap = values[len(indices) :]
    assert np.array_equal(np.sort(remap), np.arange(len(arrays["POSITION"])))
    for key, data in arrays.items():
        if key == "indices":
            data[:, 0] = values[: len(indices)]
        else:
            data[remap] = data.copy()


def build():
    for name, digest in HASHES.items():
        if sha256((ASSETS / name).read_bytes()).hexdigest() != digest:
            raise ValueError("Unexpected input " + name)
    source, rig, motion = [Glb(ASSETS / name) for name in (SOURCE, RIG, CLIPS)]
    assert rig.joints == motion.joints
    for carrier in (motion, rig):
        order = [source.joints.index(n) for n in carrier.joints]
        assert np.allclose(carrier.bind, source.bind[order], atol=3e-6)
    model = Model(source.joints)
    skinned_body(model, source.skin())
    eyes(model, source)
    cap(model, float(motion.read(0)[:, 1].max()))
    trainers(model, motion)
    arrays = model.arrays(motion.joints)
    order_for_gpu(arrays)
    fit_grip(motion)
    body = rig.replace(arrays)
    bundle = motion.replace(arrays)
    return arrays, body, bundle


def encoded(record):
    return (json.dumps(record, indent=2, ensure_ascii=False) + "\n").encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--install", action="store_true", help="Install delivery files and update the active manifests"
    )
    args = parser.parse_args()
    arrays, body, bundle = build()
    asset_id = "tennis-athlete-v1"
    filename = asset_id + ".glb"
    model = {
        "id": asset_id,
        "url": "/assets/opponents/" + filename,
        "nominalHeightMeters": 1.88,
        "license": "CC0-1.0",
        "sourceUrl": "https://quaternius.com/packs/universalbasecharacters.html",
        "sha256": sha256(body).hexdigest(),
    }
    provenance = {
        **model,
        "bytes": len(body),
        "vertices": len(arrays["POSITION"]),
        "triangles": len(arrays["indices"]) // 3,
        "skinJoints": 65,
        "maximumSkinInfluences": 4,
        "inputs": {"geometry": SOURCE, "skeleton": RIG, "animation": CLIPS},
        "inputSha256": HASHES,
        "notices": ["LICENSE.quaternius-neutral-male.txt", "LICENSE.quaternius-mannequin.txt"],
        "builder": "scripts/characters/build_athlete.py",
        "geometry": "Refitted Quaternius body, neutral face, shaped clothing, cap and shoes. One skinned primitive with panel and seam coordinates.",
        "motion": "Fitted finger curl on the existing key times. Body, racket and contact tracks retained.",
    }
    digest = sha256(bundle).hexdigest()
    delivery = "tennis-local-v1." + digest[:12] + ".glb"
    active = CONTENT / "opponent-motion.json"
    manifest = ASSETS / "tennis-local-v1.manifest.json"
    metadata = json.loads(active.read_bytes())
    record = json.loads(manifest.read_bytes())
    if metadata["sha256"] not in (HASHES[CLIPS], digest) and record.get("motionSourceSha256") != HASHES[CLIPS]:
        raise ValueError("The motion library has changed. Review the new clips before fitting.")
    metadata.update(url="/assets/opponents/" + delivery, sha256=digest, bytes=len(bundle))
    record.update(
        carrierSha256=model["sha256"],
        assetSha256=digest,
        bytes=len(bundle),
        carrierLicense="CC0. See tennis-athlete-v1.manifest.json and both Quaternius notices.",
        motionSourceSha256=HASHES[CLIPS],
    )
    outputs = {
        ASSETS / filename: body,
        ASSETS / delivery: bundle,
        ASSETS / (asset_id + ".manifest.json"): encoded(provenance),
        CONTENT / "opponent-asset.json": encoded(model),
        active: encoded(metadata),
        manifest: encoded(record),
    }
    for path, data in outputs.items():
        if args.install:
            path.write_bytes(data)
        elif not path.exists() or path.read_bytes() != data:
            raise ValueError("Build differs from " + path.name)
    print(delivery, len(bundle), "bytes,", provenance["triangles"], "triangles")


if __name__ == "__main__":
    main()
