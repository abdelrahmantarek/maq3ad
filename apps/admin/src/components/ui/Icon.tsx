/** Line icons on a 24px grid, drawn for the panel. Always beside text or with a label on the control. */
const paths = {
  calendar: 'M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4',
  list: 'M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  pitch: 'M3.5 6h17v12h-17zM12 6v12M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M3.5 9.5H6v5H3.5M20.5 9.5H18v5h2.5',
  stadium: 'M12 18.5c4.7 0 8.5-2.9 8.5-6.5S16.7 5.5 12 5.5 3.5 8.4 3.5 12s3.8 6.5 8.5 6.5M8.5 9.8h7v4.4h-7zM12 9.8v4.4M4.8 8.2l3.7 1.6M19.2 8.2l-3.7 1.6M4.8 15.8l3.7-1.6M19.2 15.8l-3.7-1.6',
  ball: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17M12 8.2l3.6 2.6-1.4 4.2H9.8l-1.4-4.2zM12 3.5v4.7M20 10l-4.4.8M17 18.9 14.2 15M7 18.9 9.8 15M4 10l4.4.8',
  ticket: 'M4 7h16v3.2a1.9 1.9 0 0 0 0 3.6V17H4v-3.2a1.9 1.9 0 0 0 0-3.6zM14 7v2M14 11v2M14 15v2',
  gate: 'M5 20V6.5L12 4l7 2.5V20M3 20h18M9.5 20v-8h5v8',
  chart: 'M4.5 4.5v15h15M8.5 16v-4M12.5 16V8.5M16.5 16v-6',
  people: 'M9 11.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M3.5 19c.4-3 2.6-4.8 5.5-4.8s5.1 1.8 5.5 4.8M16 11.2a2.7 2.7 0 1 0-1-5.2M16.8 14.3c2 .4 3.4 2 3.7 4.7',
  shield: 'M12 3.8 5 6.3v5.2c0 4.1 2.8 7.3 7 8.7 4.2-1.4 7-4.6 7-8.7V6.3zM9 12l2.2 2.2L15.2 10',
  badge: 'M5 4.5h14v15H5zM12 11.7a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2M8.5 16.5c.4-1.8 1.7-2.8 3.5-2.8s3.1 1 3.5 2.8',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12.5 10 17.5 19.5 7',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  down: 'M6 9.5l6 6 6-6',
  menu: 'M4.5 7h15M4.5 12h15M4.5 17h15',
  more: 'M12 6.2h.01M12 12h.01M12 17.8h.01',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17M12 7.5V12l3 2',
  coin: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17M14.8 9.3c-.5-.9-1.5-1.4-2.8-1.4-1.6 0-2.7.8-2.7 2s1 1.7 2.7 2.1c1.8.4 2.9.9 2.9 2.2s-1.2 2-2.9 2c-1.4 0-2.5-.6-3-1.6M12 6.4v11.2',
  block: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17M6 6l12 12',
  absent: 'M10 11.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M4 19c.4-3 2.8-4.8 6-4.8 1 0 2 .2 2.8.5M15.5 15.5l4.5 4.5M20 15.5 15.5 20',
  move: 'M12 4v16M4 12h16M12 4 9.5 6.5M12 4l2.5 2.5M12 20l-2.5-2.5M12 20l2.5-2.5M4 12l2.5-2.5M4 12l2.5 2.5M20 12l-2.5-2.5M20 12l-2.5 2.5',
  eye: 'M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6M12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2',
  search: 'M10.8 17.1a6.3 6.3 0 1 0 0-12.6 6.3 6.3 0 0 0 0 12.6M15.4 15.4 20 20',
  filter: 'M4 6.5h16M7 12h10M10 17.5h4',
  copy: 'M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9',
  download: 'M12 4.5v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14',
  trash: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5',
  edit: 'M5 19l.8-3.8L16 5l3 3L8.8 18.2zM13.8 7.2l3 3',
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.3a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 3.5V5M12 19v1.5M3.5 12H5M19 12h1.5M6 6l1 1M17 17l1 1M6 18l1-1M17 7l1-1',
  moon: 'M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7',
  leave: 'M14 4.5H5v15h9M10.5 12H20M16.5 8.5 20 12l-3.5 3.5',
  user: 'M12 12a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6M4.8 19.6c.6-3.4 3.4-5.4 7.2-5.4s6.6 2 7.2 5.4',
  pause: 'M9 6v12M15 6v12',
  play: 'M8 5.5v13l10.5-6.5z',
  key: 'M8.5 15.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12.4 11.5H20.5v3M17 11.5v2.5',
  warning: 'M12 4.5 3.5 19.5h17zM12 10v4.5M12 17h.01',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4h-4',
  globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5S9.600 5.8 12 3.5',
} as const

export type IconName = keyof typeof paths

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  // Arrows point along the reading direction.
  const directional = name === 'back' || name === 'forward' || name === 'leave' ? 'rtl:-scale-x-100' : ''
  const dots = name === 'more' || name === 'list'
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' ? 2.6 : dots ? 1.9 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`flex-none ${directional} ${className}`}
    >
      <path d={paths[name]} />
    </svg>
  )
}
