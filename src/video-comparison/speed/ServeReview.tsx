import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../../i18n/locale';
import type { ComparisonClip } from '../types';
import { applyServeMark } from './marking';
import { CourtRequired, scanServe } from './scanServe';
import type { ScanResult } from './serve.worker';
import { SpeedMarkingModal } from './SpeedMarkingModal';
import type { ServeSetup } from './types';

type Props = {
  clip: ComparisonClip;
  frame: number;
  setup: ServeSetup;
  onSave: (setup: ServeSetup, court?: ScanResult['court']) => void;
  onManual: () => void;
  onClose: () => void;
};

function ScanStatus({
  progress,
  onManual,
  onClose
}: Pick<Props, 'onManual' | 'onClose'> & { progress: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return createPortal(
    <dialog
      className="serve-scanning"
      ref={dialog}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <h2 id={id}>{t('Detect contact and bounce')}</h2>
      {progress < 0 ? (
        <p role="status">
          {t(
            progress === -3
              ? 'Map the court on a clear baseline view first, then try detection again. You can also mark the ball manually.'
              : progress === -1
                ? 'No clear serve found. Pause at the toss with the first bounce in view, or mark both manually.'
                : 'Detection unavailable. Try again or mark the serve manually.'
          )}
        </p>
      ) : (
        <>
          <progress max="100" value={progress} aria-label={t('Serve scan')} />
          <p role="status">
            {t(progress >= 95 ? 'Checking flight and rebound…' : 'Tracking the ball on this device…')}
          </p>
        </>
      )}
      <div className="speed-court-actions">
        <button type="button" onClick={onClose}>
          {t('Cancel')}
        </button>
        {progress < 0 && (
          <button type="button" onClick={onManual}>
            {t('Mark manually')}
          </button>
        )}
      </div>
    </dialog>,
    document.body
  );
}

/** Keep the proposed pair local to the dialog. The only write happens on
 * Save serve, including the clip's shared contact for linked comparisons. */
export function ServeReview({ clip, frame, setup, onClose, onSave, onManual }: Props) {
  const [progress, setProgress] = useState(0);
  const [proposal, setProposal] = useState<ScanResult>();
  const [draft, setDraft] = useState<ServeSetup>();
  const [kind, setKind] = useState<'contact' | 'bounce'>('contact');
  const [withFlight, setWithFlight] = useState(true);
  const [source] = useState({ clip, setup, frame });
  useEffect(() => {
    const controller = new AbortController();
    scanServe(source.clip, source.setup, source.frame, controller.signal, setProgress).then(
      (found) => {
        if (!controller.signal.aborted) {
          if (!found) setProgress(-1);
          else setProposal(found);
        }
      },
      (error) => {
        if (!controller.signal.aborted) setProgress(error instanceof CourtRequired ? -3 : -2);
      }
    );
    return () => controller.abort();
  }, [source]);
  if (!proposal) return <ScanStatus {...{ progress, onClose, onManual }} />;
  const { serve, court } = proposal;
  const pending = draft ?? { ...setup, ...serve, streak: undefined };
  return (
    <SpeedMarkingModal
      key={kind}
      clip={{ ...clip, contact: pending.contact!.frame }}
      setup={pending}
      selection={{ kind, frame: pending[kind]!.frame }}
      onClose={onClose}
      review={{
        onBack:
          kind === 'bounce'
            ? (mark) => {
                if (mark) setDraft(applyServeMark(pending, 'bounce', mark));
                setKind('contact');
              }
            : undefined,
        options:
          kind === 'bounce' ? (
            <>
              {!!pending.flight.length && (
                <label className="serve-review-flight">
                  <input
                    type="checkbox"
                    checked={withFlight}
                    onChange={(e) => setWithFlight(e.target.checked)}
                  />
                  {t('Use {count} flight marks', { count: pending.flight.length })}
                </label>
              )}
              {(setup.contact || setup.bounce || setup.flight.length > 0) && (
                <small>{t('Saving replaces the previous ball marks.')}</small>
              )}
            </>
          ) : (
            <small>
              {t(serve.servingEnd === 'near' ? 'Server at the near end' : 'Server at the far end')}
            </small>
          )
      }}
      onSave={(mark) => {
        const updated = applyServeMark(pending, kind, mark);
        if (kind === 'contact') {
          setDraft(updated);
          setKind('bounce');
        } else
          onSave(
            { ...updated, flight: withFlight ? updated.flight : [] },
            updated.lens === setup.lens ? court : undefined
          );
      }}
    />
  );
}
