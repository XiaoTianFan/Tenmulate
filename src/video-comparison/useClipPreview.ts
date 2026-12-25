import { LinkedScrub } from './scrub';
import { useLayoutEffect, useMemo, type RefObject } from 'react';
import { REVIEW_PIXELS } from './mediaResources';
import type { FrameIndex } from './timeline';
import { useReviewPreview } from './useReviewPreview';

export function useClipPreview(
  file: File,
  index: FrameIndex | undefined,
  frame: number,
  active: boolean,
  canvas: RefObject<HTMLCanvasElement | null>,
  onPresented: (frame: number) => void,
  id: string,
  link?: LinkedScrub
) {
  // Use the same latest-target policy for an independent card as for a pair.
  const solo = useMemo(() => new LinkedScrub(), [file, index, id]);
  const picture = useReviewPreview(file, index, frame, active, canvas, {
    pixels: REVIEW_PIXELS, onPresented, id, link: link ?? solo
  });
  useLayoutEffect(() => {
    solo.move(active && index && !link ? [{ id, frame }] : []);
  }, [solo, id, active, index, link, frame]);
  return picture;
}
