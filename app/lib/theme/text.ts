import type { ThemeScope } from "../api/themeApi";

/** Plain words for the Appearance screens. No codes, no paths. */
export const SCOPE_TEXT: Record<ThemeScope, { title: string; hint: string; above: (defaultName: string) => string }> = {
  tenant: {
    title: "Whole business",
    hint: "Every outlet and counter that has no look of its own.",
    above: (d) => `the Funova default (${d})`,
  },
  outlet: {
    title: "One outlet",
    hint: "The website and captain app of this outlet, and its counters that have no look of their own.",
    above: () => "the look of the whole business",
  },
  terminal: {
    title: "One counter",
    hint: "A single counter screen. Personal looks never show on a counter, because many cashiers share it.",
    above: () => "the look of its outlet",
  },
  user: {
    title: "Only me",
    hint: "Only for you, when you use the website or the captain app.",
    above: () => "the look of your outlet",
  },
};

const ERRORS: Record<string, string> = {
  THEME_NOT_AVAILABLE: "This theme is switched off for your business. Pick another one.",
  NOT_YOUR_SCOPE: "You can only change the look of your own outlets and counters.",
  PIN_SESSION: "Sign in with your email and password to change a theme. A PIN sign-in can only view.",
  COUNTER_NOT_FOUND: "This counter has not connected yet. It shows up here after its first sign-in.",
  OUTLET_NOT_FOUND: "This outlet was not found. Refresh and try again.",
  IS_DEFAULT: "This is the default theme. Choose another default first, then switch this one off.",
  THEME_IS_OFF: "Switch this theme on before making it the default.",
  NO_THEME_LEFT: "At least one theme must stay available for the business.",
  THEME_NOT_FOUND: "This theme no longer exists. Refresh the page.",
  THEME_NOT_FOR_ALL: "A theme for chosen businesses only cannot be the default. Open it to everybody first.",
  THEME_HAS_DATES: "A theme with dates cannot be the default, because it would stop on its end date.",
  BAD_DATES: "The end date cannot be before the start date.",
  NAME_TAKEN: "Another theme already has this name. Use a different name.",
  TOO_MANY_THEMES: "You have reached the limit of custom themes. Remove one you no longer need.",
  NOT_CUSTOM: "Ready-made themes cannot be changed here. You can switch them off instead.",
  SCOPE_ID_NEEDED: "Choose which outlet or counter first.",
};

export function themeErrorText(code: string | undefined, fallback: string): string {
  return (code && ERRORS[code]) || fallback;
}

/** "3 min ago" style text is not needed here; a short date is enough. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** "2027-03-16" -> "16 Mar". A plain calendar day, no time zone maths. */
export function shortDay(day: string | null | undefined): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const [y, m, d] = day.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const thisYear = new Date().getFullYear();
  return `${d} ${months[m - 1]}${y === thisYear ? "" : ` ${y}`}`;
}
