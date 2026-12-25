import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eraser, Crosshair, RotateCcw, SkipBack, SkipForward, X, ZoomIn, ZoomOut } from 'lucide-react';
import { t } from '../../i18n/locale';
import { ClipTimeline } from '../ClipTimeline';
import { normalizeCrop } from '../crop';
import { clamp, formatTime } from '../timeline';
import type { ComparisonClip } from '../types';
import { SpeedSelection, isCourtSelection, selectionName } from './SpeedSelection';
import { isNetLine, supportsHalf, type ServeSetup, type SpeedSelection as Selection } from './types';
import { markingBounds, markingToSurface, streakDetailCrop, type ServeMark } from './marking';
import { mappingLines, proposedReferenceIssue } from './cameraMotion';
import { useCourtDrafts } from './useCourtDrafts';
import { useMarkingPreview } from './useMarkingPreview';
import { MAX_LENS } from './lens';
import './marking.css';

// A small open centre leaves the chosen ball pixel visible. The dark
// underlay separates the yellow crosshair from a bright ball or court line.
const crosshair = 'M-7 0H-3 M3 0H7 M0 -7V-3 M0 3V7';

export function SpeedMarkingModal({
  clip,
  setup,
  selection,
  review,
  onSave,
  onClose
}: {
  clip: ComparisonClip;
  setup: ServeSetup;
  selection: Selection;
  review?: { onBack?: (mark?: ServeMark) => void; options?: React.ReactNode };
  onSave: (mark: ServeMark) => void;
  onClose: () => void;
}) {
  const anchor = selection.anchor ?? 'first';
  const bounds = markingBounds(clip, setup, selection.kind, anchor)!;
  if (review && selection.kind === 'contact') bounds.end = Math.min(bounds.end, setup.bounce!.frame - 1);
  const locked = bounds.start === bounds.end,
    frameOnly = selection.kind === 'courtFrame';
  const lines = mappingLines(setup, anchor);
  const [frame, setFrame] = useState(() => clamp(selection.frame, bounds.start, bounds.end));
  const [lens, setLens] = useState(setup.lens ?? 0);
  const streak = selection.kind === 'streak';
  const [detail, setDetail] = useState(streak);
  const [waiting, setWaiting] = useState(false);
  const [unfinished, setUnfinished] = useState(false);
  // A saved or suggested ball is editable on its own indexed frame.
  // Returning after a step restores it. Explicit Redraw starts empty.
  const prior =
    selection.kind === 'flight'
      ? setup.flight.find((p) => p.frame === selection.frame)
      : selection.kind === 'contact' || selection.kind === 'bounce' || selection.kind === 'streak'
        ? setup[selection.kind]
        : undefined;
  const [edited, setDraft] = useState<ServeMark | null>(),
    [revision, setRevision] = useState(0);
  const draft =
    edited !== undefined
      ? edited
      : prior?.frame === frame && prior.frame === selection.frame
        ? { frame, points: [prior], pixelFloor: 1, radius: prior.radius, offsetSeconds: prior.offsetSeconds }
        : null;
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<HTMLDivElement>(null);
  const opener = useRef(document.activeElement as HTMLElement | null),
    titleId = useId(),
    hintId = useId();
  const [size, setSize] = useState({ width: 1, height: 1 });
  const picture = useMarkingPreview(clip.file, clip.index!, frame, canvas, lens, bounds.start === bounds.end);
  useEffect(() => {
    setWaiting(false);
    if (picture.ready) return;
    const timer = window.setTimeout(() => setWaiting(true), 250);
    return () => window.clearTimeout(timer);
  }, [picture.ready, frame]);
  const focus = streak ? setup.contact : prior?.frame === selection.frame ? prior : undefined;
  const normal = normalizeCrop(clip.crop);
  const point =
    focus && picture.width
      ? markingToSurface(focus, normal, !!clip.mirrored, lens, picture.width, picture.height)
      : null;
  const displayCrop =
    point && (point.x < 0 || point.y < 0 || point.x > 1 || point.y > 1) ? normalizeCrop() : normal;
  const crop =
    detail && focus
      ? streakDetailCrop(displayCrop, focus, lens, picture.width, picture.height, size.width / size.height)
      : displayCrop;
  const sourceAspect =
    ((picture.width && picture.height ? picture.width / picture.height : 16 / 9) * crop.width) / crop.height;
  const width = Math.min(size.width, size.height * sourceAspect),
    height = width / sourceAspect;
  const line = isCourtSelection(selection.kind),
    mirrored = !!clip.mirrored;
  const court = useCourtDrafts(selection, lines, frame, lens, picture, crop, mirrored);
  const { active, span } = court;
  // The modal's navigation bounds are not an edit to the user's excerpt.
  const reviewClip = {
    ...clip,
    trim: bounds,
    contact:
      clip.contact !== null && clip.contact >= bounds.start && clip.contact <= bounds.end
        ? clip.contact
        : null
  };
  const frameIssue = frameOnly ? proposedReferenceIssue(setup, clip.index!, anchor, frame) : undefined;
  const canSave =
    picture.ready &&
    !frameIssue &&
    (frameOnly || (line ? !!court.mark && !unfinished : draft?.frame === frame));
  const discarded = frameOnly && Object.values(lines).some((mark) => mark?.frame !== frame);
  useLayoutEffect(() => {
    const element = dialog.current!,
      overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const box = entries[0].contentRect;
      setSize({ width: box.width, height: box.height });
    });
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);
  const seek = (value: number) => {
    const next = clamp(Math.round(value), bounds.start, bounds.end);
    if (next !== frame) {
      setDraft(undefined);
      court.reset();
      restartGesture();
      setFrame(next);
    }
  };
  const reset = () => {
    court.reset();
    setDraft(null);
    setRevision((value) => value + 1);
  };
  const restartGesture = () => {
    setUnfinished(false);
    setRevision((value) => value + 1);
  };
  const imagePoint = (p: { x: number; y: number }) => {
    const visible = markingToSurface(p, crop, mirrored, lens, picture.width, picture.height);
    return { x: visible.x * width, y: visible.y * height };
  };
  const marked = draft?.frame === frame ? draft.points.map(imagePoint) : [];
  const reference = selection.kind === 'streak' && setup.contact ? imagePoint(setup.contact) : undefined;
  const instruction = frameOnly
    ? 'Choose a clear picture for this mapping. All its lines will use this frame.'
    : selection.kind === 'streak'
      ? 'The ring marks contact. Mark the last visible ball centre along the outgoing streak, just inside its tip.'
      : line
        ? court.mark
          ? 'Tap to move the nearest endpoint or drag it. Hold to magnify.'
          : isNetLine(active)
            ? 'Set the net top first, then the ground directly beneath it. Hold and move to refine either point.'
            : active === 'nearCenter'
              ? 'Set the near service-line T intersection first, then the ground beneath the net centre. Mark the full 6.4 m line, not a short visible fragment. Use another clear frame if needed.'
              : span === 'half'
                ? 'Set the centre mark first, then either singles sideline. The other court references identify the half automatically.'
                : 'Set one singles endpoint, then the other. Hold to magnify.'
        : 'Tap or drag to the ball centre. Hold to magnify.';
  return createPortal(
    <dialog
      ref={dialog}
      className="serve-marking"
      aria-labelledby={titleId}
      aria-describedby={hintId}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]'
          )
        ].filter(
          (element) => element.getClientRects().length && element.getAttribute('aria-disabled') !== 'true'
        );
        const first = controls[0],
          last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <div>
          <h2 id={titleId}>
            {setup.motion?.enabled && (frameOnly || line)
              ? t(anchor === 'first' ? 'First mapping' : 'Second mapping') + ' · '
              : ''}
            {review ? (selection.kind === 'contact' ? '1/2 · ' : '2/2 · ') : ''}
            {t(selectionName(selection.kind))}
          </h2>
          <p title={clip.name}>{clip.name}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t('Close dialog')}>
          <X size={22} />
        </button>
      </header>
      <div className="serve-marking-view">
        <div className="serve-marking-stage" ref={stage}>
          <div className={`serve-marking-picture${mirrored ? ' is-mirrored' : ''}`} style={{ width, height }}>
            <div
              className="serve-marking-source"
              style={{
                width: `${100 / crop.width}%`,
                height: `${100 / crop.height}%`,
                left: `${(-crop.x / crop.width) * 100}%`,
                top: `${(-crop.y / crop.height) * 100}%`,
                transform: mirrored ? 'scaleX(-1)' : undefined,
                transformOrigin: mirrored ? `${(crop.x + crop.width / 2) * 100}% 50%` : undefined
              }}
            >
              <canvas ref={canvas} aria-label={t('Measurement video preview')} />
            </div>
            {reference && picture.ready ? (
              <svg
                className="serve-marking-draft serve-contact-reference"
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
              >
                {marked.length ? (
                  <line x1={reference.x} y1={reference.y} x2={marked[0].x} y2={marked[0].y} />
                ) : null}
                <circle cx={reference.x} cy={reference.y} r="7" />
              </svg>
            ) : null}
            {marked.length && picture.ready ? (
              <svg
                className="serve-marking-draft"
                viewBox={`0 0 ${width} ${height}`}
                aria-label={t('Unsaved measurement')}
              >
                {marked.map((p, i) => (
                  <g key={i} transform={`translate(${p.x} ${p.y})`}>
                    <path className="serve-marking-outline" d={crosshair} />
                    <path d={crosshair} />
                  </g>
                ))}
              </svg>
            ) : null}
            {!frameOnly ? (
              <SpeedSelection
                key={revision}
                selection={selection}
                ballAim={
                  draft && picture.ready
                    ? markingToSurface(draft.points[0], crop, mirrored, lens, picture.width, picture.height)
                    : undefined
                }
                lines={court.surface}
                suggestions={court.suggestions}
                onLine={court.edit}
                onPartialLine={setUnfinished}
                crop={crop}
                mirrored={mirrored}
                width={picture.width}
                height={picture.height}
                frame={frame}
                ready={picture.ready}
                canvas={canvas}
                lens={lens}
                onStart={() => setDraft(null)}
                onSelect={(points, radius, selectedFrame, pixelFloor) =>
                  setDraft({ points, radius, frame: selectedFrame, pixelFloor })
                }
              />
            ) : null}
          </div>
          {!picture.width && !picture.ready && (waiting || picture.error) ? (
            <div className="serve-marking-status" role={picture.error ? 'alert' : 'status'}>
              <span>{t(picture.error || 'Preparing frame…')}</span>
              {picture.error ? (
                <button type="button" onClick={picture.retry}>
                  {t('Try again')}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        <aside
          className="serve-lens-control"
          title={t(
            'Adjust until court lines look straight. Zero keeps the original view; saved with the measurement.'
          )}
        >
          <label htmlFor={`${titleId}-lens`}>{t('Lens')}</label>
          <span aria-hidden="true">+</span>
          <input
            id={`${titleId}-lens`}
            type="range"
            aria-label={t('Lens distortion correction')}
            min={-MAX_LENS}
            max={MAX_LENS}
            step={0.01}
            value={lens}
            onChange={(event) => {
              setLens(Number(event.target.value));
              reset();
            }}
          />
          <span aria-hidden="true">−</span>
          <output>{lens.toFixed(2)}</output>
          <button
            type="button"
            onClick={() => {
              setLens(0);
              reset();
            }}
            disabled={!lens}
            aria-label={t('Reset lens correction')}
          >
            <RotateCcw size={16} />
          </button>
        </aside>
      </div>
      <div className="serve-marking-review">
        {line ? (
          <div className="serve-court-tools">
            {supportsHalf(active) ? (
              <label className="serve-marking-span">
                <span>{t('Line span')}</span>
                <select
                  aria-label={t('Line span')}
                  value={span}
                  onChange={(event) => {
                    court.clear(event.target.value as 'full' | 'half');
                    restartGesture();
                  }}
                >
                  <option value="full">{t('Full singles width')}</option>
                  <option value="half">{t('Half width')}</option>
                </select>
              </label>
            ) : null}
          </div>
        ) : null}
        <div className="serve-marking-navigation">
          {streak ? (
            <button type="button" className="serve-streak-zoom" onClick={() => setDetail((value) => !value)}>
              {detail ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
              {t(detail ? 'Full view' : 'Enlarge contact')}
            </button>
          ) : locked ? (
            <strong>{t('Frame locked')}</strong>
          ) : (
            <div>
              <button
                type="button"
                disabled={frame <= bounds.start}
                aria-label={t('Previous preview frame')}
                onClick={() => seek(frame - 1)}
              >
                <SkipBack size={18} />
              </button>
              <button
                type="button"
                disabled={frame >= bounds.end}
                aria-label={t('Next preview frame')}
                onClick={() => seek(frame + 1)}
              >
                <SkipForward size={18} />
              </button>
              {focus ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDetail((v) => !v)}
                    aria-label={t(detail ? 'Full view' : 'Zoom ball')}
                    title={t(detail ? 'Full view' : 'Zoom ball')}
                  >
                    {detail ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
                  </button>
                  <button
                    type="button"
                    disabled={selection.frame < bounds.start || selection.frame > bounds.end}
                    onClick={() => {
                      reset();
                      setDraft(undefined);
                      seek(selection.frame);
                    }}
                    aria-label={t('Restore original mark')}
                    title={t('Restore original mark')}
                  >
                    <Crosshair size={16} />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={
                    !frameOnly &&
                    (clip.contact === null || clip.contact < bounds.start || clip.contact > bounds.end)
                  }
                  onClick={() => seek(frameOnly && anchor === 'second' ? setup.bounce!.frame : clip.contact!)}
                >
                  <Crosshair size={16} />
                  {t(frameOnly && anchor === 'second' ? 'Bounce frame' : 'Contact frame')}
                </button>
              )}
            </div>
          )}
          <output>
            {streak && <strong className="serve-streak-lock">{t('Frame locked')}</strong>}
            {t('Frame {frame} / {total}', {
              frame: frame + 1,
              total: clip.index!.timestamps.length
            })}
            <span>{formatTime(clip.index!.timestamps[frame])}</span>
          </output>
        </div>
        {!locked ? (
          <div className={mirrored ? 'is-mirrored' : undefined}>
            <ClipTimeline clip={reviewClip} frame={frame} onFrame={seek} bounds={bounds} />
          </div>
        ) : null}
        <div className="serve-marking-seek-status" role={picture.error ? 'alert' : 'status'}>
          {picture.width > 0 && !picture.ready && (waiting || picture.error)
            ? t(picture.error || 'Seeking frame…')
            : line && picture.ready
              ? unfinished
                ? t('Set the second endpoint or clear the line.')
                : court.suggestions.length
                  ? t('Check the dashed line before saving.')
                  : court.mark
                    ? t('Check endpoints before saving.')
                    : t('Draw manually')
              : review && picture.ready
                ? t(
                    draft?.offsetSeconds !== undefined
                      ? 'Suggested · check the frame and ball centre.'
                      : draft
                        ? 'Adjusted'
                        : 'Tap the ball centre on this frame.'
                  )
                : ''}
          {picture.error ? (
            <button type="button" onClick={picture.retry}>
              {t('Try again')}
            </button>
          ) : null}
        </div>
      </div>
      <footer>
        <div id={hintId}>
          <p>{t(instruction)}</p>
          {frameOnly ? (
            frameIssue ? (
              <small className="serve-marking-warning" role="alert">
                {t(frameIssue)}
              </small>
            ) : discarded ? (
              <small className="serve-marking-warning" role="alert">
                {t(
                  'Saving removes lines from other frames in this mapping. The other mapping stays unchanged.'
                )}
              </small>
            ) : null
          ) : review ? (
            review.options
          ) : line ? (
            <small>{t('Clear canvas to start over. Cancel keeps saved marks.')}</small>
          ) : (
            <small>
              {t('Release to set, or hold still for 5 seconds. Lift before placing another point.')}{' '}
              {t(
                selection.kind === 'contact'
                  ? 'Saving also sets this clip’s contact frame.'
                  : locked
                    ? 'Save when the mark is ready.'
                    : 'Use the timeline to choose a clear frame. Save when the mark is ready.'
              )}
            </small>
          )}
        </div>
        <div className="serve-marking-actions">
          {review?.onBack && (
            <button
              type="button"
              onClick={() => review.onBack?.(canSave && draft ? { ...draft, lens } : undefined)}
            >
              {t('Back')}
            </button>
          )}
          {line ? (
            <button
              type="button"
              onClick={() => {
                court.clear();
                restartGesture();
              }}
            >
              <Eraser size={16} />
              {t('Clear canvas')}
            </button>
          ) : !frameOnly && !review ? (
            <button type="button" onClick={reset} aria-label={t('Redraw measurement')}>
              <RotateCcw size={16} />
              {t('Redraw')}
            </button>
          ) : null}
          <button type="button" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button
            type="button"
            className="serve-marking-save"
            disabled={!canSave}
            onClick={() => {
              if (!canSave) return;
              const empty = { frame, points: [], radius: 0, pixelFloor: 1 };
              if (line) onSave({ ...court.mark!, radius: 0, lens });
              else onSave({ ...(frameOnly ? empty : draft!), lens });
            }}
          >
            {t(
              review
                ? selection.kind === 'contact'
                  ? 'Review bounce'
                  : 'Save serve'
                : frameOnly
                  ? discarded
                    ? 'Change frame and clear lines'
                    : 'Use this frame'
                  : 'Save measurement'
            )}
          </button>
        </div>
      </footer>
    </dialog>,
    document.body
  );
}
