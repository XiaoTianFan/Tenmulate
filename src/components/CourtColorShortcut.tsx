import { Palette } from 'lucide-react';
import { useState, type ComponentProps, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n/locale';
import { HardCourtControls } from './HardCourtControls';
import { Modal } from './Modal';

/** The inspector sits below the scene on compact displays. Keep the same
 * controls available beside the preview with no second WebGL context. */
export function CourtColorShortcut({
  scene,
  environment,
  onChange
}: ComponentProps<typeof HardCourtControls> & { scene: RefObject<HTMLElement | null> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="court-color-shortcut"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          scene.current?.scrollIntoView({ block: 'start', inline: 'nearest' });
          setOpen(true);
        }}
      >
        <Palette size={16} aria-hidden="true" /> {t('Court colors')}
      </button>
      {open &&
        createPortal(
          <Modal title={t('Hard court colors')} onClose={() => setOpen(false)}>
            <div className="court-color-popover">
              <HardCourtControls environment={environment} onChange={onChange} compact />
            </div>
          </Modal>,
          document.body
        )}
    </>
  );
}
