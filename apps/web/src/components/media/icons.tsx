import type { SVGProps } from "react";

/** In the hand of ui/icons.tsx, which has no such mark: a picture opens to its full size. */
export function ExpandIcon({ className = "", ...rest }: Omit<SVGProps<SVGSVGElement>, "children">) {
  return (
    <svg
      width="1.25rem"
      height="1.25rem"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
      className={`shrink-0 ${className}`}
    >
      <path d="M14 4.5h5.5V10M19.5 4.5 13.5 10.5M10 19.5H4.5V14M4.5 19.5l6-6" />
    </svg>
  );
}
