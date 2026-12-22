import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OPPONENT_MOTION, isServeMotion, type BallFocus, type MotionLayers, type MotionSample } from '../session/opponentTimeline';
import { clearPassingFeet, stanceSupport, stepSupport, type FootSupport } from './strokeSupport';
import { supportSeconds } from '../session/opponentRecovery';
import { DEFAULT_RALLY_OPPONENT_POSITION } from '../../domain/court';
import {
  OPPONENT_ASSET,
  OPPONENT_SKELETON_ADAPTER,
  inspectOpponentBoneNames,
  type OpponentHand,
} from '../../domain/opponent';
import {
  fitPracticeKit,
  createOpponentOutlineClone,
  createOpponentOutlineMaterial,
  OPPONENT_PRESENTATION,
} from './presentationMaterials';
import { finishRacketMaterials } from './opponentMaterials';
import { servicePlatform, serviceSteps } from './serviceSteps';
import { StrokeBody } from './strokeBody';
import { StrokeReach } from './strokeReach';
import { readyGrip } from './readyGrip';
import { restTracks, strokeTracks } from './strokeTracks';
import { OpponentLegs } from './opponentLegs';
import { FeedArm } from './feedArm';
import { followBall } from './opponentHead';

export type OpponentLoadReport = Readonly<{
  sourceHeightMeters: number;
  displayHeightMeters: number;
  boneCount: number;
  clipNames: readonly string[];
}>;

export class OpponentRigDisposedError extends Error {
  constructor() {
    super('Opponent rig was disposed before loading completed.');
    this.name = 'OpponentRigDisposedError';
  }
}

const collectNames = (root: THREE.Object3D): string[] => {
  const names: string[] = [];
  root.traverse((object) => {
    if (object.name) names.push(object.name);
  });
  return names;
};

const canonicalBoneNames = new Set<string>(Object.values(OPPONENT_SKELETON_ADAPTER));
// The support hand starts on the throat. Cradle the ball on the outside
// until the hands separate, then roll it into the open palm for release.
const cradle = new THREE.Vector3(.036, .07, -.056);
const palmCenter = new THREE.Vector3(.054, .103, .012);

const poseJoints = ['pelvis', 'spine_01', 'spine_03', 'upperarm_l', 'upperarm_r', 'thigh_l', 'calf_l', 'foot_l',
  'thigh_r', 'calf_r', 'foot_r', 'lowerarm_l', 'lowerarm_r', 'hand_r', 'hand_l', 'neck_01', 'Head'] as const;
type PoseJoints = Record<typeof poseJoints[number], THREE.Object3D>;
const location = (bone: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);

// Only the hip and leg chains are read during support fitting. The final
// matrix update publishes the whole skeleton once, after all adjustments.
function updateLegMatrices(joints: PoseJoints) {
  joints.pelvis.updateWorldMatrix(true, false);
  joints.thigh_l.updateMatrixWorld(true);
  joints.thigh_r.updateMatrixWorld(true);
}

export class OpponentRig {
  readonly group = new THREE.Group();
  private readonly neutralMaterial = new THREE.MeshStandardMaterial({
    color: OPPONENT_PRESENTATION.fillColor,
    roughness: 0.84,
    metalness: 0,
  });
  private outlineMaterial: THREE.MeshBasicMaterial | null = null;
  private model: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private clips = new Map<string, THREE.AnimationClip>();
  private racketSockets: Partial<Record<OpponentHand, THREE.Object3D>> = {};
  private activeAction: THREE.AnimationAction | null = null;
  private readonly motionActions = new Map<string, THREE.AnimationAction>();
  private readonly legActions = new Map<string, THREE.AnimationAction>();
  private joints: PoseJoints | null = null;
  private bakedCorrections: { bone: THREE.Object3D; position: THREE.Vector3; quaternion: THREE.Quaternion }[] = [];
  private readonly readyHips = new THREE.Quaternion();
  private readonly authoredHips = new THREE.Quaternion();
  private readonly turnBasis = new THREE.Matrix3();
  private readonly turnAxis = new THREE.Vector3();
  private readonly turnRotation = new THREE.Quaternion();
  private readonly elbowAngles = new THREE.Euler();
  private strokeBody: StrokeBody | null = null;
  private legs: OpponentLegs | null = null;
  private readonly bindRotations = new Map<string, THREE.Quaternion>();
  private readonly stanceSupports = new Map<string, FootSupport>();
  private readonly tossOffsets = new Map<string, THREE.Vector3>();
  private feedArm?: FeedArm;
  private reach: StrokeReach | null = null;
  private disposed = false;

  constructor() {
    this.group.name = 'neutral-opponent-rig';
    this.group.position.set(DEFAULT_RALLY_OPPONENT_POSITION.x, 0, DEFAULT_RALLY_OPPONENT_POSITION.z);
    this.group.rotation.y = Math.PI;
    this.group.visible = false;
  }

  private aimBoneAt(boneName: string, childName: string, direction: THREE.Vector3): void {
    const bone = this.model?.getObjectByName(boneName);
    const child = this.model?.getObjectByName(childName);
    if (!bone || !child || !bone.parent) return;
    this.group.updateMatrixWorld(true);
    const bonePosition = bone.getWorldPosition(new THREE.Vector3());
    const childPosition = child.getWorldPosition(new THREE.Vector3());
    const currentDirection = childPosition.sub(bonePosition).normalize();
    const worldDelta = new THREE.Quaternion().setFromUnitVectors(currentDirection, direction.clone().normalize());
    const worldRotation = bone.getWorldQuaternion(new THREE.Quaternion());
    const desiredWorldRotation = worldDelta.multiply(worldRotation);
    const parentWorldRotation = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.copy(parentWorldRotation.invert().multiply(desiredWorldRotation));
    this.group.updateMatrixWorld(true);
  }

  private applyNeutralReadyStance(): void {
    if (!this.model) return;
    this.group.updateMatrixWorld(true);
    const point = (name: string) => this.model?.getObjectByName(name)?.getWorldPosition(new THREE.Vector3());
    const head = point(OPPONENT_SKELETON_ADAPTER.head);
    const hips = point(OPPONENT_SKELETON_ADAPTER.hips);
    const leftShoulder = point(OPPONENT_SKELETON_ADAPTER.leftUpperArm);
    const rightShoulder = point(OPPONENT_SKELETON_ADAPTER.rightUpperArm);
    if (!head || !hips || !leftShoulder || !rightShoulder) return;

    const up = head.sub(hips).normalize();
    const right = rightShoulder.sub(leftShoulder).normalize();
    const forward = new THREE.Vector3().crossVectors(right, up).normalize();
    const down = up.clone().negate();
    const left = right.clone().negate();
    const combine = (...terms: readonly [THREE.Vector3, number][]) => {
      const result = new THREE.Vector3();
      for (const [axis, weight] of terms) result.addScaledVector(axis, weight);
      return result.normalize();
    };

    this.aimBoneAt('upperarm_l', 'lowerarm_l', combine([left, 0.18], [down, 0.94], [forward, 0.28]));
    this.aimBoneAt('upperarm_r', 'lowerarm_r', combine([right, 0.18], [down, 0.94], [forward, 0.28]));
    this.aimBoneAt('lowerarm_l', 'hand_l', combine([right, 0.32], [down, 0.12], [forward, 0.94]));
    this.aimBoneAt('lowerarm_r', 'hand_r', combine([left, 0.32], [down, 0.12], [forward, 0.94]));
  }

  async load(url = OPPONENT_MOTION.url): Promise<OpponentLoadReport> {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(url);
    if (this.disposed) {
      gltf.scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.SkinnedMesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) material.dispose();
        }
      });
      throw new OpponentRigDisposedError();
    }

    const model = gltf.scene;
    model.traverse(object => {
      if (object instanceof THREE.SkinnedMesh) object.skeleton.bones.forEach((bone,index) => {
        this.bindRotations.set(bone.name,new THREE.Quaternion().setFromRotationMatrix(object.skeleton.boneInverses[index]!.clone().invert()));
      });
    });
    // Strings share a single rigid racket-local frame and material.
    const racket = model.getObjectByName('TennisRacket');
    if (racket && url === OPPONENT_MOTION.url) {
      finishRacketMaterials(racket);
      const strings = racket.children.filter((child): child is THREE.Mesh =>
        child instanceof THREE.Mesh && /^String(Horizontal|Vertical)/.test(child.name));
      if (strings.length > 1 && strings.every(string => string.material === strings[0]!.material)) {
        const parts = strings.map(string => {
          string.updateMatrix();
          return string.geometry.clone().applyMatrix4(string.matrix);
        });
        const merged = mergeGeometries(parts);
        parts.forEach(part => part.dispose());
        if (merged) {
          const bed = new THREE.Mesh(merged, strings[0]!.material);
          bed.name = 'RacketStringBed';
          racket.add(bed);
          for (const string of strings) {
            racket.remove(string);
            string.geometry.dispose();
          }
        }
      }
    }
    model.name = 'neutral-opponent-model';
    const fitted = url === OPPONENT_MOTION.url || url === OPPONENT_ASSET.url;
    model.traverse((object) => {
      if (object.name === 'Eyes' || object.name === 'Eyebrows') object.visible = false;
      if (object instanceof THREE.Mesh || object instanceof THREE.SkinnedMesh) {
        const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
        const articulatedColors = !!object.geometry.getAttribute('color');
        if (object instanceof THREE.SkinnedMesh && !articulatedColors) for (const material of sourceMaterials) {
          if (material !== this.neutralMaterial) material.dispose();
        }
        if (fitted && object instanceof THREE.SkinnedMesh && articulatedColors) {
          fitPracticeKit(object);
        }
        if (object instanceof THREE.SkinnedMesh && !articulatedColors) object.material = this.neutralMaterial;
        object.castShadow = true;
        object.receiveShadow = true;
        object.frustumCulled = false;
      }
    });
    model.updateMatrixWorld(true);
    const body = model.getObjectByName('NeutralOpponentBody') ?? model;
    const sourceBounds = new THREE.Box3().setFromObject(body);
    const sourceHeight = sourceBounds.max.y - sourceBounds.min.y;
    if (!Number.isFinite(sourceHeight) || sourceHeight <= 0.01) {
      throw new Error(`Opponent source height is invalid: ${sourceHeight}`);
    }
    const scale = url === OPPONENT_MOTION.url ? OPPONENT_MOTION.scale : OPPONENT_ASSET.nominalHeightMeters / sourceHeight;
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    const normalizedBounds = new THREE.Box3().setFromObject(body);
    model.position.y = url === OPPONENT_MOTION.url ? OPPONENT_MOTION.floorOffset : -normalizedBounds.min.y;
    model.updateMatrixWorld(true);

    const boneReport = inspectOpponentBoneNames(collectNames(model));
    if (!boneReport.compatible) {
      throw new Error(`Opponent rig is missing bones: ${boneReport.missing.map(({ bone }) => bone).join(', ')}`);
    }

    // The kit shades its silhouette in the body pass, avoiding a second
    // skinned draw. Unclothed legacy carriers retain the inverted hull.
    if (!fitted) {
      this.outlineMaterial = createOpponentOutlineMaterial(scale, gltf.animations.length ? .012 : undefined);
      const outlinedMeshes: THREE.Mesh[] = [];
      model.traverse(object => {
        if (object instanceof THREE.SkinnedMesh && object.visible) outlinedMeshes.push(object);
      });
      for (const mesh of outlinedMeshes) mesh.parent?.add(createOpponentOutlineClone(mesh, this.outlineMaterial));
    }

    this.model = model;
    this.mixer = new THREE.AnimationMixer(model);
    this.racketSockets = {
      left: model.getObjectByName(OPPONENT_SKELETON_ADAPTER.leftHand),
      right: model.getObjectByName(OPPONENT_SKELETON_ADAPTER.rightHand),
    };
    this.group.add(model);
    if (!gltf.animations.length) this.applyNeutralReadyStance();
    model.updateMatrixWorld(true);
    for (const clip of gltf.animations) this.clips.set(clip.name, clip);
    if (url === OPPONENT_MOTION.url) {
      for (const name of Object.keys(OPPONENT_MOTION.clips)) {
        if (!this.clips.has(name)) throw new Error(`Motion library is missing ${name}.`);
      }
      if (!model.getObjectByName('RacketContact')) throw new Error('Motion library is missing the racket contact anchor.');
      const rest = restTracks(model, gltf.animations);
      for (const clip of gltf.animations) {
        // Disjoint masks share a single absolute clock. Hip rotation
        // drives the unit turn, while hip translation follows the footwork.
        // One compiled action per mask keeps sampling independent of frame history.
        const torso: THREE.KeyframeTrack[] = [], legs: THREE.KeyframeTrack[] = [];
        const tracks = strokeTracks(clip, model, rest);
        readyGrip(model, clip, tracks);
        for (const track of tracks) {
          const lower = /^(thigh_|calf_|foot_|ball_|pelvis\.position|root\.)/.test(track.name);
          (lower ? legs : torso).push(track);
        }
        const bind = (tracks: THREE.KeyframeTrack[]) => {
          const action = this.mixer!.clipAction(new THREE.AnimationClip(clip.name, clip.duration, tracks)).play();
          action.paused = true;
          action.enabled = false;
          return action;
        };
        this.motionActions.set(clip.name, bind(torso));
        this.legActions.set(clip.name, bind(legs));
      }
      this.strokeBody = new StrokeBody(model);
      this.reach = new StrokeReach(model);
      this.legs = new OpponentLegs(model, this.bindRotations);
      this.cacheStanceSupports();
      this.joints = Object.fromEntries(poseJoints.map(name => [name, model.getObjectByName(name)!])) as PoseJoints;
      this.feedArm = new FeedArm(this.joints.upperarm_l, this.joints.lowerarm_l, this.joints.hand_l);
      this.bakedCorrections = Object.values(this.joints).map(bone =>
        ({ bone, position: bone.position.clone(), quaternion: bone.quaternion.clone() }));
    }
    this.group.visible = true;

    const displayBounds = new THREE.Box3().setFromObject(model);
    return {
      sourceHeightMeters: sourceHeight,
      displayHeightMeters: displayBounds.max.y - displayBounds.min.y,
      boneCount: collectNames(model).filter((name) => canonicalBoneNames.has(name)).length,
      clipNames: [...this.clips.keys()],
    };
  }

  private cacheStanceSupports(): void {
    if (!this.model || !this.mixer) return;
    // Sample the delivered contact poses once. This keeps support anchors tied
    // to the actual animation asset, including its scale and floor offset.
    const transforms: { object: THREE.Object3D; position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }[] = [];
    this.model.traverse(object => transforms.push({ object, position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone() }));
    for (const [name, action] of this.motionActions) {
      const metadata = OPPONENT_MOTION.clips[name as keyof typeof OPPONENT_MOTION.clips];
      if (!metadata || (name !== 'ready' && !('contact' in metadata))) continue;
      const legs = this.legActions.get(name)!;
      legs.enabled = action.enabled = true;
      legs.weight = action.weight = 1;
      const capture = (key: string, time: number, grounded = false) => {
        legs.time = action.time = time;
        this.mixer!.update(0); this.group.updateMatrixWorld(true);
        const foot = (side: 'l' | 'r') => this.model!.getObjectByName(`foot_${side}`)!;
        const point = (side: 'l' | 'r') => this.group.worldToLocal(foot(side).getWorldPosition(new THREE.Vector3()));
        const rotation = (side: 'l' | 'r') => {
          const q = new THREE.Quaternion();
          new THREE.Matrix4().copy(this.model!.matrixWorld).invert().multiply(foot(side).matrixWorld)
            .decompose(new THREE.Vector3(), q, new THREE.Vector3());
          return q;
        };
        const left = point('l'), right = point('r');
        if (grounded) {
          // A small heel lift held for the whole stroke leaves the shoe
          // hovering. Project the stance onto the soles while preserving
          // its centre, foot line and calibrated hip-to-hip support span.
          const width = left.distanceTo(right);
          const floor = .087 * OPPONENT_MOTION.scale + OPPONENT_MOTION.floorOffset + .0015;
          left.y = Math.min(left.y, floor);
          right.y = Math.min(right.y, floor);
          const spread = Math.sqrt(width * width - (left.y - right.y) ** 2);
          const axis = right.clone().sub(left).setY(0);
          const extra = (spread - axis.length()) * .5;
          axis.normalize();
          left.addScaledVector(axis, -extra);
          right.addScaledVector(axis, extra);
        }
        this.stanceSupports.set(key, { feet: { left, right }, rotations: { left: rotation('l'), right: rotation('r') } });
      };
      if (name === 'ready') {
        capture(name, 0);
        this.readyHips.copy(this.model.getObjectByName('pelvis')!.quaternion);
      } else if ('contact' in metadata) {
        if (name === 'backhand-overhead') {
          capture('entry-' + name, metadata.contact);
          this.stanceSupports.set('release-' + name, this.stanceSupports.get('entry-' + name)!);
        } else if (isServeMotion(name)) {
          capture('flight-' + name, metadata.contact);
          if ('tossRelease' in metadata) {
            legs.time = action.time = metadata.tossRelease;
            this.mixer.update(0);
            const hand = this.racketSockets.left!;
            const center = this.group.worldToLocal(hand.localToWorld(palmCenter.clone()));
            const wrist = this.group.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
            this.tossOffsets.set(name, center.sub(wrist));
          }
          capture('release-' + name, metadata.contact + supportSeconds(name));
        } else {
          capture(name, metadata.contact, true);
          this.reach?.capture(name, this.group, this.model.getObjectByName('TennisRacket')!);
        }
      }
      legs.enabled = action.enabled = false; legs.weight = action.weight = 0;
    }
    const ready = this.stanceSupports.get('ready');
    if (ready) this.stanceSupports.set('entry-serve', servicePlatform(ready));
    this.mixer.stopAllAction();
    for (const { object, position, quaternion, scale } of transforms) {
      object.position.copy(position); object.quaternion.copy(quaternion); object.scale.copy(scale);
    }
    for (const action of [...this.motionActions.values(), ...this.legActions.values()]) { action.play(); action.paused = true; action.enabled = false; action.weight = 0; }
    this.group.updateMatrixWorld(true);
  }

  async loadAnimationBundle(url: string): Promise<readonly string[]> {
    if (!this.model) throw new Error('Load the opponent mesh before loading an animation bundle.');
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(url);
    for (const clip of gltf.animations) this.clips.set(clip.name, clip);
    gltf.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.SkinnedMesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      }
    });
    return gltf.animations.map((clip) => clip.name);
  }

  playClip(name: string, fadeSeconds = 0.16): boolean {
    if (!this.mixer) return false;
    const clip = this.clips.get(name);
    if (!clip) return false;
    const next = this.mixer.clipAction(clip);
    next.reset().setLoop(THREE.LoopOnce, 1).play();
    next.clampWhenFinished = true;
    if (this.activeAction && this.activeAction !== next) this.activeAction.crossFadeTo(next, fadeSeconds, false);
    this.activeAction = next;
    return true;
  }

  getRacketSocket(hand: OpponentHand): THREE.Object3D | null {
    return this.racketSockets[hand] ?? null;
  }

  attachRacket(racket: THREE.Object3D, hand: OpponentHand): boolean {
    const socket = this.getRacketSocket(hand);
    if (!socket) return false;
    socket.add(racket);
    return true;
  }

  update(deltaSeconds: number): void {
    this.mixer?.update(deltaSeconds);
  }

  private applyLayers(actions: Map<string, THREE.AnimationAction>, layers: MotionLayers) {
    for (const action of actions.values()) { action.enabled = false; action.weight = 0; }
    for (const layer of layers) {
      const action = actions.get(layer.clip);
      if (!action || layer.weight <= 0) continue;
      action.enabled = true; action.paused = true; action.weight = layer.weight; action.time = layer.time;
    }
  }

  /** Transform a court-space rotation axis through the actual parent
   * basis. getWorldQuaternion drops reflections and can tip a left-handed
   * player's torso away from a diagonal push. The model is uniformly
   * scaled, with the reflection on the group's X axis only. */
  private turnInCourt(bone: THREE.Object3D, x: number, y: number, z: number, angle: number) {
    const parent = bone.parent!;
    parent.updateWorldMatrix(true, false);
    this.turnBasis.setFromMatrix4(parent.matrixWorld).transpose();
    this.turnAxis.set(x, y, z).applyMatrix3(this.turnBasis).normalize();
    bone.quaternion.premultiply(this.turnRotation.setFromAxisAngle(this.turnAxis, angle * this.group.scale.x));
  }

  private readonly replayFit = new WeakMap<MotionSample, {
    pivot: 'spine_03' | 'upperarm_r'; axis: THREE.Vector3; angle: number; offset: THREE.Vector3;
  } | null>();

  /** Reviewed high contacts have a fixed time and position. Measure once in
   * the actual planted pose. Turn the hitting shoulder, or the shared upper
   * trunk for a paired backhand, so both wrists and the grip stay rigid.
   * Set up marginally closer to the ball as the raised arc shortens. */
  private fitImpact(anchor: MotionSample) {
    const event = anchor.event;
    if (!this.joints || !event) return null;
    this.sampleMotion(anchor);
    const contact = this.getContactPosition();
    if (!contact) return null;
    const target = new THREE.Vector3().copy(event.source);
    if (contact.distanceTo(target) < .001) return null;
    const paired = event.clip === 'backhand';
    const pivot = paired ? 'spine_03' as const : 'upperarm_r' as const;
    const shoulder = location(this.joints[pivot]);
    const arm = contact.sub(shoulder);
    const axis = new THREE.Vector3(-arm.z, 0, arm.x);
    const radius = arm.length();
    if (radius < .25 || axis.lengthSq() < .01) return null;
    const limit = paired ? .71 : 1.24;
    const angle = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp((target.y - shoulder.y) / radius, -1, 1))
      - Math.atan2(arm.y, axis.length()), -limit, limit);
    axis.normalize();
    const offset = target.sub(shoulder).sub(arm.applyAxisAngle(axis, angle));
    offset.y = 0;
    offset.clampLength(0, .32);
    return { pivot, axis, angle, offset };
  }

  sampleReplayMotion(pose: MotionSample, anchor: MotionSample | undefined, seconds: number, focus?: BallFocus) {
    if (anchor && this.joints && !this.replayFit.has(anchor)) this.replayFit.set(anchor, this.fitImpact(anchor));
    this.sampleMotion(pose, focus);
    const fit = anchor && this.replayFit.get(anchor);
    if (!fit || !this.joints || !anchor.event) return;
    const time = seconds - anchor.event.contactTime;
    const lead = Math.min(.38, anchor.event.contactTime - anchor.event.start);
    const finish = Math.min(.38, anchor.event.end - anchor.event.contactTime);
    const weight = 1 - THREE.MathUtils.smoothstep(Math.abs(time), .001, Math.max(.01, time < 0 ? lead : finish));
    if (!weight) return;
    this.turnInCourt(this.joints[fit.pivot], fit.axis.x, 0, fit.axis.z, fit.angle * weight);
    this.group.position.addScaledVector(fit.offset, weight);
    this.group.updateMatrixWorld(true);
  }

  /** Sample the same absolute time as ball physics, including backwards seeks. */
  sampleMotion(sample: MotionSample, focus?: BallFocus): void {
    const joints = this.joints;
    if (!this.model || !this.mixer || !joints) return;
    // PropertyMixer skips unchanged values. Undo procedural corrections before
    // sampling, otherwise a paused frame would accumulate pelvis/leg changes.
    for (const { bone, position, quaternion } of this.bakedCorrections) {
      bone.position.copy(position); bone.quaternion.copy(quaternion);
    }
    this.group.position.set(sample.root.x, 0, sample.root.z);
    this.group.rotation.y = sample.yaw;
    this.group.scale.x = sample.hand === 'left' ? -1 : 1;
    this.applyLayers(this.motionActions, sample.layers);
    this.applyLayers(this.legActions, sample.legLayers ?? sample.layers);
    this.mixer.update(0);
    for (const { bone, position, quaternion } of this.bakedCorrections) {
      position.copy(bone.position); quaternion.copy(bone.quaternion);
    }
    const overlay = sample.upperBody;
    if (overlay && overlay.support < 1) {
      // Keep part of the hip turn while the feet are still adjusting. Transfer
      // the difference to the spine to keep the shoulders and racket coiled.
      const hips = joints.pelvis;
      const spine = joints.spine_01;
      const authored = this.authoredHips.copy(hips.quaternion);
      hips.quaternion.slerp(this.readyHips, .32 * overlay.weight * (1 - overlay.support));
      spine.quaternion.premultiply(this.turnRotation.copy(hips.quaternion).invert().multiply(authored));
    }
    // A quaternion blend can introduce a third elbow axis even between
    // adjacent keys of a single action. Project all poses onto the same
    // flexion and forearm roll coordinates, including the approach seam.
    for (const elbow of [joints.lowerarm_l, joints.lowerarm_r]) {
      const angles = this.elbowAngles.setFromQuaternion(elbow.quaternion, 'XYZ');
      angles.x = THREE.MathUtils.clamp(angles.x, 0, THREE.MathUtils.degToRad(150));
      angles.y = THREE.MathUtils.clamp(angles.y, -THREE.MathUtils.degToRad(88), THREE.MathUtils.degToRad(88));
      angles.z = 0;
      elbow.quaternion.setFromEuler(angles);
    }
    const transfer = this.strokeBody?.apply(sample);
    const fixed = sample.steps;
    const shoes = fixed ? {
      left: stepSupport(this.stanceSupports, sample, 'left'),
      right: stepSupport(this.stanceSupports, sample, 'right'),
    } : undefined;
    this.strokeBody?.steer(sample, this.readyHips, shoes);
    if (sample.lookYaw) {
      // Split the counter-turn over the neck and head, respecting the mirrored rig.
      this.turnInCourt(joints.neck_01, 0, 1, 0, .4 * sample.lookYaw);
      this.turnInCourt(joints.Head, 0, 1, 0, .6 * sample.lookYaw);
    }
    updateLegMatrices(joints);
    const left = location(joints.foot_l);
    const right = location(joints.foot_r);
    const stanceWeight = THREE.MathUtils.clamp(sample.stance?.weight ?? 0, 0, 1);
    // As the weight transfers to the front foot keep a few degrees
    // of flex in the driving leg. This is zero on the strike itself.
    const layer = sample.layers[sample.layers.length - 1];
    const finish = sample.event ?? overlay?.event;
    const extension = finish?.stance && layer?.clip === finish.clip
      ? .012 * layer.weight * THREE.MathUtils.smoothstep(layer.time - OPPONENT_MOTION.clips[finish.clip].contact, 0, .112)
      : 0;
    const stance = !fixed && stanceSupport(this.stanceSupports, sample, this.group, stanceWeight);
    const stroke = sample.event?.clip ?? overlay?.clip ?? '';
    const reach = this.reach?.apply(sample);
    let verticalCorrection = sample.verticalCorrection + (transfer?.y ?? 0);
    const shift = reach || (transfer && (transfer.x || transfer.z))
      ? new THREE.Vector3((transfer?.x ?? 0) + (reach?.x ?? 0), 0, (transfer?.z ?? 0) + (reach?.z ?? 0))
        .multiply(this.group.scale).applyQuaternion(this.group.quaternion) : undefined;
    if (!fixed && (stance || verticalCorrection > 0 || shift) && !isServeMotion(stroke)) {
      // Bound the weight transfer by the actual placements. The near foot
      // can be in flight while the far foot is already bearing weight.
      for (const [side, foot] of [['l', left], ['r', right]] as const) {
        const hip = location(joints[`thigh_${side}`]);
        const knee = location(joints[`calf_${side}`]);
        const reach = hip.distanceTo(knee) + knee.distanceTo(foot) - .002 - extension;
        const target = stance ? stance[side === 'l' ? 'left' : 'right'].point : foot;
        if (shift) hip.add(shift);
        const horizontal = Math.hypot(hip.x - target.x, hip.z - target.z);
        const supportedLift = target.y + Math.sqrt(Math.max(0, reach * reach - horizontal * horizontal)) - hip.y;
        verticalCorrection = Math.min(verticalCorrection, shift || stance ? supportedLift : Math.max(0, supportedLift));
      }
    }
    if (shift || Math.abs(verticalCorrection) > 1e-7) {
      const pelvis = joints.pelvis;
      const world = location(pelvis);
      if (shift) world.add(shift);
      world.y += verticalCorrection;
      pelvis.position.copy(pelvis.parent!.worldToLocal(world));
      updateLegMatrices(joints);
      // Blend ground support using lift above this character's planted ankle.
      // A binary world-height threshold caused a visible landing pop when a
      // taller player's contact correction crossed it on consecutive frames.
      const plantedAnkleHeight = .087 * OPPONENT_MOTION.scale + OPPONENT_MOTION.floorOffset;
      const lift = Math.min(left.y, right.y) - plantedAnkleHeight;
      const airborneWeight = isServeMotion(stroke)
        ? THREE.MathUtils.smoothstep(lift, .01, .08) : 0;
      const footShift = Math.max(-Math.max(0, lift), verticalCorrection * airborneWeight);
      if (!stance && !fixed && (Math.abs(footShift - verticalCorrection) > 1e-7 || shift)) {
        // Preserve the service stance and airborne recovery knee's authored
        // bend plane when correcting contact height over the planted foot.
        const preserveBend = isServeMotion(stroke);
        left.y += footShift;
        right.y += footShift;
        this.legs!.plant({ point: left }, { point: right }, preserveBend);
      }
    }
    // Live steps own their support until the foot lifts, including during
    // the turn. Airborne serves and smashes retain the authored landing.
    const travelFootWeight = fixed ? 1 : (sample.footTargetWeight ?? 1) * (1 - stanceWeight);
    if (stance) {
      // A stationary feed turns the hips before the second shoe leaves
      // the court. Engage the toe guide early enough that the knee stays
      // with the support leg. At either rest pose the clip has full control.
      const kneeWeight = sample.stance ? 1 - (1 - stanceWeight) ** 5 : stanceWeight;
      this.legs!.plant(stance.left, stance.right, true, kneeWeight);
    } else if ((fixed || sample.footTargets) && travelFootWeight > 1e-7) {
      const support = (side: OpponentHand, ankle: THREE.Vector3) => ({
        point: ankle.lerp(new THREE.Vector3().copy(sample.footTargets![side]), travelFootWeight),
        rotation: undefined, yaw: sample.yaw, softness: 0,
      });
      const targets = shoes ?? { left: support('left', left), right: support('right', right) };
      const leftHip = location(joints.thigh_l), rightHip = location(joints.thigh_r);
      if (fixed) clearPassingFeet(fixed, targets.left, targets.right, leftHip, rightHip, sample.movement?.pattern);
      // Lower the hips just enough that both authored stride anchors are reachable.
      // This avoids stretching the legs or allowing a planted ankle to slide.
      const compression = sample.steps?.compression ?? 0;
      let hipDrop = compression;
      // Follow the midpoint of the feet by at most 3.6 cm as the lead
      // leg opens. Fade off this correction before either stroke anchor.
      const spread = fixed?.spread ?? 0;
      const dx = (targets.left.point.x + targets.right.point.x - leftHip.x - rightHip.x) * .5;
      const dz = (targets.left.point.z + targets.right.point.z - leftHip.z - rightHip.z) * .5;
      const balance = spread && .14 * spread / Math.sqrt(1 + (dx * dx + dz * dz) / .26 ** 2);
      leftHip.x += dx * balance; rightHip.x += dx * balance;
      leftHip.z += dz * balance; rightHip.z += dz * balance;
      // Match the stroke's 2 mm extension reserve at the handoff. A
      // sudden 4 mm of extra flex can move a nearly straight knee 2 cm.
      const passing = fixed ? THREE.MathUtils.smoothstep(Math.max(fixed.left.lift, fixed.right.lift), .19, .72) : 0;
      const reserve = .006 - .004 * stanceWeight + extension + .48 * Math.max(0, compression) + .012 * spread
        + .013 * passing;
      const band = .08 * spread;
      for (const [side, target] of [['l', targets.left.point], ['r', targets.right.point]] as const) {
        const hip = side === 'l' ? leftHip : rightHip;
        const knee = location(joints[`calf_${side}`]);
        const ankle = location(joints[`foot_${side}`]);
        const reach = hip.distanceTo(knee) + knee.distanceTo(ankle) - reserve
          + .44 * targets[side === 'l' ? 'left' : 'right'].softness;
        const horizontal = Math.hypot(hip.x - target.x, hip.z - target.z);
        const needed = hip.y - target.y - Math.sqrt(Math.max(.01, reach * reach - horizontal * horizontal));
        // Spring into the reach limit across a few centimetres. A sharp
        // switch between supporting legs can otherwise snap a nearly
        // straight knee during the exchange of weight.
        const transition = band - Math.abs(hipDrop - needed);
        hipDrop = Math.max(hipDrop, needed) + (transition > 0 ? transition * transition / (4 * band) : 0);
      }
      if (Math.abs(hipDrop) > 1e-7 || balance) {
        const pelvis = joints.pelvis, world = location(pelvis);
        world.x += dx * balance; world.y -= hipDrop; world.z += dz * balance;
        pelvis.position.copy(pelvis.parent!.worldToLocal(world));
        updateLegMatrices(joints);
      }
      const authored = overlay && !this.stanceSupports.has(stroke);
      const ready = sample.layers.find(l => l.clip === 'ready' || l.clip === 'split-step')?.weight ?? 0;
      const stride = fixed ? THREE.MathUtils.smoothstep(Math.max(fixed.left.lift, fixed.right.lift), 0, .35) : 0;
      // A quiet pivot can finish the upper-body blend while the rear
      // shoe is still turning. Keep tracking its toe until it lands.
      const kneeWeight = fixed ? Math.max(1 - ready ** 3, fixed.open ?? 0, .65 * stride)
        * (authored ? 1 - overlay.support : 1) : 0;
      const useAuthoredBend = travelFootWeight < 1 || !!authored || (!!fixed && ready > 0);
      this.legs!.plant(targets.left, targets.right, useAuthoredBend, kneeWeight, stride);
    }
    if (sample.travelLean && sample.movement) {
      // Lean in the court direction after the reach has tilted the
      // local axes. This leaves both plants and the grip intact.
      const heading = sample.movement.heading;
      this.turnInCourt(joints.spine_01, Math.cos(heading), 0, -Math.sin(heading), sample.travelLean);
    }
    const service = serviceSteps(sample, this.stanceSupports, joints, this.model, this.group);
    if (service) this.legs!.plant(service.left, service.right, true, service.kneeGuide);
    if (sample.feedTime !== undefined) this.feedArm?.apply(this.group, sample);
    if (focus && focus.weight > 0) {
      joints.neck_01.updateWorldMatrix(true, false);
      followBall(joints.Head, this.bindRotations.get('Head')!, focus, isServeMotion(stroke) || stroke === 'backhand-overhead');
    }
    this.group.updateMatrixWorld(true);
  }

  getContactPosition(): THREE.Vector3 | null {
    return this.model?.getObjectByName('RacketContact')?.getWorldPosition(new THREE.Vector3()) ?? null;
  }

  /** Draw one ball from the setup to the strike. The timeline is anchored
   * at the tossing wrist. Launch the visible sphere from the palm instead,
   * solving for the same endpoint and acceleration on the same clock. */
  serviceBall(sample: MotionSample) {
    const event = sample.event;
    const hand = this.racketSockets.left;
    if (sample.feedBall) return sample.feedBall;
    if (sample.carryBall && hand) return hand.localToWorld(cradle.clone());
    if (sample.feedTime !== undefined && sample.feedTime < 0 && this.feedArm) {
      return this.feedArm.heldBall(sample, cradle);
    }
    if (!event?.tossEnabled || !hand) return sample.toss;
    const meta = OPPONENT_MOTION.clips[event.clip];
    if (!('tossRelease' in meta)) return null;
    const local = sample.layers[0].time;
    if (local < meta.tossRelease) {
      const roll = THREE.MathUtils.smoothstep(local / meta.tossRelease, .26, .46);
      const center = cradle.clone().lerp(palmCenter, roll);
      center.x += .012 * Math.sin(roll * Math.PI);
      return hand.localToWorld(center);
    }
    const offset = this.tossOffsets.get(event.clip);
    if (!sample.toss || !offset) return sample.toss;
    const remaining = (meta.contact - local) / (meta.contact - meta.tossRelease);
    return offset.clone().multiply(this.group.scale).applyQuaternion(this.group.quaternion)
      .multiplyScalar(remaining).add(sample.toss);
  }

  dispose(): void {
    this.disposed = true;
    this.mixer?.stopAllAction();
    this.group.removeFromParent();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.model?.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
      }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    this.neutralMaterial.dispose();
    this.outlineMaterial?.dispose();
    this.outlineMaterial = null;
    this.model = null;
    this.mixer = null;
    this.activeAction = null;
    this.clips.clear();
    this.motionActions.clear();
    this.legActions.clear();
    this.joints = null;
    this.bakedCorrections = [];
    this.strokeBody = null;
    this.legs = null;
    this.racketSockets = {};
    this.tossOffsets.clear();
    this.bindRotations.clear();
    this.stanceSupports.clear();
    this.reach = null;
    this.feedArm = undefined;
  }
}
