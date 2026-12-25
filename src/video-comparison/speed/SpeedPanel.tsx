import { ScanLine } from 'lucide-react';
import { cameraPoint } from './lens';
import { useId, useState } from 'react';
import { t } from '../../i18n/locale';
import type { ComparisonClip } from '../types';
import {
  COURT_LINES,
  COURT_KEYS,
  type ServeSetup,
  type CourtAnchor,
  type SpeedSelection,
  type MeasurementIssue
} from './types';
import { clipFrameRange } from '../timeline';
import type { SpeedControls } from './useServeEstimate';
import type { ServeCalibration } from './useCourtCalibration';
import { cameraAt, forAnchor, mappingFrame } from './cameraMotion';
import { CourtMappingControls } from './CourtMappingControls';
import { atDepth } from './projective';
import { contactCourtDepth } from './geometry';
import { DataExportButton } from '../dataExport/DataExportButton';
import { markingBounds, withLines } from './marking';
import { courtCoverage, courtRequirement } from './courtCoverage';
import './speed.css';

type NumberKey =
  | 'contactDepth'
  | 'depthError'
  | 'pixelError'
  | 'frameError'
  | 'slowdown'
  | 'drag'
  | 'dragError'
  | 'liftError';
export function SpeedPanel({
  maps,
  active,
  sourceReady,
  clip,
  setup,
  frame,
  width,
  height,
  controls,
  onEdit,
  onSelect,
  onPause
}: {
  maps: ServeCalibration;
  active: boolean;
  sourceReady: boolean;
  clip: ComparisonClip;
  setup: ServeSetup;
  frame: number;
  width: number;
  height: number;
  controls: SpeedControls;
  onEdit: (edit: (setup: ServeSetup) => ServeSetup) => void;
  onSelect: (selection: SpeedSelection) => void;
  onPause: () => void;
}) {
  const [open, setOpen] = useState(false),
    id = useId();
  const { result, busy, error, progress } = controls;
  const range = clip.index ? clipFrameRange({ ...clip, index: clip.index }) : { start: 0, end: 0 };
  const [selected, setSelected] = useState<CourtAnchor>('first');
  const moving = !!setup.motion?.enabled;
  const anchor = moving ? selected : 'first';
  const group = forAnchor(setup, anchor);
  const calibration = maps[anchor];
  const coverage = courtCoverage(group),
    requirement = courtRequirement(group);
  const mappingBusy = maps.first.busy || (moving && maps.second.busy);
  const timing = result?.streakFit;
  const first = maps.first.camera;
  const contactCamera =
    first && (!moving || maps.motion)
      ? cameraAt(first, maps.motion, timing ? -timing.advanceSeconds / timing.nominalFlightSeconds : 0)
      : undefined;
  const issueText = (issue: MeasurementIssue) =>
    t(issue.message, {
      mark: issue.mark ? t(COURT_LINES[issue.mark]) : '',
      error: issue.pixels?.toFixed(1)
    });
  let derivedHeight: number | undefined;
  if (contactCamera && setup.contact?.frame === clip.contact) {
    try {
      derivedHeight = atDepth(
        contactCamera.p,
        cameraPoint(contactCamera, setup.contact!),
        contactCourtDepth(setup)
      )[2];
    } catch {
      /* The estimator reports unsupported geometry. */
    }
  }
  const number = (key: NumberKey, label: string, min: number, max: number, step: number) => (
    <label className="speed-number" key={key}>
      <span>{t(label)}</span>
      <input
        type="number"
        aria-label={t(label)}
        value={Number.isFinite(setup[key]) ? setup[key] : ''}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const value = e.target.valueAsNumber;
          onEdit((s) => ({ ...s, [key]: value }));
        }}
      />
    </label>
  );
  const select = (kind: SpeedSelection['kind']) => {
    const court = kind === 'courtFrame' || kind in COURT_LINES;
    const target =
      court && moving
        ? mappingFrame(setup, anchor)
        : kind === 'contact' || kind === 'streak'
          ? clip.contact
          : kind === 'bounce'
            ? setup.bounce?.frame
            : court
              ? group.lines[kind as keyof typeof COURT_LINES]?.frame
              : frame;
    onSelect({ kind, anchor, frame: target ?? frame });
  };
  const unmarked = COURT_KEYS.find((key) => !group.lines[key]);
  const canEstimate =
    !!contactCamera &&
    !mappingBusy &&
    clip.contact !== null &&
    setup.contact?.frame === clip.contact &&
    !!setup.bounce;
  return (
    <section className="motion-panel speed-panel">
      <div className="motion-section-heading">
        <button
          type="button"
          className="motion-disclosure"
          aria-label={t('Serve speed')}
          aria-expanded={open}
          aria-controls={id}
          disabled={!clip.index || !!clip.error}
          onClick={() => setOpen(!open)}
        >
          {t('Serve speed')}
          <span>{open ? '−' : '+'}</span>
        </button>
        <DataExportButton
          section="serve-speed"
          {...{ active, clip, width, height, setup, result, onPause }}
          calibration={first}
          secondCalibration={moving ? maps.second.camera : undefined}
          cameraMotion={maps.motion}
          issue={
            error ??
            maps.first.error ??
            (moving ? maps.second.error : undefined) ??
            (maps.issue ? { message: maps.issue } : undefined)
          }
          disabled={!sourceReady || busy || mappingBusy || !!clip.error}
        />
      </div>
      {open ? (
        <div id={id} className="motion-panel-body">
          <>
            <p className="motion-help">
              {t('Estimate launch speed from court geometry and the time from contact to first bounce.')}
            </p>
            <fieldset>
              <legend>{t('1. Mark the ball')}</legend>
              <p className="motion-help">
                {t(
                  'Open a ball marker to review the clip full screen and choose its frame. Mark the ball centre, not its shadow. Use the first ground impact after contact, with no earlier bounce or net touch.'
                )}
              </p>
              <div className="speed-court-actions">
                <button type="button" aria-haspopup="dialog" onClick={() => select('contact')}>
                  {t('Contact ball position')}
                  {clip.contact !== null
                    ? ` · ${clip.contact + 1}${setup.contact?.frame === clip.contact ? ' ✓' : ''}`
                    : ''}
                </button>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  disabled={!markingBounds(clip, setup, 'bounce')}
                  onClick={() => select('bounce')}
                >
                  {t('First bounce ball position')}
                  {setup.bounce ? ` · ${setup.bounce.frame + 1} ✓` : ''}
                </button>
              </div>
              <div className="speed-streak">
                <button
                  type="button"
                  disabled={!markingBounds(clip, setup, 'streak')}
                  aria-haspopup="dialog"
                  onClick={() => select('streak')}
                >
                  {t('Mark streak end · optional')}
                  {setup.streak && setup.streak.frame === clip.contact ? ' ✓' : ''}
                </button>
                {setup.streak ? (
                  <button
                    type="button"
                    aria-label={t('Remove streak end')}
                    onClick={() => onEdit((s) => ({ ...s, streak: undefined }))}
                  >
                    ×
                  </button>
                ) : null}
              </div>
              <p className="motion-help">
                {t(
                  'If the ball streaks away from the racket, mark its last visible centre in the contact frame. The frame interval limits the time estimate. Leave blank if unsure.'
                )}
              </p>
              {clip.contact === null ? (
                <p className="motion-help">{t('Mark contact first; saving also sets the contact frame.')}</p>
              ) : null}
              {setup.contact && setup.contact.frame !== clip.contact ? (
                <p role="status">{t('Contact changed. Mark the ball again on the new contact frame.')}</p>
              ) : null}
              {setup.bounce ? (
                <button type="button" aria-haspopup="dialog" onClick={() => select('bounce')}>
                  {t('Review bounce: frame {frame}', {
                    frame: setup.bounce.frame + 1
                  })}
                </button>
              ) : null}
              <button
                type="button"
                aria-haspopup="dialog"
                disabled={!markingBounds(clip, setup, 'flight') || setup.flight.length >= 24}
                onClick={() => select('flight')}
              >
                {t('Add flight correction at this frame')}
              </button>
              <p className="motion-help">
                {t(
                  'Intermediate ball points fit the flight curvature while preserving contact, bounce and court marks. Add clear points across the flight; obvious outliers are reported.'
                )}
              </p>
              <div className="speed-checks">
                {setup.flight.map((mark) => (
                  <span key={mark.frame}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => onSelect({ kind: 'flight', frame: mark.frame })}
                    >
                      {t('Frame {frame}', { frame: mark.frame + 1 })}
                    </button>
                    <button
                      type="button"
                      aria-label={t('Remove flight correction at frame {frame}', { frame: mark.frame + 1 })}
                      onClick={() =>
                        onEdit((s) => ({
                          ...s,
                          flight: s.flight.filter((p) => p.frame !== mark.frame)
                        }))
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>{t('2. Map the court')}</legend>
              <CourtMappingControls
                setup={setup}
                clip={clip}
                maps={maps}
                anchor={anchor}
                onSwitch={setSelected}
                onEdit={onEdit}
                chooseFrame={() => select('courtFrame')}
              />
              <button
                className="speed-detect-court"
                type="button"
                aria-haspopup="dialog"
                disabled={!unmarked || !markingBounds(clip, setup, unmarked, anchor)}
                onClick={() =>
                  unmarked &&
                  onSelect({
                    kind: unmarked,
                    allLines: true,
                    anchor,
                    frame: moving ? (mappingFrame(setup, anchor) ?? frame) : frame
                  })
                }
              >
                <ScanLine size={17} />
                {t('Detect court lines')}
              </button>
              <p className="motion-help">
                {t(
                  'Reduced minimum: the complete near centre service line, the far baseline, one other baseline or service line, and the net-centre vertical. Baselines and service lines may use half or full width. Extra lines and side supports improve calibration.'
                )}
              </p>
              <label>
                {t('Net supports')}
                <select
                  value={setup.netSupports}
                  onChange={(e) =>
                    onEdit((s) => ({
                      ...s,
                      netSupports: e.target.value as ServeSetup['netSupports']
                    }))
                  }
                >
                  <option value="doubles">{t('Doubles posts · 12.798 m apart')}</option>
                  <option value="singles">{t('Singles sticks · 10.058 m apart')}</option>
                </select>
              </label>
              <p className="motion-help">
                {t(
                  'Mark the centre strap (0.914 m) and at least one side support (1.07 m), from top to ground. A second side support improves the fit. Follow the visible post or strap; either side can be A or B.'
                )}
              </p>
              <div className="speed-court-marks">
                {COURT_KEYS.map((kind) => {
                  const mark = group.lines[kind],
                    outside = mark && (mark.frame < range.start || mark.frame > range.end);
                  const half = calibration.camera?.mapping?.halves[kind as 'near' | 'nearService'];
                  const shownHalf = clip.mirrored
                    ? half === 'left'
                      ? 'right'
                      : half === 'right'
                        ? 'left'
                        : undefined
                    : half;
                  return (
                    <div
                      key={kind}
                      className={
                        calibration.camera?.quality === 'review' && calibration.camera.worstMark === kind
                          ? 'needs-review'
                          : ''
                      }
                    >
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        disabled={!markingBounds(clip, setup, kind, anchor)}
                        onClick={() => select(kind)}
                        aria-label={t(COURT_LINES[kind])}
                      >
                        {mark ? '✓ ' : ''}
                        {t(COURT_LINES[kind])}
                      </button>
                      {mark ? (
                        <button
                          type="button"
                          className="speed-mark-frame"
                          aria-label={t('Review {mark}, frame {frame}', {
                            mark: t(COURT_LINES[kind]),
                            frame: mark.frame + 1
                          })}
                          aria-haspopup="dialog"
                          title={
                            outside
                              ? t(
                                  'This court mark is outside the excerpt and still contributes to calibration.'
                                )
                              : undefined
                          }
                          disabled={!markingBounds(clip, setup, kind, anchor)}
                          onClick={() => onSelect({ kind, anchor, frame: mark.frame })}
                        >
                          {t('Frame {frame}', { frame: mark.frame + 1 })}
                        </button>
                      ) : null}
                      {mark ? (
                        <button
                          type="button"
                          className="speed-remove-mark"
                          aria-label={t('Remove {mark}', {
                            mark: t(COURT_LINES[kind])
                          })}
                          onClick={() =>
                            onEdit((previous) => {
                              const lines = { ...forAnchor(previous, anchor).lines };
                              delete lines[kind];
                              return withLines(previous, anchor, lines);
                            })
                          }
                        >
                          ×
                        </button>
                      ) : null}
                      {mark?.span === 'half' ? (
                        <small className="speed-span-status">
                          {t(
                            shownHalf === 'left'
                              ? 'Detected: left half'
                              : shownHalf === 'right'
                                ? 'Detected: right half'
                                : 'Half width · waiting for reference lines'
                          )}
                        </small>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {Object.keys(group.lines).length ? (
                <button type="button" onClick={() => onEdit((s) => withLines(s, anchor, {}))}>
                  {t('Reset court marks')}
                </button>
              ) : null}
              <p className="motion-help" role="status">
                {t('Court lines: {ground}/5 · Net lines: {net}/3', {
                  ground: coverage.groundLines,
                  net: coverage.netLines
                })}
                {requirement ? ` · ${t(requirement)}` : ''}
              </p>
              {calibration.busy ? (
                <p className="motion-help" role="status">
                  {t('Fitting court and net geometry…')}
                </p>
              ) : null}
              {calibration.error ? (
                <p className="speed-error" role="alert">
                  {issueText(calibration.error)}
                </p>
              ) : null}
              {calibration.camera ? (
                <div className="speed-calibration" role="status">
                  {calibration.camera.reduced ? (
                    <p className="motion-help">
                      {t(
                        'Reduced mapping assumes square pixels and an optical centre near the image centre. Cropped views can violate this assumption. Speed uncertainty includes optical-centre variation; add full-width lines and a side-support vertical for stronger calibration.'
                      )}
                    </p>
                  ) : null}
                  <span>
                    {t('Court fit: {error} px RMS', {
                      error: calibration.camera.rms.toFixed(1)
                    })}
                  </span>
                  {!calibration.camera.reduced &&
                  (coverage.halfLines > 0 || coverage.netLines < 3 || !group.lines.near) ? (
                    <p className="motion-help">
                      {t('Partial mapping. Add other visible lines to reduce sensitivity to marking errors.')}
                    </p>
                  ) : null}
                  {calibration.camera.quality === 'review' ? (
                    <p className="motion-help">
                      {t(
                        'Review {mark}: {error} px mismatch. You can estimate; this mismatch increases the uncertainty range.',
                        {
                          mark: t(COURT_LINES[calibration.camera.worstMark]),
                          error: calibration.camera.checkError.toFixed(1)
                        }
                      )}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <label>
                {t('Serving baseline')}
                <select
                  value={setup.servingEnd}
                  onChange={(e) =>
                    onEdit((s) => ({
                      ...s,
                      servingEnd: e.target.value as ServeSetup['servingEnd']
                    }))
                  }
                >
                  <option value="near">{t('Near baseline')}</option>
                  <option value="far">{t('Far baseline')}</option>
                </select>
              </label>
              {number('contactDepth', 'Contact depth inside baseline (m)', -1, 3, 0.1)}
              {number('depthError', 'Contact-depth uncertainty ± (m)', 0, 1.5, 0.1)}
              <p className="motion-help">
                {t(
                  'The default assumes contact 0.5 m inside the serving baseline. Height is derived from the marked ball and court geometry. Adjust depth if needed; negative values are behind the baseline.'
                )}
              </p>
              <div className="speed-derived-height">
                <span>{t('Estimated contact height')}</span>
                <output aria-label={t('Estimated contact height')}>
                  {derivedHeight !== undefined && derivedHeight >= 0.3 && derivedHeight <= 5.5
                    ? `≈ ${derivedHeight.toFixed(2)} m`
                    : '—'}
                </output>
              </div>
              {!setup.contact || setup.contact.frame !== clip.contact ? (
                <p className="motion-help">{t('Mark the contact ball position to derive its height.')}</p>
              ) : derivedHeight !== undefined && (derivedHeight < 0.3 || derivedHeight > 5.5) ? (
                <p className="motion-help">
                  {t(
                    'The derived contact height is implausible. Check the ball mark, serving end and contact depth.'
                  )}
                </p>
              ) : null}
            </fieldset>
            <fieldset>
              <legend>{t('3. Recording time')}</legend>
              {number('slowdown', 'Recording slowdown factor', 1, 16, 0.1)}
              <p className="motion-help">
                {t(
                  'Use 1 for real-time recordings, or 4 for footage recorded to play four times slower. Card and global playback speeds do not change this measurement.'
                )}
              </p>
              <details>
                <summary>{t('Measurement uncertainty and aerodynamics')}</summary>
                <div className="speed-assumptions">
                  {number('pixelError', 'Mark uncertainty ± (source pixels)', 0.25, 30, 0.25)}
                  <p className="motion-help">
                    {t(
                      'Mark uncertainty includes at least one screen pixel at the marking scale. Increase it for blur or imprecise marks. Arrow keys adjust by one source pixel; Shift moves ten.'
                    )}
                  </p>
                  {number('frameError', 'Timing uncertainty ± (frames per endpoint)', 0.5, 3, 0.5)}
                  {number('drag', 'Quadratic drag (1/m)', 0, 0.06, 0.001)}
                  {number('dragError', 'Drag uncertainty ± (1/m)', 0, 0.03, 0.001)}
                  {number('liftError', 'Lift sensitivity ± (1/m)', 0, 0.02, 0.001)}
                  <p className="motion-help">
                    {t(
                      'The model uses gravity and quadratic drag. Intermediate points fit effective upward or downward lift in the contact-to-bounce vertical plane; without them it uses zero lift. It assumes no sidespin or wind. The range varies timing, marks, contact depth, drag and lift; it is a sensitivity envelope, not a statistical confidence interval.'
                    )}
                  </p>
                </div>
              </details>
            </fieldset>
            <fieldset className="speed-overlay-options">
              <legend>{t('Measurement overlays')}</legend>
              <label>
                <input
                  type="checkbox"
                  checked={setup.showCourtOverlay}
                  onChange={(e) =>
                    onEdit((s) => ({
                      ...s,
                      showCourtOverlay: e.target.checked
                    }))
                  }
                />
                {t('Court lines')}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={setup.showBallOverlay}
                  onChange={(e) => onEdit((s) => ({ ...s, showBallOverlay: e.target.checked }))}
                />
                {t('Ball positions and trajectory')}
              </label>
            </fieldset>
            <p className="motion-help">
              {t(
                'Cyan: court marks. White: observed ball positions. Dashed yellow: reconstructed flight, not an observed track.'
              )}
            </p>
            <button
              type="button"
              className="speed-estimate"
              disabled={busy || !canEstimate}
              onClick={() => {
                onPause();
                controls.run();
              }}
            >
              {t('Estimate serve speed')}
            </button>
            {busy ? (
              <div className="motion-status" role="status">
                <span>{t('Checking measurement sensitivity…')}</span>
                <progress max={1} value={progress ?? 0} />
                <button type="button" onClick={controls.cancel}>
                  {t('Cancel')}
                </button>
              </div>
            ) : null}
            {error ? (
              <p className="speed-error" role="alert">
                {issueText(error)}
              </p>
            ) : null}
            {result ? (
              <div className="speed-result" role="status">
                <span>{t('Estimated launch speed')}</span>
                <strong>≈ {Math.round(result.launchKph)} km/h</strong>
                <span>
                  {t('Sensitivity range: {low}–{high} km/h', {
                    low: Math.floor(result.rangeKph[0]),
                    high: Math.ceil(result.rangeKph[1])
                  })}
                </span>
                <dl>
                  <dt>{t('Horizontal mean speed')}</dt>
                  <dd>{result.horizontalMeanKph.toFixed(1)} km/h</dd>
                  <dt>{t('Physical flight time')}</dt>
                  <dd>{result.flightSeconds.toFixed(3)} s</dd>
                  {result.motion ? (
                    <>
                      <dt>{t('Court shift (RMS)')}</dt>
                      <dd>{result.motion.driftPixels.toFixed(1)} px</dd>
                    </>
                  ) : null}
                  {timing?.status === 'used' ? (
                    <>
                      <dt>{t('Streak travel / frame')}</dt>
                      <dd>
                        {(timing.travelSeconds! * 1000).toFixed(1)} /{' '}
                        {(timing.frameSeconds * 1000).toFixed(1)} ms
                      </dd>
                      <dt>{t('Flight time correction')}</dt>
                      <dd>
                        {timing.advanceSeconds > 0 ? '+' : ''}
                        {(timing.advanceSeconds * 1000).toFixed(1)} ms
                      </dd>
                    </>
                  ) : null}
                  <dt>{t('Horizontal travel')}</dt>
                  <dd>{result.distance.toFixed(2)} m</dd>
                  <dt>{t('Model net clearance')}</dt>
                  <dd>{result.netClearance.toFixed(2)} m</dd>
                  <dt>{t('Estimated contact height')}</dt>
                  <dd>{result.contact3D[2].toFixed(2)} m</dd>
                  <dt>{t('Height sensitivity range')}</dt>
                  <dd>
                    {result.contactHeightRange[0].toFixed(2)}–{result.contactHeightRange[1].toFixed(2)} m
                  </dd>
                  <dt>{t('Court fit error (maximum)')}</dt>
                  <dd>
                    {Math.max(result.camera.checkError, result.motion?.second.checkError ?? 0).toFixed(1)} px
                  </dd>
                  <dt>{t('Flight fit error (RMS)')}</dt>
                  <dd>
                    {result.flightRms === null
                      ? t('No flight points')
                      : `${result.flightRms.toFixed(1)} px · ${result.flightFit?.observations.filter((o) => o.used).length ?? result.checkedPoints}`}
                  </dd>
                </dl>
                {timing ? (
                  <p className={timing.status === 'used' ? 'motion-help' : 'motion-help speed-warning'}>
                    {t(
                      timing.status === 'used'
                        ? 'Timing uses the outgoing streak within one frame. Actual exposure is unknown, so the full timing uncertainty is retained.'
                        : timing.status === 'too-short'
                          ? 'Streak ignored. The two marks are too close to distinguish.'
                          : 'Streak ignored. Check the direction and distance from the racket within one frame.'
                    )}
                  </p>
                ) : null}
                {result.motion?.withinMarkError ? (
                  <p className="motion-help">
                    {t(
                      'The shift between reference frames is within marking uncertainty. Compare with Fixed camera before interpreting it as movement.'
                    )}
                  </p>
                ) : null}
                {result.flightFit?.method === 'flight-points' ? (
                  <p className="motion-help">
                    {t('Curvature fitted from {count} ball point(s).', {
                      count: result.flightFit.observations.filter((o) => o.used).length
                    })}
                  </p>
                ) : null}
                {result.flightFit?.observations.some((o) => !o.used) ? (
                  <p className="motion-help speed-warning" role="status">
                    {t('Excluded inconsistent points at frame(s): {frames}. Review these marks.', {
                      frames: result.flightFit.observations
                        .filter((o) => !o.used)
                        .map((o) => o.frame + 1)
                        .join(', ')
                    })}
                  </p>
                ) : null}
                {!result.checkedPoints ? (
                  <p className="motion-help">
                    {t(
                      'Endpoint-only estimate. Add intermediate ball points to fit curvature, especially for kick serves.'
                    )}
                  </p>
                ) : null}
                {result.collisionVariants ? (
                  <p className="motion-help">
                    {t(
                      'Some uncertainty scenarios hit the net. Review contact depth, timing and marks before relying on this estimate.'
                    )}
                  </p>
                ) : null}
                <p className="motion-help">
                  {t(
                    'A model estimate, not a radar measurement. Lens distortion, spin, wind, camera movement and labeling errors can add uncertainty beyond this range.'
                  )}
                </p>
              </div>
            ) : null}
          </>
        </div>
      ) : null}
    </section>
  );
}
