import { Camera, Group, Mesh, Scene, type Object3D, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ReplayStartup } from '../src/engine/rendering/ReplayStartup';

function setup() {
  const fence = {};
  const gl = {
    TIMEOUT_EXPIRED: 1, SYNC_GPU_COMMANDS_COMPLETE: 2,
    getExtension: vi.fn((): object | null => ({ COMPLETION_STATUS_KHR: 42 })),
    getProgramParameter: vi.fn(() => false),
    fenceSync: vi.fn((): object | null => fence), clientWaitSync: vi.fn(() => 1),
    flush: vi.fn(), deleteSync: vi.fn(), isContextLost: vi.fn(() => false),
  };
  const programs = [{ program: {}, getUniforms: vi.fn() }];
  const compile = vi.fn();
  const renderer = {
    info: { programs }, getContext: () => gl, capabilities: { getMaxAnisotropy: vi.fn() }, compile,
  } as unknown as WebGLRenderer;
  const scene = new Scene(), camera = new Camera(), startup = new ReplayStartup();
  const start = () => startup.prepare(renderer, scene, camera, 0);
  return { gl, fence, programs, compile, renderer, camera, scene, startup, start };
}

describe('cold replay rendering', () => {
  it('links only visible geometry and keeps the playback clock gated until the first draw finishes', () => {
    const { gl, fence, programs, compile, renderer, camera, scene, startup, start } = setup();
    const active = new Mesh(), hidden = new Group().add(new Mesh());
    hidden.visible = false;
    scene.add(active, hidden);
    const drawn: Object3D[] = [];
    compile.mockImplementation((batch: Object3D) => batch.traverse(obj => drawn.push(obj)));
    expect(start()).toBe(true);
    expect(compile).toHaveBeenCalledWith(expect.anything(), camera, scene);
    expect(drawn).toEqual([scene, active]);
    expect(active.parent).toBe(scene);
    expect(startup.waiting(renderer, 15)).toBe(true);
    expect(gl.getProgramParameter).toHaveBeenCalledWith(programs[0].program, 42);
    expect(programs[0].getUniforms).not.toHaveBeenCalled();
    gl.getProgramParameter.mockReturnValue(true);
    expect(startup.waiting(renderer, 30)).toBe(false);
    expect(programs[0].getUniforms).toHaveBeenCalledOnce();
    expect(start()).toBe(false);
    startup.submitted(renderer, 45);
    expect(gl.flush).toHaveBeenCalledOnce();
    expect(startup.ready).toBe(false);
    expect(startup.waiting(renderer, 60)).toBe(true);
    expect(gl.clientWaitSync).toHaveBeenCalledWith(fence, 0, 0);
    gl.clientWaitSync.mockReturnValue(3);
    expect(startup.waiting(renderer, 75)).toBe(false);
    expect(gl.deleteSync).toHaveBeenCalledWith(fence);
    expect(startup.ready).toBe(true);
    expect(start()).toBe(false);
    expect(compile).toHaveBeenCalledOnce();
  });

  it('ignores stale materials released by a replacement import', () => {
    const { gl, programs, renderer, startup, start } = setup();
    start();
    const removed = programs.pop()!;
    expect(startup.waiting(renderer, 40)).toBe(false);
    expect(gl.getProgramParameter).not.toHaveBeenCalled();
    expect(removed.getUniforms).not.toHaveBeenCalled();
    gl.fenceSync.mockReturnValue(null);
    startup.submitted(renderer, 50);
    expect(startup.ready).toBe(true);
  });

  it('continues on the normal render path without the parallel compile extension', () => {
    const { gl, compile, renderer, startup, start } = setup();
    gl.getExtension.mockReturnValue(null);
    expect(start()).toBe(false);
    startup.submitted(renderer, 10);
    expect(startup.ready).toBe(true);
    expect(compile).not.toHaveBeenCalled();
    expect(gl.fenceSync).not.toHaveBeenCalled();
  });

  it('limits both waits if the driver never reports completion', () => {
    const { renderer, startup, start } = setup();
    start();
    expect(startup.waiting(renderer, 6100)).toBe(false);
    startup.submitted(renderer, 6110);
    expect(startup.waiting(renderer, 14200)).toBe(false);
    expect(startup.ready).toBe(true);
  });

  it.each([false, true])('releases the pending fence on exit, context lost = %s', lost => {
    const { renderer, startup, start, gl } = setup();
    start();
    gl.getProgramParameter.mockReturnValue(true);
    startup.waiting(renderer, 50);
    startup.submitted(renderer, 51);
    gl.isContextLost.mockReturnValue(lost);
    startup.cancel();
    startup.cancel();
    expect(gl.deleteSync).toHaveBeenCalledTimes(lost ? 0 : 1);
    expect(startup.waiting(renderer, 60)).toBe(false);
    expect(gl.clientWaitSync).not.toHaveBeenCalled();
    expect(start()).toBe(true);
  });
});
