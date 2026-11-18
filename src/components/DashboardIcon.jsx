const iconPaths = {
  leaf: <><path d="M20 4c-8-1-15 2-15 8a6 6 0 0 0 6 6c6 0 9-7 9-14Z" /><path d="m4 21 10-10M10 15v-4m0 4h4" /></>,
  flame: <path d="M12 3c1 5-4 5-4 9 0 1 1 2 2 2 2 0 3-2 2-4 4 2 6 5 6 8a6 6 0 0 1-12 0C2 13 7 7 12 3Z" />,
  water: <path d="M12 3s-7 8-7 12a7 7 0 0 0 14 0c0-4-7-12-7-12ZM8 15a4 4 0 0 0 4 4" />,
  heart: <path d="m20 12-8 8-8-8a5 5 0 0 1 8-6 5 5 0 0 1 8 6ZM3 12h5l2-3 3 6 2-3h6" />,
  scale: <><path d="M6 4h12a2 2 0 0 1 2 2v14H4V6a2 2 0 0 1 2-2Z" /><path d="M8 9a4 4 0 0 1 8 0M12 9l2-2" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  calendar: <><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 3v4m8-4v4M4 11h16m-12 4h2m4 0h2" /></>,
  "chevron-left": <path d="m15 6-6 6 6 6" />,
  "chevron-right": <path d="m9 6 6 6-6 6" />,
  "trend-down": <><path d="m4 6 6 6 4-4 6 10M15 18h5v-5" /></>,
  "trend-up": <><path d="m4 18 6-6 4 4 6-10M15 6h5v5" /></>,
  balance: <><path d="M4 9h16M4 15h16" /></>,
  meals: <><path d="M5 3v6a3 3 0 0 0 6 0V3M8 3v18M19 3c-3 3-4 6-4 9h4m0-9v18" /></>,
  progress: <><path d="M4 3v17h17M8 16v-5m5 5V7m5 9V4" /></>,
  blood: <><path d="m14 3 7 7m-5-5L5 16a3 3 0 0 0 4 4L20 9M9 12h8" /></>,
  assistant: <><rect x="4" y="7" width="16" height="13" rx="4" /><path d="M12 3v4M1 12v4m22-4v4M9 16h6" /><circle cx="8" cy="12" r=".5" /><circle cx="16" cy="12" r=".5" /></>,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
  logout: <><path d="M9 4H4v16h5m-1-8h13m-4-4 4 4-4 4" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10h.01" /></>,
};

export default function DashboardIcon({ name, className = "" }) {
  return (
    <svg className={`dashboard-icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {iconPaths[name] || iconPaths.leaf}
    </svg>
  );
}
