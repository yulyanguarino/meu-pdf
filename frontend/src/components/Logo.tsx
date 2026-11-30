export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="16" fill="var(--primary)" />
      <path d="M20 14h17l11 11v25a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z" fill="#fff" />
      <path d="M37 14v8a3 3 0 0 0 3 3h8" fill="#c7d2fe" />
      <path
        d="M23 44V31l9 13V31"
        stroke="#4f46e5"
        strokeWidth="3.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="40" cy="42" r="3" fill="var(--accent)" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <LogoMark />
      <span className="font-display text-[17px] font-semibold tracking-tight">
        Nosso<span className="text-primary">PDF</span>
      </span>
    </div>
  );
}
