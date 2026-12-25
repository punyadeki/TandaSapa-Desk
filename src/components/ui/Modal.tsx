import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  accent?: string;
  eyebrow?: string;
  description?: React.ReactNode;
  /** Extra controls rendered in the header next to the close button */
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

function useOverlayBehaviour(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
}

const Header: React.FC<Pick<OverlayProps, 'title' | 'accent' | 'eyebrow' | 'description' | 'headerActions' | 'onClose'>> = ({
  title,
  accent,
  eyebrow,
  description,
  headerActions,
  onClose
}) => (
  <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-6 py-5">
    <div className="min-w-0">
      {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
      {title && (
        <h2 className="font-serif text-2xl font-normal leading-tight text-zinc-900">
          {title}
          {accent && <span className="italic text-zinc-400"> {accent}</span>}
        </h2>
      )}
      {description && <div className="mt-1 text-xs text-zinc-500">{description}</div>}
    </div>
    <div className="flex shrink-0 items-center gap-2">
      {headerActions}
      <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-full p-2 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900">
        <X className="h-5 w-5" />
      </button>
    </div>
  </div>
);

/** Centered dialog for short forms and confirmations */
export const Modal: React.FC<OverlayProps & { size?: 'sm' | 'md' | 'lg'; layer?: 'base' | 'top' }> = ({ open, onClose, size = 'md', layer = 'base', footer, children, ...header }) => {
  useOverlayBehaviour(open, onClose);
  const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }[size];
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={`fixed inset-0 ${layer === 'top' ? 'z-[70]' : 'z-[60]'} flex items-end justify-center p-0 sm:items-center sm:p-4`}>
          <motion.div className="absolute inset-0 bg-zinc-900/40 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className={`relative flex max-h-[92vh] w-full ${width} flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl`}
          >
            <Header onClose={onClose} {...header} />
            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <div className="flex items-center justify-end gap-2 border-t border-zinc-100 bg-canvas/60 px-6 py-4">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

/** Full-height side panel for rich editors */
export const Drawer: React.FC<OverlayProps & { width?: string }> = ({ open, onClose, width = 'max-w-5xl', footer, children, ...header }) => {
  useOverlayBehaviour(open, onClose);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex justify-end">
          <motion.div className="absolute inset-0 bg-zinc-900/40 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 36 }}
            className={`relative flex h-full w-full ${width} flex-col bg-canvas shadow-2xl`}
          >
            <div className="bg-white">
              <Header onClose={onClose} {...header} />
            </div>
            <div className="flex-1 overflow-y-auto">{children}</div>
            {footer && <div className="flex items-center gap-2 border-t border-zinc-200 bg-white px-6 py-4">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
