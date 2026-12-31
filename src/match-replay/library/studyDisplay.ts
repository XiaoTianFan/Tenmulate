export type StudyDisplay='auto'|'arena'|'quick'|'map';
const key='tenmulate.study.display.v1';
export function displayPreference():StudyDisplay {
  try {
    const v=localStorage.getItem(key);
    if(v==='arena'||v==='quick'||v==='map')return v;
  }catch{ /* storage blocked */ }
  return 'auto';
}
export function saveDisplay(choice:StudyDisplay) {
  try {localStorage.setItem(key,choice);}catch{ /* session only */ }
}

let allowed:Promise<boolean>|undefined;
/** Only called after the tour opens. Keep a usable perspective during
 * downloads, shader compilation and playback on software rasterizers. */
export function autoArena():Promise<boolean> {
  return allowed??=new Promise<boolean>(resolve=>{
    if(typeof WebGL2RenderingContext==='undefined'){resolve(false);return;}
    if(typeof OffscreenCanvas==='undefined'||typeof Worker==='undefined'){resolve(true);return;}
    let worker:Worker;
    try{worker=new Worker(new URL('./courtProbe.worker.ts',import.meta.url),{type:'module'});}
    catch{resolve(false);return;}
    const done=(ok:boolean)=>{clearTimeout(timer);worker.terminate();resolve(ok);};
    const timer=setTimeout(()=>done(false),2200);
    worker.onmessage=({data})=>done(data!==false);
    worker.onerror=e=>{e.preventDefault();done(false);};
  });
}
