// Public data only. A request must never include a match filename, a player
// selection string, app cookies, or the URL of the user's replay session.
export const studyOrigin = 'https://tenmulate-study-data.vercel.app';
const sharedPath = '/tour-data';
// Older installed readers still use series.json with the original source list.
const route = '/catalog.json';
const stallMs = 1800;
const timeoutMs = 10000;
export class StudyTimeout extends Error {}
let direct = false;

export function checkActive(signal:AbortSignal) {
  if(signal.aborted) throw signal.reason ?? new DOMException('Aborted','AbortError');
}

// Let input, progress and navigation run between bursts of CPU work.
// One timer turn also works on browsers without the Scheduling API.
export function nextTurn():Promise<void> {
  const host=globalThis as {scheduler?:{yield?():Promise<void>}};
  return host.scheduler?.yield?.() ?? new Promise(resolve=>setTimeout(resolve,0));
}

// Cover DNS, headers AND the body. Some mobile browsers lack AbortSignal.any,
// timeout and throwIfAborted. Do not depend on a stalled fetch honoring abort.
export function readStudy<T>(path:string,signal:AbortSignal,verify:(x:T,active:AbortSignal)=>T|Promise<T>):Promise<T> {
  const origins=direct?[studyOrigin,sharedPath]:[sharedPath,studyOrigin];
  return new Promise<T>((resolve,reject)=>{
    checkActive(signal);
    const request=new AbortController();
    let sent=0,errors=0,done=false;
    const stop=()=>{
      done=true;
      clearTimeout(hedge);
      clearTimeout(deadline);
      signal.removeEventListener('abort',cancel);
      request.abort();
    };
    const cancel=()=>{
      stop();
      reject(signal.reason??new DOMException('Aborted','AbortError'));
    };
    async function start(){
      if(done||sent===origins.length)return;
      const base=origins[sent++];
      try {
        const r=await fetch(base+path,{signal:request.signal,credentials:'omit',
          referrerPolicy:'no-referrer',cache:'default',redirect:'error'});
        if(!r.ok)throw Error('Library unavailable');
        const raw=await r.json();
        if(done)return;
        // A complete body can still fail validation. Allow fallback on
        // failure, but don't start another download just for CPU work.
        clearTimeout(hedge);
        const data=await verify(raw,request.signal);
        if(done)return;
        direct=base===studyOrigin;
        stop();
        resolve(data);
      }catch(err){
        if(done)return;
        if(++errors===origins.length){stop();reject(err);}
        else void start();
      }
    }
    const deadline=setTimeout(()=>{stop();reject(new StudyTimeout('Library request timed out'));},timeoutMs);
    const hedge=setTimeout(()=>void start(),stallMs);
    signal.addEventListener('abort',cancel,{once:true});
    void start();
  });
}

// Start fetching as soon as this route is explicitly requested. Share the
// in-flight request through the first layout pass (including StrictMode).
type Start = { request:AbortController; value:Promise<unknown>; readers:number };
let warm:Start|undefined;
export function primeStudy() {
  if(warm)return;
  const request=new AbortController();
  const item=warm={request,readers:0,value:readStudy<unknown>(route,request.signal,x=>x)};
  // A slow JS chunk or leaving the route must not create an unhandled rejection.
  void item.value.catch(()=>{if(warm===item)warm=undefined;});
  setTimeout(()=>{if(warm===item)warm=undefined;},15000);
}
export async function studyIndex<T>(signal:AbortSignal,verify:(x:T)=>T):Promise<T>{
  checkActive(signal);
  const item=warm;
  if(!item)return readStudy(route,signal,verify);
  ++item.readers;
  const leave=()=>{
    if(!--item.readers)queueMicrotask(()=>{
      if(!item.readers&&warm===item){warm=undefined;item.request.abort();}
    });
  };
  signal.addEventListener('abort',leave,{once:true});
  try {
    const data=await item.value;
    checkActive(signal);
    try{return verify(data as T);}
    catch{return await readStudy(route,signal,verify);}
  }finally{
    signal.removeEventListener('abort',leave);
    if(!signal.aborted)leave();
  }
}
