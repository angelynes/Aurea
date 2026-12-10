// Thin line icons for the main navigation. They use currentColor so they follow the theme.
const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export function TodayIcon() {
  return <svg {...common}><circle cx="12" cy="12" r="3.6" /><path d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M5.6 18.4l1.3-1.3M17.1 6.9l1.3-1.3" /></svg>;
}

export function ProjectsIcon() {
  return <svg {...common}><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4.2l1.8 2H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z" /></svg>;
}

export function CalendarIcon() {
  return <svg {...common}><rect x="4" y="5.5" width="16" height="14.5" rx="2" /><path d="M8 3.5v4M16 3.5v4M4 10h16" /><path d="M11.2 14h1.3v3.2" /></svg>;
}

export function SearchIcon() {
  return <svg {...common}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>;
}

export function ReviewIcon() {
  return <svg {...common}><path d="M4 19.5V9M10 19.5V5M16 19.5v-7M21 19.5H3" /></svg>;
}

export function SidebarIcon() {
  return <svg {...common}><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.5 4.5v15" /></svg>;
}

export function HomeIcon() {
  return <svg {...common}><path d="M4 10.5 12 4l8 6.5" /><path d="M6 9v10h12V9" /><path d="M10 19v-5h4v5" /></svg>;
}

export function KitchenIcon() {
  return <svg {...common}><path d="M3.5 11h17a8.5 8.5 0 0 1-17 0z" /><path d="M9 3.8c-.9 1.1.9 2.1 0 3.4M12.5 3.8c-.9 1.1.9 2.1 0 3.4M16 3.8c-.9 1.1.9 2.1 0 3.4" /></svg>;
}

export function NotebookIcon() {
  return <svg {...common}><path d="M6 3.5h9l3 3V20.5H6z" /><path d="M9 10h6M9 13.5h6M9 17h3.5" /></svg>;
}

export function MoreIcon() {
  return <svg {...common} fill="currentColor" stroke="none"><circle cx="5.5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18.5" cy="12" r="1.6" /></svg>;
}

export function SettingsIcon() {
  return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></svg>;
}

export function LifeIcon() {
  return <svg {...common}><path d="M12 20.5V11" /><path d="M12 13c0-4 2.6-6.6 7-7 .2 4.6-2.6 7-7 7z" /><path d="M12 15.5c0-3.3-2.2-5.4-6-5.7-.2 3.8 2.2 5.7 6 5.7z" /></svg>;
}
