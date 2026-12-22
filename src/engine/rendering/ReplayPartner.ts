import type { DirectionalLight, Object3D, Scene } from 'three';
import { receivingFocus } from '../session/opponentTimeline';
import type { ReplayFrame } from '../../match-replay/timeline';
import { ContactShadows } from './contactShadows';
import { replayGrip } from './replayGrip';
import { OpponentRig } from './OpponentRig';

/** In the orbit view both players are visible. Each performs the same
 * authored strokes in far-court coordinates, with an independent mixer. */
export class ReplayPartner {
  private readonly rig = new OpponentRig();
  private readonly shadows = new ContactShadows();
  private disposed = false;
  private racket?: Object3D;
  private held?: Object3D;
  private grip?: ReturnType<typeof replayGrip>;
  state: 'loading' | 'ready' | 'error' = 'loading';

  constructor(scene: Scene, onLoad: () => void) {
    this.rig.group.name = 'Near replay player';
    this.hide();
    scene.add(this.rig.group, this.shadows.mesh);
    void this.rig.load().then(() => {
      if (this.disposed) return;
      const racket = this.rig.group.getObjectByName('TennisRacket');
      if (!racket) { this.state = 'error'; onLoad(); return; }
      // This rigid copy shares the finished frame, strings and materials.
      // Its world transform comes from the live grip, even for a lefty.
      this.racket = racket;
      this.held = racket.clone();
      this.held.name = 'First-person racket';
      this.held.matrixAutoUpdate = false;
      this.held.traverse(o => { o.castShadow = false; });
      scene.add(this.held);
      this.grip = replayGrip(this.rig.group);
      if (this.grip) scene.add(this.grip.mesh);
      this.hide();
      this.shadows.bind(this.rig.group);
      this.rig.group.traverse(o => { o.castShadow = false; });
      this.state = 'ready';
      onLoad();
    }, () => {
      if (this.disposed) return;
      this.state = 'error';
      onLoad();
    });
  }

  light(sun: DirectionalLight, scale: number) {
    this.shadows.setLighting(sun, scale);
  }

  draw(frame: ReplayFrame) {
    const sample = frame.nearMotion ?? frame.viewerSwing?.sample;
    if (this.state !== 'ready' || !sample) { this.hide(); return; }
    const group = this.rig.group;
    group.visible = true;
    const ball = frame.ball && frame.sourceZ > 0
      ? { x: -frame.ball.x, y: frame.ball.y, z: -frame.ball.z } : undefined;
    this.rig.sampleReplayMotion(sample, frame.nearImpact, frame.timeSeconds, receivingFocus(sample, frame.timeSeconds, ball));
    // Read the same palm offset as the far player, before rotating the rig.
    const toss = frame.serviceCue === 'near' ? this.rig.serviceBall(sample) : null;
    // Solve IK before the half-turn. Mirroring a skeleton would swap the
    // racket hand. sampleMotion resets position and yaw on every sample.
    group.position.x *= -1;
    group.position.z *= -1;
    group.rotation.y += Math.PI;
    group.updateMatrixWorld(true);
    const held = this.held!;
    held.visible = !!frame.viewerSwing;
    if (this.grip) this.grip.mesh.visible = held.visible;
    const drop = (frame.viewerSwing?.lower ?? 0) * 2.4;
    if (frame.viewerSwing) {
      group.visible = this.shadows.mesh.visible = false;
      held.matrix.copy(this.racket!.matrixWorld);
      held.matrix.elements[13] -= drop;
      this.grip?.place(drop);
      held.updateMatrixWorld(true);
    } else this.shadows.update(group, []);
    if (toss) return { x: -toss.x, y: toss.y - drop, z: -toss.z };
  }

  hide() {
    if (this.held) this.held.visible = false;
    if (this.grip) this.grip.mesh.visible = false;
    this.shadows.mesh.visible = this.rig.group.visible = false;
  }

  dispose() {
    this.disposed = true;
    // The rig owns the shared geometry and materials.
    this.grip?.dispose();
    this.held?.removeFromParent();
    this.held = this.racket = undefined;
    this.rig.dispose();
    this.shadows.mesh.dispose();
  }
}
