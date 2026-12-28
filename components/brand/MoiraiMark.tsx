interface MoiraiMarkProps {
  size?: number;
  className?: string;
}

/**
 * Original MOIRAI mark: two intersecting directed atlas paths meeting at a
 * calibrated coordinate node. Pure geometric vector, zero third-party brand resemblance.
 */
export function MoiraiMark({ size = 18, className = '' }: MoiraiMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="1.5"
        y="1.5"
        width="21"
        height="21"
        rx="2"
        stroke="#2f3949"
        strokeWidth="1.25"
        fill="#0f1318"
      />
      {/* Intersecting atlas axes / paths */}
      <path
        d="M5 17.5C8.5 17.5 9.5 12 12 12C14.5 12 15.5 6.5 19 6.5"
        stroke="#d5dce6"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M5 6.5C8.5 6.5 9.5 12 12 12C14.5 12 15.5 17.5 19 17.5"
        stroke="#7f8a9a"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      {/* Endpoint reference nodes */}
      <circle cx="5" cy="17.5" r="1.4" fill="#d5dce6" />
      <circle cx="19" cy="6.5" r="1.4" fill="#d5dce6" />
      {/* Primary coordinate intersection */}
      <circle cx="12" cy="12" r="2.35" fill="#e11d48" />
    </svg>
  );
}
