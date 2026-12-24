export type ValidationErrors<T extends string = string> = Partial<Record<T, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9\s-]{8,18}$/;
const PIN_RE = /^\d{4,8}$/;
const OTP_RE = /^\d{6}$/;

export function validateRequired(value: string, label: string, minLen = 1): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length < minLen) return `${label} must be at least ${minLen} characters.`;
  return undefined;
}

export function validateEmail(value: string, required = true): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return required ? "Email address is required." : undefined;
  if (!EMAIL_RE.test(trimmed)) return "Enter a valid email address (e.g. name@domain.com).";
  return undefined;
}

export function validatePhone(value: string, required = false): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return required ? "Phone number is required." : undefined;
  const digits = trimmed.replace(/\D/g, "");
  if (!PHONE_RE.test(trimmed) || digits.length < 10 || digits.length > 15) {
    return "Enter a valid phone number (10–15 digits, e.g. +919876543210).";
  }
  return undefined;
}

export function validatePassword(
  value: string,
  options: { required?: boolean; minLength?: number; maxLength?: number; label?: string } = {}
): string | undefined {
  const { required = true, minLength = 8, maxLength = 64, label = "Password" } = options;
  if (!value) return required ? `${label} is required.` : undefined;
  if (value.length < minLength) {
    return `${label} must be at least ${minLength} characters.`;
  }
  if (value.length > maxLength) {
    return `${label} must be at most ${maxLength} characters.`;
  }
  if (minLength >= 8) {
    if (/^(.)\1+$/.test(value)) {
      return `${label} cannot be all the same character.`;
    }
    if (/^(0123456789|12345678|87654321|abcdefgh|qwertyui)/i.test(value)) {
      return `${label} is too predictable. Choose something harder to guess.`;
    }
  }
  return undefined;
}

export function validatePin(value: string, required = true): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return required ? "Counter PIN is required." : undefined;
  if (!PIN_RE.test(trimmed)) return "Counter PIN must be 4 to 8 digits (numbers only).";
  if (/^(\d)\1+$/.test(trimmed)) {
    return "PIN cannot be all repeating digits.";
  }
  if (/^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210|2580)/.test(trimmed)) {
    return "PIN is too easy to guess. Choose a stronger PIN.";
  }
  return undefined;
}

export function validateOtp(value: string, label = "Verification code"): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required.`;
  if (!OTP_RE.test(trimmed)) return `${label} must be exactly 6 digits.`;
  return undefined;
}

export function validateTotp(value: string, label = "2FA code"): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length < 6 || trimmed.length > 12) {
    return `${label} must be 6 to 12 characters.`;
  }
  return undefined;
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}
