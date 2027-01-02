import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { APP_PATHS, isPlainNavigation, routeFromPath } from '../src/app/routes';
describe('standalone app routes',()=>{
  it('resolves every canonical page and trailing slashes; root retains quick practice',()=>{
    for(const [route,path] of Object.entries(APP_PATHS)){expect(routeFromPath(path)).toBe(route);expect(routeFromPath(path+'/')).toBe(route);}
    expect(routeFromPath('/')).toBe('practice');expect(routeFromPath('/missing')).toBe('practice');
  });
  it('keeps old comparison bookmarks while linking to Video Analysis', () => {
    expect(APP_PATHS.comparison).toBe('/video-analysis');
    expect(routeFromPath('/video-comparison')).toBe('comparison');
    expect(routeFromPath('/video-comparison/')).toBe('comparison');
  });
  it('intercepts ordinary clicks while preserving modified and nonprimary link navigation',()=>{
    const click={button:0,metaKey:false,ctrlKey:false,shiftKey:false,altKey:false,defaultPrevented:false};
    expect(isPlainNavigation(click)).toBe(true);
    for(const key of ['metaKey','ctrlKey','shiftKey','altKey','defaultPrevented'])expect(isPlainNavigation({...click,[key]:true})).toBe(false);
    for(const button of [1,2])expect(isPlainNavigation({...click,button})).toBe(false);
  });
  it('serves all standalone paths on Vercel without rewriting asset or venue URLs',()=>{
    const config=JSON.parse(readFileSync('vercel.json','utf8'));
    const {rewrites}=config as {rewrites:{source:string;destination:string}[]};
    const publicData=rewrites.filter(r=>r.source.startsWith('/tour-data/'));
    expect(publicData.map(r=>r.destination)).toEqual([
      'series.json','study-v2.json','study-v3.json','study-v4.json','study-v5.json','study-v6.json','study-v7.json','catalog.json','v1-:edition/:part.json','v1-:edition/one/:part.json','v1-:edition/player/:group.json','v1-:edition/pair/:pair.json'
    ].map(s=>'https://tenmulate-study-data.vercel.app/'+s));
    expect(publicData.every(r=>!r.source.includes('*'))).toBe(true);
    expect(rewrites.filter(r=>!publicData.includes(r))).toEqual([...Object.values(APP_PATHS), '/video-comparison'].map(source=>({source,destination:'/index.html'})));
  });
});
