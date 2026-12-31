import { afterEach, describe, expect, it, vi } from 'vitest';
import { lensFor } from '../src/match-replay/library/perspective';
import { COURT } from '../src/domain/court';
import { cameraLookAtCourtPoint } from '../src/domain/camera';
import { autoArena, displayPreference, saveDisplay } from '../src/match-replay/library/studyDisplay';

const camera={eyeHeight:1.65,lateral:0,behindBaseline:1.5,yaw:0,pitch:0,fov:90};
const z=-COURT.halfLength-camera.behindBaseline;
const p=(x:number,d:number)=>({x,y:camera.eyeHeight,z:z+d});

describe('Tour perspective without a stadium download',()=>{
  it('uses a horizontal field of view with positive X on the left',()=>{
    const {point}=lensFor(camera,800,390);
    expect(point(p(0,18))!.x).toBeCloseTo(400);
    expect(point(p(1,1))!.x).toBeCloseTo(0);
    expect(point(p(-1,1))!.x).toBeCloseTo(800);
    expect(point(p(0,-.1))).toBeNull();
    expect(point(p(0,2))!.metre).toBeCloseTo(200);
  });
  it('shares the target for wide and tall first-person and orbit views',()=>{
    const target={x:2.53,y:1.41,z:7.1};
    for(const eye of [camera,{...camera,lateral:-4,eyeHeight:12,behindBaseline:-21}]){
      for(const [w,h] of [[300,600],[1100,500]]){
        const lens=lensFor({...eye,...cameraLookAtCourtPoint(eye,target)},w,h);
        expect(lens.point(target)!.x).toBeCloseTo(w/2);
        expect(lens.point(target)!.y).toBeCloseTo(h/2);
      }
    }
  });
  it('clips a line or area at the eye instead of reversing a near-side shot',()=>{
    const {clip}=lensFor(camera,900,400);
    expect(clip([p(0,-2),p(.1,-1)],false)).toEqual([]);
    const line=clip([p(.01,-1),p(.01,2)],false);
    expect(line).toHaveLength(2);
    expect(line[0].x).toBeLessThan(line[1].x);
    expect(clip([p(-1,-2),p(1,-2),p(1,8),p(-1,8)])).toHaveLength(4);
  });
});

describe('Tour display preferences',()=>{
  afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();vi.useRealTimers();});
  it('keeps a valid choice and tolerates denied storage',()=>{
    let value='invalid';
    vi.stubGlobal('localStorage',{getItem:()=>value,setItem:(_:string,v:string)=>{value=v;}});
    expect(displayPreference()).toBe('auto');
    saveDisplay('quick');
    expect(displayPreference()).toBe('quick');
    vi.stubGlobal('localStorage',undefined);
    expect(displayPreference()).toBe('auto');
    expect(()=>saveDisplay('arena')).not.toThrow();
  });
  it('starts in light mode when WebGL cannot be used',async()=>{
    vi.stubGlobal('WebGL2RenderingContext',undefined);
    await expect(autoArena()).resolves.toBe(false);
  });
  it('retires a blocked graphics probe and never restarts it on point changes',async()=>{
    vi.useFakeTimers();
    const end=vi.fn();
    vi.stubGlobal('WebGL2RenderingContext',class {});
    vi.stubGlobal('OffscreenCanvas',class {});
    vi.stubGlobal('Worker',class {terminate=end;});
    const {autoArena:check}=await import('../src/match-replay/library/studyDisplay');
    const result=check();
    await vi.advanceTimersByTimeAsync(2250);
    await expect(result).resolves.toBe(false);
    expect(check()).toBe(result);
    expect(end).toHaveBeenCalledOnce();
  });
});
