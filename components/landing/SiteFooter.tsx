'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  clearAllLocalHistory,
  loadHomeSettings,
  saveHomeSettings,
  type MotionPreference,
  type VisualPreference,
} from '@/lib/home/preferences';
import { applyMotionAttribute } from '../shared/MotionPreferenceSync';
import { MoiraiMark } from '../brand/MoiraiMark';

interface SiteFooterProps {
  motionMode: MotionPreference;
  visualMode: VisualPreference;
  onMotionChange: (next: MotionPreference) => void;
  onVisualChange: (next: VisualPreference) => void;
  onHistoryCleared?: () => void;
}

export function SiteFooter({
  motionMode,
  visualMode,
  onMotionChange,
  onVisualChange,
  onHistoryCleared,
}: SiteFooterProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedNote, setClearedNote] = useState(false);

  const handleMotion = (next: MotionPreference) => {
    const current = loadHomeSettings();
    saveHomeSettings({ ...current, motionMode: next });
    applyMotionAttribute(next);
    onMotionChange(next);
  };

  const handleVisual = (next: VisualPreference) => {
    const current = loadHomeSettings();
    saveHomeSettings({ ...current, visualMode: next });
    onVisualChange(next);
  };

  const handleClear = () => {
    clearAllLocalHistory();
    setConfirmClear(false);
    setClearedNote(true);
    onHistoryCleared?.();
  };

  return (
    <footer className="border-t border-white/[0.08] bg-[#0a0d12]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          {/* Explore */}
          <div>
            <h3 className="text-xs font-semibold text-[#f0f3f7]">Explore</h3>
            <ul className="mt-3 space-y-2 text-[13px] text-[#8893a3]">
              <li>
                <Link href="/atlas" className="hover:text-[#e6eaf0]">
                  Atlas
                </Link>
              </li>
              <li>
                <Link href="/observatory?scenario=browser-to-website&returnTo=/" className="hover:text-[#e6eaf0]">
                  Guided journeys
                </Link>
              </li>
              <li>
                <Link href="/observatory" className="hover:text-[#e6eaf0]">
                  Observatory
                </Link>
              </li>
              <li>
                <Link href="/lab" className="hover:text-[#e6eaf0]">
                  Laboratory
                </Link>
              </li>
              <li>
                <Link href="/stars" className="hover:text-[#e6eaf0]">
                  GitHub Stars
                </Link>
              </li>
            </ul>
          </div>

          {/* Project */}
          <div>
            <h3 className="text-xs font-semibold text-[#f0f3f7]">Project</h3>
            <ul className="mt-3 space-y-2 text-[13px] text-[#8893a3]">
              <li>
                <Link href="/#about" className="hover:text-[#e6eaf0]">
                  About
                </Link>
              </li>
              <li>
                <Link href="/architecture?node=cpu" className="hover:text-[#e6eaf0]">
                  Architecture
                </Link>
              </li>
              <li>
                <Link href="/explore" className="hover:text-[#e6eaf0]">
                  Relationship explorer
                </Link>
              </li>
            </ul>
          </div>

          {/* Community — only verified info; hide unavailable external URLs */}
          <div>
            <h3 className="text-xs font-semibold text-[#f0f3f7]">Community</h3>
            <p className="mt-3 text-[13px] leading-relaxed text-[#6f7b8d]">
              Public repository, issue tracker, and contribution links will appear here once
              published URLs are configured.
            </p>
          </div>

          {/* Preferences */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[#f0f3f7]">Preferences</h3>

            <div>
              <label htmlFor="footer-motion" className="block text-[11px] text-[#8893a3]">
                Motion
              </label>
              <select
                id="footer-motion"
                value={motionMode}
                onChange={(e) => handleMotion(e.target.value as MotionPreference)}
                className="mt-1 h-9 w-full rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-xs text-[#e6eaf0] focus:border-[#56c2d6]/60 focus:outline-none"
              >
                <option value="system">System default</option>
                <option value="reduced">Reduced motion</option>
                <option value="full">Full motion</option>
              </select>
            </div>

            <div>
              <label htmlFor="footer-visual" className="block text-[11px] text-[#8893a3]">
                Visualization
              </label>
              <select
                id="footer-visual"
                value={visualMode}
                onChange={(e) => handleVisual(e.target.value as VisualPreference)}
                className="mt-1 h-9 w-full rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-xs text-[#e6eaf0] focus:border-[#56c2d6]/60 focus:outline-none"
              >
                <option value="2d">2D schematic</option>
                <option value="spatial">Spatial 3D when supported</option>
              </select>
            </div>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(true);
                  setClearedNote(false);
                }}
                className="text-xs text-[#8893a3] underline decoration-white/20 underline-offset-4 hover:text-[#fca5a5]"
              >
                Clear local history
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleClear}
                  className="rounded-[2px] border border-[#ef4444]/50 bg-[#1c1113] px-2 py-1 text-[#fca5a5]"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[#8893a3] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}
            {clearedNote && (
              <p className="text-[11px] text-[#86efac]">Local history cleared.</p>
            )}
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/[0.06] pt-6 text-xs text-[#6f7b8d] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <MoiraiMark size={14} />
            <span>MOIRAI</span>
            <span aria-hidden="true">·</span>
            <span>© 2026 MOIRAI Contributors</span>
          </div>
          <span>MIT License · Local-first, no accounts</span>
        </div>
      </div>
    </footer>
  );
}
