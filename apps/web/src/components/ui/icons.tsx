import type { SVGProps } from "react";

/**
 * Line icons on a 24px grid. They are decoration: the text next to them, or the label of
 * the button around them, says what they mean. Directional ones follow `flip-rtl`.
 */
export type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  /** Drawn at 1.25rem unless a size class ("size-4") says otherwise. */
  className?: string;
};

function icon(paths: React.ReactNode, base = "") {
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
        className={`shrink-0 ${base} ${className}`}
      >
        {paths}
      </svg>
    );
  };
}

export const SeatIcon = /* @__PURE__ */ icon(<path d="M6 4v9h12M6 13a2.5 2.5 0 0 1 2.5-2.5h7A2.5 2.5 0 0 1 18 13v1.5H6zM7.5 17.5V20M16.5 17.5V20" />);
export const TicketIcon = /* @__PURE__ */ icon(
  <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1a2.5 2.5 0 0 0 0-5zM13.5 6v2M13.5 11v2M13.5 16v2" />,
);
export const PitchIcon = /* @__PURE__ */ icon(
  <>
    <rect x="3.5" y="6" width="17" height="12" rx="1.5" />
    <circle cx="12" cy="12" r="2.6" />
    <path d="M12 6v12M3.5 9.5h3v5h-3M20.5 9.5h-3v5h3" />
  </>,
);
export const HomeIcon = /* @__PURE__ */ icon(<path d="M4 11.5 12 4l8 7.5M6.5 9.5V20h11V9.5M10 20v-5h4v5" />);
export const CalendarIcon = /* @__PURE__ */ icon(
  <>
    <rect x="4" y="5.5" width="16" height="15" rx="2.5" />
    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
  </>,
);
export const BookingsIcon = /* @__PURE__ */ icon(
  <>
    <rect x="4" y="5.5" width="16" height="15" rx="2.5" />
    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 15.2l2.2 2.2 4-4.2" />
  </>,
);
export const UserIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="12" cy="8" r="3.75" />
    <path d="M4.5 20c.7-3.6 3.7-5.5 7.5-5.5s6.8 1.9 7.5 5.5" />
  </>,
);
export const UsersIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M3.5 19.5c.8-3 2.9-4.5 5.5-4.5s4.7 1.5 5.5 4.5M15.5 5.8a3.2 3.2 0 0 1 0 5.6M17.8 15.3c1.5.7 2.4 2 2.8 4.2" />
  </>,
);
export const GlobeIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.3 2.3 3.4 5.2 3.4 8.5s-1.1 6.2-3.4 8.5c-2.3-2.3-3.4-5.2-3.4-8.5S9.7 5.8 12 3.5z" />
  </>,
);
export const ClockIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>,
);
export const MapPinIcon = /* @__PURE__ */ icon(
  <>
    <path d="M12 21s-6.5-5.4-6.5-10.4a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21z" />
    <circle cx="12" cy="10.5" r="2.3" />
  </>,
);
export const CloseIcon = /* @__PURE__ */ icon(<path d="m6 6 12 12M18 6 6 18" />);
export const CheckIcon = /* @__PURE__ */ icon(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const PlusIcon = /* @__PURE__ */ icon(<path d="M12 5v14M5 12h14" />);
export const MinusIcon = /* @__PURE__ */ icon(<path d="M5 12h14" />);
export const ChevronDownIcon = /* @__PURE__ */ icon(<path d="m6 9.5 6 6 6-6" />);
/** Points where reading goes: onwards. */
export const ChevronEndIcon = /* @__PURE__ */ icon(<path d="m9.5 6 6 6-6 6" />, "flip-rtl");
/** Points where reading came from: back. */
export const ChevronStartIcon = /* @__PURE__ */ icon(<path d="m14.5 6-6 6 6 6" />, "flip-rtl");
export const ArrowEndIcon = /* @__PURE__ */ icon(<path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5" />, "flip-rtl");
export const ArrowStartIcon = /* @__PURE__ */ icon(<path d="M19.5 12h-15M11 5.5 4.5 12l6.5 6.5" />, "flip-rtl");
export const SearchIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </>,
);
export const FilterIcon = /* @__PURE__ */ icon(<path d="M4 7h16M7 12h10M10 17h4" />);
export const InfoIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 7.8v.1" />
  </>,
);
export const AlertIcon = /* @__PURE__ */ icon(
  <path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.1" />,
);
export const RefreshIcon = /* @__PURE__ */ icon(<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4v5h-5" />);
export const DownloadIcon = /* @__PURE__ */ icon(<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4.5 19.5h15" />);
export const ShareIcon = /* @__PURE__ */ icon(
  <path d="M12 15V4M8 7.5 12 3.5l4 4M8 10.5H7a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5a2 2 0 0 0-2-2h-1" />,
);
export const ExternalIcon = /* @__PURE__ */ icon(<path d="M13.5 4.5h6v6M19.5 4.5 11 13M17.5 13.5v4a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h4" />);
export const LockIcon = /* @__PURE__ */ icon(
  <>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </>,
);
export const TrashIcon = /* @__PURE__ */ icon(<path d="M4.5 6.5h15M9.5 6V4h5v2M6.5 6.5 7.3 20h9.4l.8-13.5M10 10.5v5.5M14 10.5v5.5" />);
export const EditIcon = /* @__PURE__ */ icon(<path d="m14.5 5.5 4 4L8.5 19.5H4.5v-4zM12.5 7.5l4 4" />);
export const CopyIcon = /* @__PURE__ */ icon(
  <>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
    <path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
  </>,
);
export const LogOutIcon = /* @__PURE__ */ icon(<path d="M14 4.5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h7M10.5 12H20M16.5 8.5 20 12l-3.5 3.5" />, "flip-rtl");
export const MailIcon = /* @__PURE__ */ icon(
  <>
    <rect x="3" y="5.5" width="18" height="13" rx="2" />
    <path d="m3.5 7.5 8.5 6 8.5-6" />
  </>,
);
export const PhoneIcon = /* @__PURE__ */ icon(
  <path d="M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2C10.8 18.8 5.2 13.2 4.5 6.2a2 2 0 0 1 2-2.2z" />,
);
export const BellIcon = /* @__PURE__ */ icon(<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5zM10 20.5h4" />);
export const EyeIcon = /* @__PURE__ */ icon(
  <>
    <path d="M2.5 12C4.8 7.8 8 5.7 12 5.7s7.2 2.1 9.5 6.3c-2.3 4.2-5.5 6.3-9.5 6.3S4.8 16.2 2.5 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </>,
);
export const EyeOffIcon = /* @__PURE__ */ icon(
  <>
    <path d="M9.9 5.9A10 10 0 0 1 12 5.7c4 0 7.2 2.1 9.5 6.3a15 15 0 0 1-2.4 3.3M6.4 7.4A14 14 0 0 0 2.5 12c2.3 4.2 5.5 6.3 9.5 6.3 1.9 0 3.6-.5 5.1-1.4" />
    <path d="M10 10a2.8 2.8 0 0 0 4 4M4 4l16 16" />
  </>,
);
export const BallIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 8.2 15 10.4l-1.1 3.6h-3.8L9 10.4zM12 3.5v4.7M20 9.5l-5 .9M17.6 18.6l-3.7-4.6M6.4 18.6l3.7-4.6M4 9.5l5 .9" />
  </>,
);
export const StadiumIcon = /* @__PURE__ */ icon(<path d="M4 18.5c2.7 1.6 13.3 1.6 16 0V10c-2.7 1.6-13.3 1.6-16 0zM4 10c2.7-1.6 13.3-1.6 16 0M8 13.8v3M12 14.4v3M16 13.8v3" />);
export const TrophyIcon = /* @__PURE__ */ icon(
  <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H5.5a2.5 2.5 0 0 0 2.6 4.4M16 5.5h2.5a2.5 2.5 0 0 1-2.6 4.4M12 13v3.5M8.5 20h7M10 16.5h4l.6 3.5H9.4z" />,
);
export const ShieldIcon = /* @__PURE__ */ icon(<path d="M12 3.5 5 6v5.5c0 4.4 2.9 7.4 7 9 4.1-1.6 7-4.6 7-9V6zM9 11.8l2.2 2.2 4.2-4.4" />);
export const TagIcon = /* @__PURE__ */ icon(
  <>
    <path d="M4 4h7l9 9-7 7-9-9z" />
    <circle cx="8.5" cy="8.5" r="1.4" />
  </>,
);
export const RacketIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="10" cy="10" r="6.2" />
    <path d="m6.5 6.5 7 7M13 5.2 5.2 13M14.6 14.6l5 5" />
  </>,
);
export const TennisIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M5.2 5.2c3 3.4 3 10.2 0 13.6M18.8 5.2c-3 3.4-3 10.2 0 13.6" />
  </>,
);
export const BasketballIcon = /* @__PURE__ */ icon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5v17M6 5.6c2.4 2 2.4 10.8 0 12.8M18 5.6c-2.4 2-2.4 10.8 0 12.8" />
  </>,
);
export const ShowerIcon = /* @__PURE__ */ icon(<path d="M5 21V7a3 3 0 0 1 3-3h1M5.5 8.5h8L15 12H4zM6.5 15.5v.1M9.5 15.5v.1M12.5 15.5v.1M6.5 18.5v.1M9.5 18.5v.1M12.5 18.5v.1" />);
export const CarIcon = /* @__PURE__ */ icon(
  <>
    <path d="M5 16.5 6.6 9.8a2 2 0 0 1 2-1.6h6.8a2 2 0 0 1 2 1.6l1.6 6.7M4 16.5h16v3h-2.5M4 19.5h2.5" />
    <circle cx="7.5" cy="17.8" r="1.6" />
    <circle cx="16.5" cy="17.8" r="1.6" />
  </>,
);
export const WifiIcon = /* @__PURE__ */ icon(<path d="M3.5 10a13 13 0 0 1 17 0M6.5 13.5a8.5 8.5 0 0 1 11 0M9.6 16.8a4.2 4.2 0 0 1 4.8 0M12 19.6v.1" />);
export const LightIcon = /* @__PURE__ */ icon(<path d="M9 18h6M10 21h4M12 3a6 6 0 0 1 3.6 10.8c-.6.5-1 1.1-1.1 2.2h-5c-.1-1.1-.5-1.7-1.1-2.2A6 6 0 0 1 12 3z" />);
