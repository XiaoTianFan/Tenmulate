import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { ReplayCourtId } from './replayEnvironment';
import type { ReplayFrame } from './timeline';

// Native WebGL line width is one physical pixel, which gets lost on a tablet.
// Keep the screen-space ribbon and its shader inside the lazy replay module.
export class ReplayGuide extends Line2 {
  private path: Float32Array | null = null;
  constructor(color = 0xffe534) {
    super(new LineGeometry(), new LineMaterial({
      color, linewidth: 2.25, opacity: .93, transparent: true, depthWrite: false,
    }));
    this.visible = false;
    this.frustumCulled = false;
  }
  display(points: Float32Array | null) {
    if (points && points !== this.path) {
      this.geometry.dispose();
      this.geometry = new LineGeometry().setPositions(points);
      this.path = points;
    }
    this.visible = !!points;
  }
  release() {
    this.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.path = null;
  }
}

export type ReplayCapture = {
  draw: (frame: ReplayFrame) => HTMLCanvasElement;
  release: () => void;
};
export type ReplayRenderer = {
  beginReplayCapture: (width: number, height: number) => ReplayCapture;
  replayReadiness: (needPartner?: boolean, venue?: ReplayCourtId) => 'loading' | 'ready' | 'error';
};
export type ReplayReader = {
  ballOnly?: boolean;
  orbit?: boolean;
  renderer?: { current: ReplayRenderer | null };
  onRigState?: (state: 'loading' | 'ready' | 'error' | 'unsupported') => void;
  sample: (aspect: number) => ReplayFrame | null;
  guide: ReplayGuide;
};
