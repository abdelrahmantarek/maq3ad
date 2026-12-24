export function Mark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`flex-none ${className}`} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <g fill="none" stroke="var(--accent-ink)" strokeWidth="2">
        <rect x="6" y="8" width="20" height="16" rx="1.5" />
        <path d="M16 8v16" />
        <circle cx="16" cy="16" r="3.5" />
      </g>
    </svg>
  )
}
