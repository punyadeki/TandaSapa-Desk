import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle } from 'lucide-react';

interface InfoTipProps {
  /** What the tip explains, read out by screen readers */
  label: string;
  children: React.ReactNode;
  /** Icon colour — override on dark backgrounds */
  className?: string;
}

const MAX_WIDTH = 260;
const GAP = 8;
const MARGIN = 12;

/**
 * "!" icon that shows a short explanation: on hover with a mouse, on tap on touch screens, on Enter/Space from the
 * keyboard. The popover is portalled to <body> so rounded `overflow-hidden` cards and transformed parents can't clip it.
 */
export const InfoTip: React.FC<InfoTipProps> = ({ label, children, className = 'text-zinc-300 hover:text-zinc-600' }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const hovering = useRef(false);
  const id = useId();

  // Measure after the hidden first render, then place below the icon (or above when there's no room), kept on screen
  useLayoutEffect(() => {
    if (!open || !button.current || !tip.current) {
      setPos(null);
      return;
    }
    const r = button.current.getBoundingClientRect();
    const width = Math.min(MAX_WIDTH, window.innerWidth - MARGIN * 2);
    const height = tip.current.offsetHeight;
    const left = Math.min(Math.max(r.left + r.width / 2 - width / 2, MARGIN), window.innerWidth - width - MARGIN);
    const above = r.bottom + GAP + height > window.innerHeight - MARGIN && r.top - GAP - height > MARGIN;
    setPos({ left, width, top: above ? r.top - GAP - height : r.bottom + GAP });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointerDown = (e: PointerEvent) => {
      if (!button.current?.contains(e.target as Node) && !tip.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`Penjelasan ${label}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onPointerEnter={e => {
          if (e.pointerType !== 'mouse') return;
          hovering.current = true;
          setOpen(true);
        }}
        onPointerLeave={e => {
          if (e.pointerType !== 'mouse') return;
          hovering.current = false;
          setOpen(false);
        }}
        onClick={e => {
          e.preventDefault();
          e.stopPropagation();
          // A click while hovering keeps the tip open instead of toggling it shut
          setOpen(o => hovering.current || !o);
        }}
        onBlur={() => setOpen(false)}
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors ${className}`}
      >
        <AlertCircle className="h-3.5 w-3.5" />
      </button>
      {open &&
        createPortal(
          <div
            ref={tip}
            id={id}
            role="tooltip"
            style={{ position: 'fixed', top: pos?.top ?? 0, left: pos?.left ?? 0, width: pos?.width ?? MAX_WIDTH, visibility: pos ? 'visible' : 'hidden' }}
            className="animate-in z-[90] rounded-xl bg-ink px-3.5 py-2.5 text-left text-xs font-light normal-case leading-relaxed tracking-normal text-white/85 shadow-2xl"
          >
            {children}
          </div>,
          document.body
        )}
    </>
  );
};
