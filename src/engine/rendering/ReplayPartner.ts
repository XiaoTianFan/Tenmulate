import type { DirectionalLight, Scene } from 'three';
import { receivingFocus } from '../session/opponentTimeline';
import type { ReplayFrame } from '../../match-replay/timeline';
import { ContactShadows } from './contactShadows';
import { OpponentRig } from './OpponentRig';

/** In the orbit view both players are visible. Each performs the same
 * authored strokes in far-court coordinates, with an independent mixer. */
export class ReplayPartner {
  private readonly rig = new OpponentRig();
  private readonly shadows = new ContactShadows();
  private disposed = false;
  state: 'loading' | 'ready' | 'error' = 'loading';

  constructor(scene: Scene, onLoad: () => void) {
    this.rig.group.name = 'Near replay player';
    this.hide();
    scene.add(this.rig.group, this.shadows.mesh);
    void this.rig.load().then(() => {
      if (this.disposed) return;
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
    const sample = frame.nearMotion;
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
    this.shadows.update(group, []);
    if (toss) return { x: -toss.x, y: toss.y, z: -toss.z };
  }

  hide() {
    this.shadows.mesh.visible = this.rig.group.visible = false;
  }

  dispose() {
    this.disposed = true;
    this.rig.dispose();
    this.shadows.mesh.dispose();
  }
}
