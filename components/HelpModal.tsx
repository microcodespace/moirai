'use client';

import { useEffect, useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { RELATIONSHIPS, RELATIONSHIP_TYPES } from '@/lib/graph';
import { TOKENS } from '@/lib/design-tokens';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  onResetLocalData: () => void;
}

const SHORTCUTS = [
  { keys: '/ or Ctrl+K', action: 'Focus global technology search' },
  { keys: 'Arrow keys / Enter', action: 'Navigate and select search results' },
  { keys: 'V', action: 'Switch between Atlas (2D) and Spatial (3D) views' },
  { keys: 'E', action: 'Enter or exit focused exploration mode' },
  { keys: 'Shift + Click', action: 'Set target node to trace shortest path' },
  { keys: 'F', action: 'Fit graph (Atlas) or frame selected node (Spatial)' },
  { keys: 'R', action: 'Reset viewport/camera and restore all domains' },
  { keys: 'Esc', action: 'Close dialog, menu, drawer, exit focus mode, or clear selection' },
  { keys: '?', action: 'Open or close this help guide' },
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function HelpModal({ open, onClose, onResetLocalData }: HelpModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !dialogRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      // Restore keyboard focus to the triggering element on close
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: TOKENS.motion.panelMs / 1000, ease: TOKENS.motion.ease }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="moirai-help-title"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, scale: 0.985, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.985, y: 4 }}
            transition={{ duration: TOKENS.motion.panelMs / 1000, ease: TOKENS.motion.ease }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[86vh] flex flex-col bg-[#101318] border border-[#2c3544] rounded-[2px] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232a35] instrument-chrome shrink-0">
              <div>
                <h2
                  id="moirai-help-title"
                  className="font-display text-[16px] font-semibold tracking-[0.03em] text-[#f0f3f7]"
                >
                  MOIRAI Guide & Reference
                </h2>
                <p className="text-[11.5px] text-[#8893a3]">
                  Local-first open-source technology atlas · MIT License
                </p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center text-[#949ead] hover:text-[#e6eaf0] hover:bg-[#1a2029] rounded-[2px] transition-colors duration-120 cursor-pointer"
                aria-label="Close help dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto panel-scroll px-5 py-4 space-y-6">
              {/* Keyboard shortcuts */}
              <section>
                <h3 className="text-[12px] font-medium text-[#b0b9c6] mb-2.5">
                  Keyboard & pointer controls
                </h3>
                <div className="border-t border-[#1e242e] divide-y divide-[#1a2029]">
                  {SHORTCUTS.map((item) => (
                    <div
                      key={item.keys}
                      className="flex items-center justify-between gap-4 py-2 text-[12px]"
                    >
                      <span className="text-[#c7cfd9]">{item.action}</span>
                      <kbd className="px-2 py-0.5 font-mono text-[10.5px] text-[#e6eaf0] bg-[#161b23] border border-[#28303e] rounded-[2px] whitespace-nowrap shrink-0">
                        {item.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>

              {/* Relationship legend */}
              <section>
                <h3 className="text-[12px] font-medium text-[#b0b9c6] mb-2.5">
                  Relationship taxonomy
                </h3>
                <p className="text-[11.5px] text-[#8893a3] mb-3 leading-relaxed">
                  Every edge represents a specific directed relationship rather than a generic
                  dependency. Line patterns distinguish categories without relying on color alone.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                  {RELATIONSHIP_TYPES.map((type) => {
                    const meta = RELATIONSHIPS[type];
                    return (
                      <div key={type} className="py-1.5 border-b border-[#191f28]">
                        <div className="flex items-center gap-2 mb-0.5">
                          <svg width="24" height="6" viewBox="0 0 24 6" aria-hidden="true">
                            <line
                              x1="0"
                              y1="3"
                              x2="24"
                              y2="3"
                              stroke={TOKENS.color.textSecondary}
                              strokeWidth="1.5"
                              strokeDasharray={meta.strokeDasharray}
                            />
                          </svg>
                          <span className="font-mono text-[11px] text-[#e6eaf0]">
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8893a3] leading-snug">
                          {meta.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Data & privacy note */}
              <section className="pt-3 border-t border-[#1e242e]">
                <h3 className="text-[12px] font-medium text-[#b0b9c6] mb-1.5">
                  Catalog scope & local storage
                </h3>
                <p className="text-[12px] text-[#8893a3] leading-relaxed mb-3">
                  This catalog is a curated, non-exhaustive map shipped as static JSON. MOIRAI
                  requires no account, API key, or external backend. Only your display preferences
                  and last selected technology are stored in your browser&apos;s local storage.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onResetLocalData();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-[11.5px] font-medium text-[#e6eaf0] bg-[#181e27] hover:bg-[#232b38] border border-[#2c3544] rounded-[2px] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset saved preferences</span>
                </button>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
