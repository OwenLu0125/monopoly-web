export function HatMark() {
  return (
    <svg className="hat-mark" viewBox="0 0 64 40" aria-hidden="true">
      <ellipse cx="32" cy="34" rx="22" ry="5" fill="currentColor" />
      <rect x="22" y="8" width="20" height="22" rx="2" fill="currentColor" />
      <rect x="12" y="28" width="40" height="6" rx="2" fill="currentColor" />
      <rect x="22" y="16" width="20" height="3" fill="var(--hat-band, #285448)" />
    </svg>
  )
}
