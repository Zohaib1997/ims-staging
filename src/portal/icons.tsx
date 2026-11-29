import type { CSSProperties } from 'react'

interface IconProps {
  size?: number
  stroke?: string
  width?: number
  style?: CSSProperties
}

const base = (size: number, stroke: string, strokeWidth: number, style?: CSSProperties) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke,
  strokeWidth,
  style,
})

export const IconDashboard = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <rect x="3" y="3" width="7" height="9" rx="1" />
    <rect x="14" y="3" width="7" height="5" rx="1" />
    <rect x="14" y="12" width="7" height="9" rx="1" />
    <rect x="3" y="16" width="7" height="5" rx="1" />
  </svg>
)

export const IconCatalog = ({ size = 19, stroke = 'currentColor', width = 2 }: IconProps) => (
  <svg {...base(size, stroke, width)}>
    <path d="M3 7l1-3h16l1 3" />
    <rect x="3" y="7" width="18" height="13" rx="1.5" />
    <path d="M9 12h6" />
  </svg>
)

export const IconInbound = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M12 3v9m0 0l-4-4m4 4l4-4" />
    <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
  </svg>
)

export const IconOutbound = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M12 12V3m0 0L8 7m4-4l4 4" />
    <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
  </svg>
)

export const IconTransfers = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M7 7h13l-3-3M17 17H4l3 3" />
  </svg>
)

export const IconLocations = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M21 10c0 6-9 12-9 12s-9-6-9-12a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

export const IconAudit = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
)

export const IconSystem = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7 19.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3 13.6H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 4.6V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4z" />
  </svg>
)

export const IconSearch = ({ size = 17, stroke = '#9fb1bd', style }: IconProps) => (
  <svg {...base(size, stroke, 2, style)}>
    <circle cx="11" cy="11" r="7" />
    <path d="M21 21l-4-4" />
  </svg>
)

export const IconGlobe = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18" />
  </svg>
)

export const IconBell = ({ size = 18, stroke = '#3c5666' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </svg>
)

export const IconChevronDown = ({ size = 14, stroke = '#9fb1bd' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M6 9l6 6 6-6" />
  </svg>
)

export const IconCheck = ({ size = 16, stroke = 'currentColor', width = 2.5 }: IconProps) => (
  <svg {...base(size, stroke, width)}>
    <path d="M5 12l5 5 9-9" />
  </svg>
)

export const IconLock = ({ size = 26, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 1.8)}>
    <rect x="4" y="10" width="16" height="11" rx="2" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    <circle cx="12" cy="15.5" r="1.4" />
  </svg>
)

export const IconLockSmall = ({ size = 15, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
)

export const IconPlus = ({ size = 17, stroke = 'currentColor', width = 2.2 }: IconProps) => (
  <svg {...base(size, stroke, width)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const IconBuilding = ({ size = 22, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 1.8)}>
    <path d="M3 21h18M5 21V7l8-4 8 4v14M9 21v-6h6v6" />
  </svg>
)

export const IconPinSmall = ({ size = 14, stroke = '#9fb1bd', style }: IconProps) => (
  <svg {...base(size, stroke, 2, style)}>
    <path d="M21 10c0 6-9 12-9 12s-9-6-9-12a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
)

export const IconBox = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M3 7l1-3h16l1 3" />
    <rect x="3" y="7" width="18" height="13" rx="1.5" />
  </svg>
)

export const IconStore = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M3 21h18M5 21V7l8-4 8 4v14" />
  </svg>
)

export const IconClock = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
)

export const IconSwap = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M7 7h13l-3-3M17 17H4l3 3" />
  </svg>
)

export const IconMail = ({ size = 18, stroke = '#9fb1bd', style }: IconProps) => (
  <svg {...base(size, stroke, 1.8, style)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 7.5l9 6 9-6" />
  </svg>
)

export const IconPortable = ({ size = 19, stroke = 'currentColor', width = 1.8 }: IconProps) => (
  <svg {...base(size, stroke, width)}>
    <rect x="3" y="8" width="18" height="11" rx="2" />
    <path d="M3 11h18M8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
)

export const IconCube = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    <path d="M3.3 7L12 12l8.7-5M12 22V12" />
  </svg>
)

export const IconWarning = ({ size = 15, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
)

export const IconMenu = ({ size = 20, stroke = '#3c5666' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
)

export const IconTrash = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" />
  </svg>
)

export const IconPencil = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
  </svg>
)

export const IconTag = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M20.6 13.4 11 3.8A2 2 0 0 0 9.6 3H4a1 1 0 0 0-1 1v5.6a2 2 0 0 0 .6 1.4l9.6 9.6a2 2 0 0 0 2.8 0l4.6-4.6a2 2 0 0 0 0-2.8z" />
    <circle cx="7.5" cy="7.5" r="1.3" />
  </svg>
)

export const IconReports = ({ size = 19, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M4 4h11l5 5v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
    <path d="M14 4v5h5M8 13v4M12 11v6M16 14v3" />
  </svg>
)
export const IconPrinter = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="7" rx="1" />
  </svg>
)
export const IconCamera = ({ size = 16, stroke = 'currentColor' }: IconProps) => (
  <svg {...base(size, stroke, 2)}>
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
  </svg>
)
