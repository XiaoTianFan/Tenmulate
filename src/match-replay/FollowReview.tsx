import { CirclePause, FolderSync, X } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import { t } from '../i18n/locale';
import { messages } from './ImportDialog';
import { readRevision, type FollowError, type PointFolder } from './follow';

export function FollowReview({ folder, active, bundle, waiting, append, stop }: {
  folder: PointFolder; active: boolean; bundle: MatchPackage; waiting: boolean;
  append: (next: MatchPackage) => void; stop: () => void;
}) {
  const [failure, setFailure] = useState<FollowError>();
  const receive = useEffectEvent((next: MatchPackage) => append(next));
  useEffect(() => {
    if (!active || failure) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const read = async () => {
      if (controller.signal.aborted) return;
      if (!document.hidden) {
        const result = await readRevision(folder, bundle, controller.signal);
        if (controller.signal.aborted) return;
        if (result && !document.hidden) {
          if ('error' in result) setFailure(result.error);
          else receive(result.match);
          return;
        }
      }
      timer = setTimeout(read, 2500);
    };
    timer = setTimeout(read, 150);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [folder, active, bundle, failure]);
  return <div className={'replay-follow' + (failure ? ' warning' : '')}>
    {failure ? <span role="alert">{t(messages[failure], { size: __MATCH_ANALYSIS_MIB__ })}</span> :
      <span role="status">{waiting ? <CirclePause size={15}/> : <FolderSync size={15}/>}
        {waiting ? t('Waiting for reviewed points') : t('Following · {n} points', { n: bundle.data.points.length })}</span>}
    <button type="button" onClick={stop} aria-label={t('Stop following')} title={t('Stop following')}><X size={16}/></button>
  </div>;
}
