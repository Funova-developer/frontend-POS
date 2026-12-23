/** Numbers in plain words, shared by the terminal and sign-in rules. */
export function minutesText(n: number): string {
  if (n === 0) return "never";
  if (n < 60) return `${n} minute${n === 1 ? "" : "s"}`;
  if (n % 1440 === 0) return `${n / 1440} day${n === 1440 ? "" : "s"}`;
  if (n % 60 === 0) return `${n / 60} hour${n === 60 ? "" : "s"}`;
  return `${Math.floor(n / 60)} h ${n % 60} min`;
}
export function hoursText(n: number): string {
  if (n === 0) return "not at all";
  if (n % 24 === 0) return `${n / 24} day${n === 24 ? "" : "s"}`;
  return `${n} hour${n === 1 ? "" : "s"}`;
}
export const KIND_LABEL: Record<string, string> = {
  pos: "POS counter",
  waiter: "Waiter / captain handheld",
  kds: "Kitchen display",
  kiosk: "Self-order kiosk",
  manager: "Manager tablet",
  hub: "Local hub",
};
