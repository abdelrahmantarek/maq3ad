import type { ReactNode } from "react";
import { BallIcon, CarIcon, LightIcon, ShowerIcon, WifiIcon, type IconProps } from "@/components/ui/icons";
import type { Amenity } from "../api/types";

/** In the hand of ui/icons.tsx, for the three amenities it has no mark for. */
function drawn(paths: ReactNode) {
  return function Icon({ className = "", ...rest }: IconProps) {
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
        {paths}
      </svg>
    );
  };
}

const icons = {
  parking: CarIcon,
  showers: ShowerIcon,
  lights: LightIcon,
  balls: BallIcon,
  wifi: WifiIcon,
  cafe: drawn(<path d="M5 9.5h11.5V15a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16.5 11h1a2.25 2.25 0 0 1 0 4.5h-1M9 4v2.5M12.5 4v2.5" />),
  lockers: drawn(
    <>
      <rect x="5" y="4" width="14" height="16" rx="2" />
      <path d="M12 4v16M8 8h1M15 8h1M9.5 12.5v2M14.5 12.5v2" />
    </>,
  ),
  ac: drawn(<path d="M12 3.5v17M4.6 7.75l14.8 8.5M19.4 7.75l-14.8 8.5M9.5 5 12 7.5 14.5 5M9.5 19l2.5-2.5 2.5 2.5" />),
} satisfies Record<Amenity, unknown>;

/** The mark of something a pitch has besides its field. */
export function AmenityIcon({ amenity, ...rest }: IconProps & { amenity: Amenity }) {
  const Icon = icons[amenity];
  return <Icon {...rest} />;
}
