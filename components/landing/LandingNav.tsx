'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MoiraiMark } from '../brand/MoiraiMark';
import { MOTION_TIMINGS } from '@/lib/glass-tokens';

const NAV_LINKS = [
  { label: 'Explore Atlas', href: '/atlas' },
  { label: 'Guided Journeys', href: '/observatory?scenario=browser-to-website&returnTo=/' },
  { label: 'Laboratory', href: '/lab?returnTo=/' },
  { label: 'Stars', href: '/stars' },
  { label: 'About', href: '#about' },
];

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <header
      className={`fixed top-0 right-0 left-0 z-50 transition-all duration-200 ${
        scrolled ? 'px-3 pt-2.5 sm:px-5' : 'px-0 pt-0'
      }`}
    >
      <div
        className={`mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 ${
          scrolled ? 'glass-nav-scrolled rounded-[4px]' : 'glass-nav border-b border-white/[0.06]'
        }`}
      >
        {/* Zone 1: Brand mark & single-line wordmark */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[#f0f3f7] hover:text-white"
        >
          <MoiraiMark size={18} />
          <span className="font-display text-sm font-semibold tracking-[0.2em]">MOIRAI</span>
        </Link>

        {/* Zone 2: Clean single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 md:flex"
        >
          {NAV_LINKS.map((item) =>
            item.href.startsWith('#') ? (
              <a
                key={item.label}
                href={item.href}
                className="shrink-0 whitespace-nowrap text-[13px] font-medium text-[#b0b9c6] transition-colors duration-150 hover:text-[#f0f3f7]"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.label}
                href={item.href}
                className="shrink-0 whitespace-nowrap text-[13px] font-medium text-[#b0b9c6] transition-colors duration-150 hover:text-[#f0f3f7]"
              >
                {item.label}
              </Link>
            ),
          )}
        </nav>

        {/* Zone 3: Single primary action + mobile menu button */}
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/home"
            className="hidden h-9 shrink-0 items-center whitespace-nowrap rounded-[3px] border border-[#56c2d6]/45 bg-[#56c2d6]/14 px-3.5 text-[12.5px] font-medium text-[#d8f3f8] transition-colors duration-150 hover:border-[#56c2d6]/80 hover:bg-[#56c2d6]/22 sm:inline-flex"
          >
            Open workspace
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="glass-control flex h-10 w-10 items-center justify-center rounded-[3px] text-[#d5dce6] md:hidden"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile accessible dropdown menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            id="landing-mobile-menu"
            aria-label="Mobile navigation"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: MOTION_TIMINGS.controlMs / 1000, ease: MOTION_TIMINGS.ease }}
            className="glass-panel mx-3 mt-2 rounded-[4px] p-2 md:hidden"
          >
            <div className="flex flex-col">
              {NAV_LINKS.map((item) =>
                item.href.startsWith('#') ? (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-[44px] items-center rounded-[3px] px-3 text-sm text-[#d5dce6] hover:bg-white/[0.06] hover:text-white"
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-[44px] items-center rounded-[3px] px-3 text-sm text-[#d5dce6] hover:bg-white/[0.06] hover:text-white"
                  >
                    {item.label}
                  </Link>
                ),
              )}
              <Link
                href="/home"
                onClick={() => setMenuOpen(false)}
                className="mt-1 flex min-h-[44px] items-center justify-center rounded-[3px] border border-[#56c2d6]/45 bg-[#56c2d6]/16 px-3 text-sm font-medium text-[#d8f3f8]"
              >
                Open workspace
              </Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
