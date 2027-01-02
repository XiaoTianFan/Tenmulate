// Stable URLs identify a shot by chart, original point identifier and a one-based hit.
// No array position in a release, file names, source video data or account ID saved.
export const clipLimit=32;
export const clipKey='tenmulate.tour.clips.v1';
const entry=/^([\w.-]{1,96})\.(i?[1-9]\d{0,3})\.([1-9]\d{0,2})$/;
export const clipId=(point:string,hit:number)=>point+'.'+(hit+1);

export function readClips(value:string) {
  const list=value.split('~');
  // An invalid or truncated selection must not become a broad tour query.
  if(list.length>clipLimit || list.some(k=>!entry.test(k)))return [];
  return [...new Set(list)];
}
export function clipIndex(value:string) {
  const matches=new Set<string>();
  const hits=new Map<string,number[]>();
  for(const id of readClips(value)){
    const [,match,n,shot]=entry.exec(id)!;
    const p=match+'.'+n;
    matches.add(match);
    hits.set(p,[...(hits.get(p)??[]),Number(shot)-1]);
  }
  for(const a of hits.values())a.sort((x,y)=>x-y);
  return {matches,hits};
}
export function clipLabel(id:string,inserted:number[]=[],retired:number[]=[],insertKeys?:number[]){
  const [,match,n,shot]=entry.exec(id)!;
  let number=Number(n.replace(/^i/,''));
  if(n.startsWith('i') && insertKeys){
    number=inserted[insertKeys.indexOf(number)] ?? 0;
  }else if(!n.startsWith('i')){
    if(retired.includes(number))return {match,number:0,shot:Number(shot)};
    number-=retired.filter(t=>t<number).length;
    for(const added of inserted)if(added<=number)number++;
  }
  return {match,number,shot:Number(shot)};
}
export function localClips(){
  try { return readClips(window.localStorage.getItem(clipKey)??''); }
  catch { return []; }
}
export function storeClips(clips:string[]){
  try {
    if(clips.length)window.localStorage.setItem(clipKey,clips.join('~'));
    else window.localStorage.removeItem(clipKey);
    return true;
  } catch { return false; }
}
