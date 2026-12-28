'use client';

import { useEffect } from 'react';
import { loadHomeSettings } from '@/lib/home/preferences';

export function applyMotionAttribute(mode: 'system' | 'reduced' | 'full') {
  if (typeof document === 'undefined') return;
  if (mode === 'reduced') {
    document.documentElement.dataset.motion = 'reduced';
  } else if (mode === 'full') {
    document.documentElement.dataset.motion = 'full';
  } else {
    delete document.documentElement.dataset.motion;
  }
}

export function MotionPreferenceSync() {
  useEffect(() => {
    const settings = loadHomeSettings();
    applyMotionAttribute(settings.motionMode);
  }, []);

  return null;
}
