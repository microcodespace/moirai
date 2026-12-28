'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ArrowRight } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import type { TechCatalog } from '@/lib/graph';
import {
  loadHomeSettings,
  resolveEffectiveReducedMotion,
  type MotionPreference,
  type VisualPreference,
} from '@/lib/home/preferences';
import { LandingNav } from './LandingNav';
import { HeroClusterPreview } from './HeroClusterPreview';
import { CategoriesAndAboutSection } from './CategoriesAndAboutSection';
import { SiteFooter } from './SiteFooter';
import { applyMotionAttribute } from '../shared/MotionPreferenceSync';

// Lazy-load below-the-fold interactive sections to keep initial landing render lightweight
const RequestWalkthroughSection = dynamic(
  () => import('./RequestWalkthroughSection').then((m) => m.RequestWalkthroughSection),
  { ssr: true },
);
const ArchitecturePreviewSection = dynamic(
  () => import('./ArchitecturePreviewSection').then((m) => m.ArchitecturePreviewSection),
  { ssr: true },
);
const CacheLabPreviewSection = dynamic(
  () => import('./CacheLabPreviewSection').then((m) => m.CacheLabPreviewSection),
  { ssr: true },
);

interface LandingPageProps {
  catalog: TechCatalog;
}

export function LandingPage({ catalog }: LandingPageProps) {
  const [motionMode, setMotionMode] = useState<MotionPreference>('system');
  const [visualMode, setVisualMode] = useState<VisualPreference>('2d');
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const saved = loadHomeSettings();
    applyMotionAttribute(saved.motionMode);
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setMotionMode(saved.motionMode);
      setVisualMode(saved.visualMode);
      setReducedMotion(resolveEffectiveReducedMotion(saved.motionMode));
    };
    queueMicrotask(sync);
    const onMqChange = () => setReducedMotion(resolveEffectiveReducedMotion(loadHomeSettings().motionMode));
    mq.addEventListener?.('change', onMqChange);
    return () => mq.removeEventListener?.('change', onMqChange);
  }, []);

  const handleMotionChange = (next: MotionPreference) => {
    setMotionMode(next);
    setReducedMotion(resolveEffectiveReducedMotion(next));
  };

  return (
    <MotionConfig reducedMotion={motionMode === 'reduced' ? 'always' : motionMode === 'full' ? 'never' : 'user'}>
      <div className="min-h-dvh bg-[#090b0e] text-[#e6eaf0]">
        <LandingNav />

        <main className="pt-20 sm:pt-24">
          {/* Hero — Headline & primary action render immediately before preview interaction */}
          <section
            aria-label="Introduction"
            className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:pb-24 lg:pt-10"
          >
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5">
                <h1
                  className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-[#f4f7fa] sm:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  The living map of technology.
                </h1>
                <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-[#b0b9c6]">
                  Explore how hardware, software and infrastructure connect. Follow a request
                  through the stack, inspect its components and test what changes in the lab.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link
                    href="/atlas"
                    className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-[3px] border border-[#56c2d6]/60 bg-[#56c2d6]/18 px-5 text-sm font-medium text-[#e1f6fa] transition-colors duration-150 hover:border-[#56c2d6]/90 hover:bg-[#56c2d6]/28"
                  >
                    Explore the atlas
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <a
                    href="#walkthrough"
                    className="inline-flex h-11 items-center whitespace-nowrap rounded-[3px] border border-white/[0.12] bg-white/[0.03] px-5 text-sm font-medium text-[#d5dce6] transition-colors duration-150 hover:border-white/[0.25] hover:text-white"
                  >
                    Follow a request
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7">
                <HeroClusterPreview catalog={catalog} reducedMotion={reducedMotion} />
              </div>
            </div>
          </section>

          <RequestWalkthroughSection reducedMotion={reducedMotion} />
          <ArchitecturePreviewSection reducedMotion={reducedMotion} />
          <CacheLabPreviewSection />
          <CategoriesAndAboutSection catalog={catalog} />
        </main>

        <SiteFooter
          motionMode={motionMode}
          visualMode={visualMode}
          onMotionChange={handleMotionChange}
          onVisualChange={setVisualMode}
        />
      </div>
    </MotionConfig>
  );
}
