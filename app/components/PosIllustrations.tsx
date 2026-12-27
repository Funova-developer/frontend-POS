"use client";

export function PosTerminalIllustration({ size = 140 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 180 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="posScreenGrad" x1="36" y1="24" x2="142" y2="108" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="0.55" style={{ stopColor: "var(--brand-solid)" }} />
          <stop offset="1" stopColor="#C084FC" />
        </linearGradient>
        <linearGradient id="posBodyGrad" x1="25" y1="20" x2="150" y2="140" gradientUnits="userSpaceOnUse">
          <stop style={{ stopColor: "var(--hero-to)" }} />
          <stop offset="1" style={{ stopColor: "var(--hero-to)" }} />
        </linearGradient>
        <linearGradient id="posBaseGrad" x1="50" y1="115" x2="135" y2="145" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3730A3" />
          <stop offset="1" style={{ stopColor: "var(--hero-to)" }} />
        </linearGradient>
      </defs>

      {/* Soft ambient glow */}
      <ellipse cx="92" cy="138" rx="56" ry="12" style={{ fill: "var(--hero-to)" }} fillOpacity="0.24" />

      {/* Wi-Fi / Signal waves */}
      <path d="M138 30C147 33 153 40 155 49" style={{ stroke: "var(--brand-soft)" }} strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
      <path d="M142 22C155 26 164 36 167 49" stroke="#C4B5FD" strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />

      {/* Stand neck */}
      <path d="M78 102L72 132H112L104 102H78Z" fill="url(#posBaseGrad)" />
      {/* Stand base */}
      <rect x="52" y="128" width="80" height="12" rx="6" fill="url(#posBodyGrad)" style={{ stroke: "var(--brand-solid)" }} strokeOpacity="0.4" />

      {/* Monitor / Terminal Frame */}
      <rect x="34" y="22" width="114" height="84" rx="12" fill="url(#posBodyGrad)" style={{ stroke: "var(--brand-solid)" }} strokeOpacity="0.55" strokeWidth="2" />
      {/* Inner Screen */}
      <rect x="42" y="30" width="98" height="68" rx="8" fill="url(#posScreenGrad)" />

      {/* UI elements inside screen */}
      <rect x="50" y="38" width="46" height="8" rx="4" fill="#FFFFFF" fillOpacity="0.88" />
      <rect x="50" y="52" width="32" height="6" rx="3" fill="#FFFFFF" fillOpacity="0.55" />
      <rect x="50" y="64" width="54" height="24" rx="5" style={{ fill: "var(--hero-to)" }} fillOpacity="0.24" />
      <rect x="110" y="38" width="22" height="50" rx="5" fill="#FFFFFF" fillOpacity="0.25" />
      <circle cx="121" cy="50" r="6" fill="#FFFFFF" fillOpacity="0.85" />
      <rect x="114" y="62" width="14" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.7" />
      <rect x="114" y="72" width="14" height="9" rx="3" fill="#34D399" />

      {/* Floating card / badge */}
      <rect x="18" y="66" width="34" height="22" rx="5" fill="#FFFFFF" fillOpacity="0.95" />
      <rect x="23" y="72" width="14" height="4" rx="2" style={{ fill: "var(--brand-solid)" }} />
      <rect x="23" y="79" width="22" height="3" rx="1.5" fill="#CBD5E1" />
    </svg>
  );
}

export function SecurityRocketIllustration({ size = 104 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="rocketBody" x1="40" y1="20" x2="86" y2="82" gradientUnits="userSpaceOnUse">
          <stop style={{ stopColor: "var(--brand-soft)" }} />
          <stop offset="1" style={{ stopColor: "var(--brand-solid)" }} />
        </linearGradient>
        <linearGradient id="rocketFlame" x1="50" y1="78" x2="36" y2="104" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="1" stopColor="#F97316" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="46" style={{ fill: "var(--brand-solid)" }} fillOpacity="0.16" />
      <circle cx="28" cy="34" r="2.5" fill="#C4B5FD" />
      <circle cx="94" cy="40" r="2" style={{ fill: "var(--brand-soft)" }} />
      <circle cx="88" cy="86" r="3" fill="#34D399" fillOpacity="0.8" />
      {/* Flame */}
      <path d="M44 76L30 98L54 84L44 76Z" fill="url(#rocketFlame)" />
      {/* Rocket */}
      <path
        d="M84 26C69 27 55 35 46 47L41 64L56 79L73 74C85 65 93 51 94 36L84 26Z"
        fill="url(#rocketBody)"
      />
      <circle cx="71" cy="49" r="7" style={{ fill: "var(--hero-to)" }} stroke="#E0E7FF" strokeWidth="2" />
      <path d="M46 47L33 52L41 64L46 47Z" style={{ fill: "var(--hero-to)" }} />
      <path d="M73 74L68 87L56 79L73 74Z" style={{ fill: "var(--hero-to)" }} />
    </svg>
  );
}
