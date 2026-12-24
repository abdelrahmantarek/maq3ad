/**
 * The sign of the Saudi riyal, as tall as the figures of the text around it and centred on
 * them. It says nothing by itself: <Price> adds the currency's name for screen readers.
 *
 * The central bank's rules for the sign ask for a space between it and the figure, and for
 * clear room of a third of its height around it: that is the gap after it.
 *
 * Drawing: "saudi-riyal" from Lucide 0.500.0, ISC licence, notice in docs/web-ui.md.
 */
export function RiyalSign() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="me-[0.3em] inline-block size-[0.9em] align-[-0.1em]"
    >
      <path d="m20 19.5-5.5 1.2" />
      <path d="M14.5 4v11.22a1 1 0 0 0 1.242.97L20 15.2" />
      <path d="m2.978 19.351 5.549-1.363A2 2 0 0 0 10 16V2" />
      <path d="M20 10 4 13.5" />
    </svg>
  );
}
