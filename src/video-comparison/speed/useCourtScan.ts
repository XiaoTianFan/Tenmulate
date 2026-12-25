import { useEffect, useState, type RefObject } from 'react';
import type { CropRect } from '../crop';
import { reviewableCourtLines } from './courtDrafts';
import type { CourtSuggestions } from './courtDetection';
import type { CourtLines } from './types';

type Scan = { key: string; lines: CourtLines; failed?: boolean };

/** Debounce scrubbing, then scan the already rendered frame in an independently
 * cancellable instance of the serve worker. No second decoder or video upload. */
export function useCourtScan(
  canvas: RefObject<HTMLCanvasElement | null>,
  enabled: boolean,
  frame: number,
  lens: number,
  crop: CropRect,
  width: number,
  height: number,
  attempt: number
) {
  const key = [frame, lens, width, height, crop.x, crop.y, crop.width, crop.height, attempt].join('/');
  const [state, setState] = useState<Scan>();
  useEffect(() => {
    if (!enabled || !width || !height) return;
    let worker: Worker | undefined,
      live = true;
    let timer: number;
    const stop = () => {
      live = false;
      window.clearTimeout(timer);
      worker?.terminate();
    };
    const fail = () => {
      if (live) setState({ key, lines: {}, failed: true });
      stop();
    };
    const start = (retries: number) => {
      const image = canvas.current;
      if (!image || image.dataset.frame !== String(frame)) return fail();
      if (image.dataset.quality !== 'detail' && retries > 0) {
        timer = window.setTimeout(() => start(retries - 1), 80);
        return;
      }
      try {
        const small = document.createElement('canvas');
        const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
        small.width = Math.max(1, Math.round(image.width * scale));
        small.height = Math.max(1, Math.round(image.height * scale));
        const ctx = small.getContext('2d', { alpha: false });
        if (!ctx) return fail();
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, 0, small.width, small.height);
        const data = ctx.getImageData(0, 0, small.width, small.height);
        const floor = Math.ceil(2 * Math.max(width / small.width, height / small.height));
        worker = new Worker(new URL('./speed.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }: MessageEvent<{ lines?: CourtSuggestions }>) => {
          if (!live) return;
          if (!data.lines) return fail();
          const lines = reviewableCourtLines(data.lines, frame, crop, lens, width, height, floor);
          setState({ key, lines });
          stop();
        };
        worker.onerror = fail;
        worker.onmessageerror = fail;
        timer = window.setTimeout(fail, 10000);
        worker.postMessage({ kind: 'detectCourt', input: data }, [data.data.buffer]);
      } catch {
        fail();
      }
    };
    timer = window.setTimeout(() => start(8), 160);
    return stop;
  }, [canvas, enabled, key, frame, lens, width, height, crop.x, crop.y, crop.width, crop.height]);
  return enabled && state?.key === key ? state : undefined;
}
