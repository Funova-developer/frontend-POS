/**
 * Client-side mirror of the backend password rules (identity-service/src/lib/password-policy.ts),
 * used only to give live feedback while typing. The server is still the judge: it also rejects
 * passwords found in public data breaches, which cannot be checked here.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;

export interface PasswordContext {
  name?: string;
  email?: string;
  tenantName?: string;
}

export interface PasswordCheck {
  id: "length" | "pattern" | "common" | "personal";
  label: string;
  ok: boolean;
}

const COMMON_WORDS = new Set([
  "password", "passw0rd", "qwerty", "qwertyuiop", "asdfgh", "asdfghjkl", "zxcvbn", "zxcvbnm", "letmein", "welcome",
  "admin", "administrator", "login", "iloveyou", "monkey", "dragon", "master", "sunshine", "princess", "football",
  "cricket", "abcdef", "abcdefgh", "changeme", "secret", "india", "bharat", "indian", "namaste", "krishna", "shiva",
  "ganesh", "hanuman", "jaishreeram", "harharmahadev", "mahadev", "omnamahshivay", "rishikesh", "uttarakhand",
  "dehradun", "haridwar", "funova", "restaurant", "hotel", "hostel", "camp", "cafe", "pos", "billing", "manager",
  "owner", "cashier", "captain", "waiter", "staff", "user", "test", "demo",
]);

const lettersOnly = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const alnumOnly = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const charCount = (s: string) => [...s].length;

function isSequence(p: string): boolean {
  const codes = [...p].map((c) => c.codePointAt(0) as number);
  if (codes.length < 2) return false;
  const step = codes[1] - codes[0];
  return Math.abs(step) === 1 && codes.every((c, i) => i === 0 || c - codes[i - 1] === step);
}

function isRepeating(p: string): boolean {
  for (let size = 1; size <= 3; size++) {
    if (p.length >= size * 3 && p === p.slice(0, size).repeat(Math.ceil(p.length / size)).slice(0, p.length)) {
      return true;
    }
  }
  return false;
}

function contextWords(ctx: PasswordContext): string[] {
  const words = new Set<string>();
  const add = (source?: string) => {
    if (!source) return;
    for (const w of source.toLowerCase().split(/[^a-z0-9]+/)) if (w.length >= 4) words.add(w);
    const whole = alnumOnly(source);
    if (whole.length >= 4) words.add(whole);
  };
  add(ctx.email?.split("@")[0]);
  add(ctx.name);
  add(ctx.tenantName);
  return [...words];
}

/** The rules shown as a checklist. `personal` is only included when there is something to compare with. */
export function passwordChecks(password: string, ctx: PasswordContext = {}): PasswordCheck[] {
  const len = charCount(password);
  const hasContext = contextWords(ctx).length > 0;
  const lower = password.toLowerCase();
  const checks: PasswordCheck[] = [
    {
      id: "length",
      label: `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`,
      ok: len >= PASSWORD_MIN_LENGTH && len <= PASSWORD_MAX_LENGTH,
    },
    {
      id: "pattern",
      label: "No repeated or sequential characters (aaaa, 1234)",
      ok: len > 0 && !isSequence(password) && !isRepeating(password),
    },
    {
      id: "common",
      label: "Not a common password",
      ok: len > 0 && !COMMON_WORDS.has(lower) && !COMMON_WORDS.has(lettersOnly(password)),
    },
  ];
  if (hasContext) {
    const squashed = alnumOnly(password);
    checks.push({
      id: "personal",
      label: "Does not contain your name, email or business name",
      ok: len > 0 && !contextWords(ctx).some((w) => squashed.includes(w)),
    });
  }
  return checks;
}

export function isPasswordAcceptable(password: string, ctx: PasswordContext = {}): boolean {
  return passwordChecks(password, ctx).every((c) => c.ok);
}

export type StrengthScore = 0 | 1 | 2 | 3 | 4;

/**
 * 0 = empty, 1 = not accepted or very weak, 2 = okay, 3 = good, 4 = strong.
 * Length counts most (as the backend policy does); mixing character types adds a little.
 */
export function passwordStrength(password: string, ctx: PasswordContext = {}): { score: StrengthScore; label: string } {
  const len = charCount(password);
  if (len === 0) return { score: 0, label: "" };
  if (!isPasswordAcceptable(password, ctx)) return { score: 1, label: "Not accepted" };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  let score = 1;
  if (len >= 10) score = 2;
  if (len >= 12 && classes >= 2) score = 3;
  if (len >= 16 && classes >= 3) score = 4;
  if (len >= 20) score = 4;
  const labels = ["", "Weak", "Okay", "Good", "Strong"];
  return { score: score as StrengthScore, label: labels[score] };
}

const LOWER = "abcdefghijkmnopqrstuvwxyz"; // no l
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I, O
const DIGITS = "23456789"; // no 0, 1
const SYMBOLS = "!@#$%&*?";

function randomInt(max: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % max;
}

/** A random password that is easy to read aloud (no 0/O, 1/l/I) and passes the rules above. */
export function generatePassword(length = 16, ctx: PasswordContext = {}): string {
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  for (let attempt = 0; attempt < 20; attempt++) {
    const chars = [LOWER, UPPER, DIGITS, SYMBOLS].map((set) => set[randomInt(set.length)]);
    while (chars.length < length) chars.push(all[randomInt(all.length)]);
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const candidate = chars.join("");
    if (isPasswordAcceptable(candidate, ctx)) return candidate;
  }
  return Array.from({ length }, () => all[randomInt(all.length)]).join("");
}
