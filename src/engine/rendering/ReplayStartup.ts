import { Object3D, type Camera, type Scene, type WebGLRenderer } from 'three';

type Stage = 'cold' | 'ready' | 'draw'
  | { kind: 'link'; gl: WebGL2RenderingContext; status: number; until: number }
  | { kind: 'paint'; gl: WebGL2RenderingContext; fence: WebGLSync; until: number };

/** First interactive frame only. Queue the visible materials together, then
 * yield to the file picker and transport while the driver links them. Poll
 * from the existing animation loop so there are no callbacks after disposal. */
export class ReplayStartup {
  private stage: Stage = 'cold';
  get ready() { return this.stage === 'ready'; }

  prepare(renderer: WebGLRenderer, scene: Scene, camera: Camera, now: number): boolean {
    if (this.stage !== 'cold') return false;
    const gl = renderer.getContext();
    const extension = gl.getExtension('KHR_parallel_shader_compile');
    if (!extension || !('fenceSync' in gl) || !renderer.info.programs) {
      this.stage = 'ready';
      return false;
    }

    // compile() normally visits hidden practice equipment and inactive venues.
    // Supply only visible objects, retaining the real scene for lights and fog.
    const visible = new Object3D();
    visible.traverse = visit => scene.traverseVisible(visit);
    // Cache this capability before the first textured draw forces a readback.
    renderer.capabilities.getMaxAnisotropy();
    renderer.compile(visible, camera, scene);
    this.stage = { kind: 'link', gl, status: extension.COMPLETION_STATUS_KHR, until: now + 6000 };
    return true;
  }

  waiting(renderer: WebGLRenderer, now: number): boolean {
    const stage = this.stage;
    if (typeof stage === 'string') return false;
    const { gl, until } = stage;
    if (stage.kind === 'link') {
      // An import or venue switch may already have released materials. Only
      // inspect live programs, then finalize their uniforms before any draws.
      const programs = renderer.info.programs ?? [];
      if (now < until && programs.some(p => !gl.getProgramParameter(p.program as WebGLProgram, stage.status))) return true;
      for (const p of programs) p.getUniforms();
      this.stage = 'draw';
    } else {
      if (now < until && gl.clientWaitSync(stage.fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
      gl.deleteSync(stage.fence);
      this.stage = 'ready';
    }
    return false;
  }

  /** Shader readiness does not guarantee the first draw has finished. Keep
   * the user's pending Play at time zero until the GPU completes that draw. */
  submitted(renderer: WebGLRenderer, now: number) {
    if (this.stage !== 'draw') return;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) gl.flush();
    this.stage = fence ? { kind: 'paint', gl, fence, until: now + 8000 } : 'ready';
  }

  cancel() {
    const stage = this.stage;
    if (typeof stage !== 'string' && stage.kind === 'paint' && !stage.gl.isContextLost()) {
      stage.gl.deleteSync(stage.fence);
    }
    this.stage = 'cold';
  }
}
