import { useEffect, useState } from 'react';
import { Bookmark, ChevronRight, EyeOff, Share2, X } from 'lucide-react';
import { clipId, clipLabel, clipLimit } from './clips';
import { eventName, say, kinds, label } from './labels';
import { shortName, strokes, versus } from './chart';
import type { Catalog, makeReader } from './catalog';
import { filterMatches, pointId, search, studyUrl } from './search';

type Props={
  c:Catalog;
  reader:ReturnType<typeof makeReader>;
  blind:boolean;
  clips:string[];
  remove:(id:string)=>void;
  watch:(selection:string[],mode:'points'|'shots'|'practice')=>void;
  close:()=>void;
  temporary:boolean;
};
export function ClipList({c,reader,blind,clips,remove,watch,close,temporary}:Props){
  const [fallback,copy]=useState('');
  const [copied,mark]=useState('');
  const reel=clips.join('~');
  // Resolve captions from the published chart. A failed request still lets
  // the player remove or share a saved reference without network access.
  const [captions,describe]=useState(new Map<string,{actor:string;kind:string}>());
  useEffect(()=>{
    if(!reel)return;
    const job=new AbortController();
    const q={clips:reel};
    reader(filterMatches(c,q),job.signal).then(charts=>{
      if(job.signal.aborted)return;
      const details=new Map<string,{actor:string;kind:string}>();
      for(const {p,hits} of search(c,charts,q)){
        const seq=strokes(p);
        for(const i of hits??[]){
          const s=seq[i];
          if(s)details.set(clipId(pointId(p),i),{actor:shortName(c.players[s.actor]),kind:s.kind});
        }
      }
      describe(details);
    }).catch(()=>{/* Captions are optional. */});
    return ()=>job.abort();
  },[c,reader,reel]);
  const link=reel?new URL(studyUrl({clips:reel},'shots',undefined,undefined,'hitter'),location.origin).href:'';
  const share=async()=>{
    try{await navigator.clipboard.writeText(link);mark(link);copy('');}
    catch{copy(link);}
  };
  return <div className="tour-panel tour-book">
    <header><h2>{say('Saved shots','收藏的击球')} <small>{clips.length} / {clipLimit}</small></h2>
      <button onClick={close} aria-label={say('Close','关闭')}><X/></button>
    </header>
    <section>
      <p>{temporary?say('Temporary list. Storage unavailable.','浏览器无法保存，仅本次可用。'):
        clips.length?say('On this device. Replay groups shots by match and point.','保存在本设备。按比赛、分和拍次连播。'):
        say('Tap the bookmark by Choices to save a shot here.','点「对照」旁的书签，收藏当前这一拍。')}</p>
      {clips.map(id=>{
        const {match}=clipLabel(id);
        const caption=captions.get(id);
        const m=c.matches.find(v=>v.key===match);
        const {number,shot}=clipLabel(id,m?.inserted,m?.retired,m?.insertKeys);
        const name=number?say('Point ','第 ')+number+say('',' 分')+' · #'+shot:say('Point removed','该分已移除');
        return <div key={id} className="tour-clip">
          <button disabled={!m || !number} onClick={()=>watch([id],'shots')}>
            <span><b>{m?versus(m,c):say('Match unavailable','比赛不可用')}</b> {name}
            <small>{m?eventName(m):id}</small>
            {caption && <small>{caption.actor}{!blind && ' · '+label(kinds,caption.kind)}</small>}</span><ChevronRight size={16}/>
          </button>
          <button aria-label={say('Remove','移除')+' '+(m?eventName(m)+' ':'')+name} onClick={()=>remove(id)}><X size={16}/></button>
        </div>;
      })}
    </section>
    {!!clips.length&&<footer>
      <button className="tour-primary" onClick={()=>watch(clips,'shots')}><Bookmark size={16}/>{say('Review shots','逐拍回看')}</button>
      <button onClick={()=>watch(clips,'points')}>{say('Whole points','回看整分')}</button>
      <button onClick={()=>watch(clips,'practice')}><EyeOff size={16}/>{say('Predict','预判')}</button>
      <button onClick={share}><Share2 size={16}/>{copied===link?say('Copied','已复制'):say('Share list','分享清单')}</button>
      {fallback===link&&<input readOnly aria-label={say('Copy list link','复制清单链接')} onFocus={e=>e.currentTarget.select()} value={link}/>}
    </footer>}
  </div>;
}
