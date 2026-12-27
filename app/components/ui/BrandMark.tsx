import { BRAND_NAME } from "../../lib/brand";

/**
 * Funova mark. Placeholder letter-mark until the final logo file is added:
 * replace the <svg> below (or swap in <Image src="/funova-logo.svg" />) and every screen updates.
 */
export default function BrandMark({ size = 34, rounded = 10 }: { size?: number; rounded?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role="img"
      aria-label={`${BRAND_NAME} logo`}
      style={{ flexShrink: 0, borderRadius: rounded }}
    >
      <rect width="40" height="40" style={{ fill: "var(--brand-solid)" }} />
      <rect width="40" height="40" fill="url(#fvMarkShade)" />
      <path d="M14 10h13v4.6H19v4.2h6.6v4.6H19V30h-5V10z" fill="#ffffff" />
      <defs>
        <linearGradient id="fvMarkShade" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop style={{ stopColor: "var(--hero-from)" }} />
          <stop offset="1" style={{ stopColor: "var(--hero-to)" }} />
        </linearGradient>
      </defs>
    </svg>
  );
}
