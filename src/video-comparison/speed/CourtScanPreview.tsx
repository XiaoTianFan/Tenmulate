import { useEffect, useRef } from 'react';
import { t } from '../../i18n/locale';
import { normalizeCrop } from '../crop';
import type { ComparisonClip } from '../types';
import type { CourtLines, ServeSetup } from './types';
import { markingToSurface } from './marking';
import { useCourtScan } from './useCourtScan';
import { useMarkingPreview } from './useMarkingPreview';

/** A read-only overview in the panel. Only a single row can open a gesture
 * surface. Retain the picture that was actually scanned if playback moves. */
export function CourtScanPreview({
  clip,
  setup,
  frame,
  lines,
  scanned,
  onFound,
  onAccept,
  onClose
}: {
  clip: ComparisonClip;
  setup: ServeSetup;
  frame: number;
  lines: CourtLines;
  scanned?: boolean;
  onFound: (lines: CourtLines) => void;
  onAccept: () => void;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const lens = setup.lens ?? 0,
    crop = normalizeCrop(clip.crop);
  const { width, height, ready, error } = useMarkingPreview(
    clip.file,
    clip.index!,
    frame,
    canvas,
    lens,
    true
  );
  const scan = useCourtScan(canvas, ready && !scanned, frame, lens, crop, width, height);
  useEffect(() => {
    if (scan) onFound(scan.lines);
  }, [scan, onFound]);
  const count = Object.keys(lines).length;
  return (
    <div className="speed-scan-preview">
      <div
        className="speed-scan-image"
        style={{
          aspectRatio: width && height ? String((width * crop.width) / (height * crop.height)) : '16/9'
        }}
      >
        <canvas
          ref={canvas}
          aria-label={t('Court detection preview')}
          style={{
            width: `${100 / crop.width}%`,
            height: `${100 / crop.height}%`,
            left: `${(-100 * crop.x) / crop.width}%`,
            top: `${(-100 * crop.y) / crop.height}%`,
            transform: clip.mirrored ? 'scaleX(-1)' : undefined,
            transformOrigin: `${(crop.x + crop.width / 2) * 100}% 50%`
          }}
        />
        {ready && (
          <svg aria-hidden="true">
            {Object.entries(lines).map(([key, mark]) => {
              const [a, b] = mark.points.map((p) =>
                markingToSurface(p, crop, !!clip.mirrored, lens, width, height)
              );
              return (
                <line
                  key={key}
                  x1={`${a.x * 100}%`}
                  y1={`${a.y * 100}%`}
                  x2={`${b.x * 100}%`}
                  y2={`${b.y * 100}%`}
                />
              );
            })}
          </svg>
        )}
      </div>
      <p role="status" className="motion-help">
        {t('Frame {frame}', { frame: frame + 1 })} ·{' '}
        {error || scan?.failed
          ? t('Detection unavailable. Draw manually or try again.')
          : !scan && !scanned
            ? t('Detecting court lines…')
            : count
              ? t('Review dashed lines. Select a line below to adjust it.')
              : t('No new lines to add. Choose another frame or draw manually.')}
      </p>
      <div className="speed-court-actions">
        <button type="button" onClick={onClose}>
          {t('Dismiss')}
        </button>
        <button
          type="button"
          className="speed-estimate"
          disabled={!ready || (!scan && !scanned) || !count}
          onClick={onAccept}
        >
          {t('Save lines ({count})', { count })}
        </button>
      </div>
    </div>
  );
}
