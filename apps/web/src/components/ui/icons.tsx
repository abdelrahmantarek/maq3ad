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
        strokeWidth={1.75}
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

export const SeatIcon = /* @__PURE__ */ icon(
  <>
    <path d="M7.5 13V6.8A2.8 2.8 0 0 1 10.3 4h3.4a2.8 2.8 0 0 1 2.8 2.8V13" />
    <path d="M4.5 10.5v5.2a2.3 2.3 0 0 0 2.3 2.3h10.4a2.3 2.3 0 0 0 2.3-2.3v-5.2M7.5 13.5h9M8 18v2.5M16 18v2.5" />
  </>,
);
export const TicketIcon = /* @__PURE__ */ icon(
  <path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14.5 6v2.2M14.5 11v2M14.5 15.8V18" />,
);
export const PitchIcon = /* @__PURE__ */ icon(
  <>
    <rect x="2.5" y="5" width="19" height="14" rx="1.5" />
    <path d="M12 5v14M2.5 9.5h2.8v5H2.5M21.5 9.5h-2.8v5h2.8" />
    <circle cx="12" cy="12" r="2.3" />
  </>,
);
export const HomeIcon = /* @__PURE__ */ icon(<path d="M4 10.8 12 4l8 6.8V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />);
export const CalendarIcon = /* @__PURE__ */ icon(
  <>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </>,
);
export const BookingsIcon = /* @__PURE__ */ icon(
  <>
    <path d="M6 3.5h12a1.5 1.5 0 0 1 1.5 1.5v15.5l-2.5-1.7-2.5 1.7-2.5-1.7-2.5 1.7L7 18.8l-2.5 1.7V5A1.5 1.5 0 0 1 6 3.5z" />
    <path d="M8.5 8.5h7M8.5 12.5h4.5" />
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
    <circle cx="9" cy="8.5" r="3.25" />
    <path d="M2.5 19.5c.6-3.2 3.2-5 6.5-5s5.9 1.8 6.5 5M15.5 5.5a3.2 3.2 0 0 1 0 6M18 14.8c1.9.7 3.1 2.3 3.5 4.7" />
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
    <path d="M12 7v5.2l3.3 2" />
  </>,
);
export const MapPinIcon = /* @__PURE__ */ icon(
  <>
    <path d="M12 21c4.5-4.7 6.8-8.2 6.8-11.2a6.8 6.8 0 0 0-13.6 0C5.2 12.8 7.5 16.3 12 21z" />
    <circle cx="12" cy="9.8" r="2.4" />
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
    <circle cx="10.8" cy="10.8" r="6.3" />
    <path d="m15.5 15.5 4.5 4.5" />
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
