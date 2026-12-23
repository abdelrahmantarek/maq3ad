/** A turning ring. Decorative: pair it with visible or visually hidden text. */
export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg width="1.25rem" height="1.25rem" viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`spin shrink-0 ${className}`}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
      <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
