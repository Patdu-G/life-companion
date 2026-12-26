import type { ReactNode } from 'react'

// Drawn on a 24px grid, matching the icons on the Figma Components page.
const SHAPES = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  school: <path d="M12 7a2 2 0 0 0-2-2H4v12h6a2 2 0 0 1 2 2M12 7v12M12 7a2 2 0 0 1 2-2h6v12h-6a2 2 0 0 0-2 2" />,
  journal: <path d="M10 8h5M10 12h5M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6V3Z" />,
  goals: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 12h.01" /></>,
  more: <path strokeWidth="3.5" d="M5 12h.01M12 12h.01M19 12h.01" />,
  settings: <path d="M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4" />,
  phone: <><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M11 18.5h2" /></>,
  home: <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6" />,
  money: <path d="M4 7.500h14a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7.500A2.500 2.500 0 0 1 6.500 5H16M16 13.750h.01" />,
  cart: <><path d="M3 4h2.5l2 11h10l2-8H6.200" /><circle cx="9" cy="19" r="1.300" /><circle cx="16.500" cy="19" r="1.300" /></>,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 19c.8-3.4 3.300-5 6.500-5s5.700 1.600 6.500 5M15.500 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c1.900.8 3 2.300 3.500 4.500" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1-4 4-6 8-6s7 2 8 6" /></>,
  theme: <><circle cx="12" cy="12" r="9" /><path fill="currentColor" d="M12 3a9 9 0 0 1 0 18Z" /></>,
  areas: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><path d="M14 16.800h5.500" /></>,
  water: <path d="M12 3c4 5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2-6 6-11Z" />,
  tabs: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 15h18M9 15v6M15 15v6" /></>,
  bell: <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4" />,
  backup: <path d="M12 3v11M7.5 10l4.5 4.5 4.5-4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />,
  note: <path d="M19 8l-5-5H6v18h13V8ZM14 3v5h5M9 13h7M9 17h5" />,
  moon: <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500Z" />,
  workout: <path d="M4 9v6M7 6.500v11M17 6.500v11M20 9v6M7 12h10" />,
  minus: <path d="M5 12h14" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  menu: <path strokeWidth="3.5" d="M12 5h.01M12 12h.01M12 19h.01" />,
  back: <path d="m15 6-6 6 6 6" />,
  up: <path d="m6 15 6-6 6 6" />,
  'chevron-right': <path d="m9 6 6 6-6 6" />,
  'mood-low': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M8 17c2-3 6-3 8 0" /></>,
  'mood-meh': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M8.5 16c2-1.3 5-1.3 7 0" /></>,
  'mood-okay': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M8.5 15h7" /></>,
  'mood-good': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M8.5 14.5c2 1.6 5 1.6 7 0" /></>,
  'mood-great': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M8 13.5c1 4.5 7 4.5 8 0H8Z" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  flag: <path d="M6 21V4M6 5h11l-2.5 3.500L17 12H6" />,
  chart: <path d="M4 4v16h16M8 15l3.500-4 3 2.500L20 7" />,
  food: <path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 3.500-3 6.500V13h3M17 3v18" />,
  bus: <><rect x="5" y="4" width="14" height="13" rx="2" /><path d="M5 11h14M8 17v2.500M16 17v2.500M8.500 14h.01M15.500 14h.01" /></>,
  bill: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9.500 8h5M9.500 12h5" />,
  heart: <path d="M12 20C5 15 3.500 11.500 3.500 8.700A4.200 4.200 0 0 1 12 7.500a4.200 4.200 0 0 1 8.500 1.200C20.500 11.500 19 15 12 20Z" />,
  star: <path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1.100 5.900-5.300-2.900-5.300 2.900 1.100-5.900-4.300-4.100 5.900-.8z" />,
  gift: <><rect x="4" y="9" width="16" height="11" rx="1.500" /><path d="M12 9v11M4 13.500h16M12 9C9 9 7 8 7 6.200 7 3.500 11 3.500 12 9ZM12 9c3 0 5-1 5-2.800C17 3.500 13 3.500 12 9Z" /></>,
  check: <path d="m5 12 5 5 9-10" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof SHAPES

export function Icon({ name, className = 'size-6' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {SHAPES[name]}
    </svg>
  )
}
