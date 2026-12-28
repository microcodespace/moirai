'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { MOTION_TIMINGS } from '@/lib/glass-tokens';

interface RequestWalkthroughSectionProps {
  reducedMotion: boolean;
}

const REQUEST_STEPS = [
  {
    number: 1,
    title: 'Resolve the domain',
    summary:
      'Your browser checks local caches and asks a recursive DNS resolver to translate the hostname into an IPv4 or IPv6 address.',
    observatoryStep: 0,
    activeNodes: ['browser', 'dns'],
    activeEdges: ['browser-dns'],
    detail: 'Hostname → IP address (UDP/53, DoT, or DoH)',
  },
  {
    number: 2,
    title: 'Establish a secure connection',
    summary:
      'TCP (or QUIC over UDP for HTTP/3) reaches the destination server on port 443 and negotiates TLS 1.3 forward-secret encryption keys.',
    observatoryStep: 1,
    activeNodes: ['browser', 'transport', 'server'],
    activeEdges: ['browser-transport', 'transport-server'],
    detail: 'TCP + TLS 1.3 handshake (or integrated QUIC)',
  },
  {
    number: 3,
    title: 'Send the request',
    summary:
      'The encrypted HTTP request is framed on your network interface, forwarded hop-by-hop across IP routers, and delivered to the server.',
    observatoryStep: 3,
    activeNodes: ['transport', 'network', 'server'],
    activeEdges: ['transport-server', 'network-server'],
    detail: 'Encrypted payload; intermediate routers inspect IP headers only',
  },
  {
    number: 4,
    title: 'Receive the response',
    summary:
      'The origin server decrypts TLS, handles the HTTP request, re-encrypts the status and body, and streams the response back for rendering.',
    observatoryStep: 5,
    activeNodes: ['server', 'transport', 'browser'],
    activeEdges: ['server-browser'],
    detail: '200 OK · verified, decrypted, and rendered by browser',
  },
];

export function RequestWalkthroughSection({ reducedMotion }: RequestWalkthroughSectionProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const stepRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Synchronize active step gently with scroll position via IntersectionObserver (no scroll hijacking)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.stepIndex);
            if (!Number.isNaN(idx)) setActiveIndex(idx);
          }
        }
      },
      { rootMargin: '-38% 0px -42% 0px', threshold: 0.1 },
    );

    for (const el of stepRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const current = REQUEST_STEPS[activeIndex] ?? REQUEST_STEPS[0];
  const activeSet = new Set(current.activeNodes);

  return (
    <section
      id="walkthrough"
      aria-labelledby="walkthrough-heading"
      className="mx-auto max-w-6xl border-t border-white/[0.07] px-4 py-16 sm:px-6 lg:py-24"
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: MOTION_TIMINGS.sectionMs / 1000, ease: MOTION_TIMINGS.ease }}
        className="max-w-2xl"
      >
        <p className="text-[12px] font-medium text-[#56c2d6]">02 · Follow an operation</p>
        <h2
          id="walkthrough-heading"
          className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#f0f3f7] sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          What happens when you open a website?
        </h2>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#b0b9c6]">
          Step through a live request path from hostname lookup to rendered page. Use scroll or
          the step controls below.
        </p>
      </motion.div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Sticky diagram column on desktop; stacked cleanly on mobile */}
        <div className="lg:sticky lg:top-24 lg:col-span-7">
          <div className="rounded-[4px] border border-white/[0.09] bg-[#0c1016] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2 text-xs text-[#8893a3]">
              <span className="font-mono tabular-nums text-[#56c2d6]">
                Step {current.number} of {REQUEST_STEPS.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  disabled={activeIndex === 0}
                  aria-label="Previous step"
                  className="glass-control flex h-9 items-center gap-1 rounded-[3px] px-2.5 text-xs text-[#d5dce6] hover:text-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((i) => Math.min(REQUEST_STEPS.length - 1, i + 1))
                  }
                  disabled={activeIndex === REQUEST_STEPS.length - 1}
                  aria-label="Next step"
                  className="glass-control flex h-9 items-center gap-1 rounded-[3px] px-2.5 text-xs text-[#d5dce6] hover:text-white disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <svg
              viewBox="0 0 600 260"
              className="h-auto w-full"
              role="img"
              aria-label={`Request flow diagram highlighting step ${current.number}: ${current.title}`}
            >
              {/* Connection lines */}
              <line
                x1="120"
                y1="95"
                x2="295"
                y2="45"
                stroke={current.activeEdges.includes('browser-dns') ? '#56c2d6' : '#2d3748'}
                strokeWidth={current.activeEdges.includes('browser-dns') ? 2.5 : 1.25}
                strokeDasharray="5 4"
              />
              <line
                x1="120"
                y1="130"
                x2="295"
                y2="130"
                stroke={current.activeEdges.includes('browser-transport') ? '#56c2d6' : '#2d3748'}
                strokeWidth={current.activeEdges.includes('browser-transport') ? 2.5 : 1.25}
              />
              <line
                x1="295"
                y1="130"
                x2="480"
                y2="130"
                stroke={current.activeEdges.includes('transport-server') ? '#56c2d6' : '#2d3748'}
                strokeWidth={current.activeEdges.includes('transport-server') ? 2.5 : 1.25}
              />
              <line
                x1="295"
                y1="155"
                x2="295"
                y2="205"
                stroke={current.activeEdges.includes('network-server') ? '#56c2d6' : '#2d3748'}
                strokeWidth={current.activeEdges.includes('network-server') ? 2 : 1.25}
                strokeDasharray="3 4"
              />
              <path
                d="M 480 155 Q 300 245 120 155"
                fill="none"
                stroke={current.activeEdges.includes('server-browser') ? '#56c2d6' : '#253042'}
                strokeWidth={current.activeEdges.includes('server-browser') ? 2.5 : 1.25}
              />

              {/* Browser */}
              <g transform="translate(30, 95)">
                <rect
                  width="130"
                  height="64"
                  rx="4"
                  fill={activeSet.has('browser') ? '#13262e' : '#11161e'}
                  stroke={activeSet.has('browser') ? '#56c2d6' : '#2a3444'}
                  strokeWidth={activeSet.has('browser') ? 1.75 : 1}
                />
                <text x="65" y="29" textAnchor="middle" fill="#f0f3f7" fontSize="13" fontWeight="600">
                  Browser
                </text>
                <text x="65" y="46" textAnchor="middle" fill="#8893a3" fontSize="10" fontFamily="var(--font-ibm-plex-mono), monospace">
                  HTTP client
                </text>
              </g>

              {/* DNS */}
              <g transform="translate(230, 18)">
                <rect
                  width="130"
                  height="52"
                  rx="4"
                  fill={activeSet.has('dns') ? '#13262e' : '#11161e'}
                  stroke={activeSet.has('dns') ? '#56c2d6' : '#2a3444'}
                  strokeWidth={activeSet.has('dns') ? 1.75 : 1}
                />
                <text x="65" y="24" textAnchor="middle" fill="#f0f3f7" fontSize="12.5" fontWeight="600">
                  DNS Resolver
                </text>
                <text x="65" y="39" textAnchor="middle" fill="#8893a3" fontSize="9.5" fontFamily="var(--font-ibm-plex-mono), monospace">
                  Name → IP
                </text>
              </g>

              {/* Transport / TLS */}
              <g transform="translate(230, 98)">
                <rect
                  width="130"
                  height="58"
                  rx="4"
                  fill={activeSet.has('transport') ? '#13262e' : '#11161e'}
                  stroke={activeSet.has('transport') ? '#56c2d6' : '#2a3444'}
                  strokeWidth={activeSet.has('transport') ? 1.75 : 1}
                />
                <text x="65" y="26" textAnchor="middle" fill="#f0f3f7" fontSize="12.5" fontWeight="600">
                  TCP / QUIC + TLS
                </text>
                <text x="65" y="42" textAnchor="middle" fill="#8893a3" fontSize="9.5" fontFamily="var(--font-ibm-plex-mono), monospace">
                  Encrypted session
                </text>
              </g>

              {/* Network Routers */}
              <g transform="translate(230, 198)">
                <rect
                  width="130"
                  height="46"
                  rx="4"
                  fill={activeSet.has('network') ? '#13262e' : '#11161e'}
                  stroke={activeSet.has('network') ? '#56c2d6' : '#2a3444'}
                  strokeWidth={activeSet.has('network') ? 1.75 : 1}
                />
                <text x="65" y="21" textAnchor="middle" fill="#f0f3f7" fontSize="11.5" fontWeight="600">
                  IP Routers &amp; NIC
                </text>
                <text x="65" y="35" textAnchor="middle" fill="#8893a3" fontSize="9" fontFamily="var(--font-ibm-plex-mono), monospace">
                  Link + forwarding
                </text>
              </g>

              {/* Origin Server */}
              <g transform="translate(440, 95)">
                <rect
                  width="130"
                  height="64"
                  rx="4"
                  fill={activeSet.has('server') ? '#13262e' : '#11161e'}
                  stroke={activeSet.has('server') ? '#56c2d6' : '#2a3444'}
                  strokeWidth={activeSet.has('server') ? 1.75 : 1}
                />
                <text x="65" y="29" textAnchor="middle" fill="#f0f3f7" fontSize="13" fontWeight="600">
                  Origin Server
                </text>
                <text x="65" y="46" textAnchor="middle" fill="#8893a3" fontSize="10" fontFamily="var(--font-ibm-plex-mono), monospace">
                  Port 443 · HTTP
                </text>
              </g>
            </svg>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3 text-xs">
              <span className="font-mono text-[11px] text-[#b0b9c6]">{current.detail}</span>
              <Link
                href={`/observatory?scenario=browser-to-website&step=${current.observatoryStep}&returnTo=/`}
                className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#7dd3e2] hover:text-[#c7f2f9]"
              >
                Open walkthrough at step {current.number}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Sequence of steps */}
        <div className="space-y-4 lg:col-span-5">
          {REQUEST_STEPS.map((step, idx) => {
            const isActive = idx === activeIndex;
            return (
              <div
                key={step.number}
                ref={(el) => {
                  stepRefs.current[idx] = el;
                }}
                data-step-index={idx}
                className={`rounded-[4px] border p-5 transition-colors duration-200 ${
                  isActive
                    ? 'border-[#56c2d6]/45 bg-[#101720]'
                    : 'border-white/[0.07] bg-[#0c1016] hover:border-white/[0.15]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className="w-full text-left"
                >
                  <div className="font-mono text-[11px] tabular-nums text-[#8893a3]">
                    0{step.number}
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-[#f0f3f7]">{step.title}</h3>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-[#b0b9c6]">
                    {step.summary}
                  </p>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
