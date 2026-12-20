"use client";

import { useState } from "react";
import { FaCheckCircle, FaCopy, FaMagic, FaRegCircle } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import {
  PASSWORD_MAX_LENGTH,
  PasswordContext,
  generatePassword,
  passwordChecks,
  passwordStrength,
} from "../../lib/password";
import PasswordInput from "../PasswordInput";
import Button from "./Button";
import FormField from "./FormField";

interface PasswordFieldProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  /** "new-password" when choosing a password, "current-password" when signing in or confirming. */
  autoComplete?: "new-password" | "current-password";
  placeholder?: string;
  error?: string | null;
  required?: boolean;
  hint?: string;
  /** Live strength bar + rule checklist. Use when CHOOSING a password. */
  showStrength?: boolean;
  /** "Suggest a strong password" button (also offers copy). Use when an admin sets a password for someone. */
  allowGenerate?: boolean;
  /** Name, email, business name: the password may not contain them (same rule as the server). */
  context?: PasswordContext;
  autoFocus?: boolean;
  name?: string;
}

/** Password input with show/hide, caps-lock hint and, when choosing a password, strength meter, rules and a generator. */
export default function PasswordField({
  label = "Password",
  value,
  onChange,
  autoComplete = "current-password",
  placeholder,
  error,
  required = true,
  hint,
  showStrength = false,
  allowGenerate = false,
  context,
  autoFocus,
  name,
}: PasswordFieldProps) {
  const toast = useToast();
  const [touched, setTouched] = useState(false);
  const { score, label: strengthLabel } = passwordStrength(value, context);
  const checks = passwordChecks(value, context);

  const suggest = () => {
    onChange(generatePassword(16, context));
    setTouched(true);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Password copied.");
    } catch {
      toast.error("Could not copy automatically. Select the text and copy it.");
    }
  };

  return (
    <FormField label={label} required={required} error={error} hint={hint}>
      {(p) => (
        <>
          <PasswordInput
            {...p}
            name={name}
            value={value}
            autoFocus={autoFocus}
            autoComplete={autoComplete}
            maxLength={PASSWORD_MAX_LENGTH + 16}
            placeholder={placeholder}
            isInvalid={Boolean(error)}
            onChange={(e) => {
              onChange(e.target.value);
              setTouched(true);
            }}
          />
          {showStrength && (touched || value) && (
            <div>
              <div className="fv-meter" data-score={score} aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="d-flex justify-content-between align-items-center mt-1">
                <span className="fv-hint" aria-live="polite">
                  {strengthLabel ? `Strength: ${strengthLabel}` : "Choose a password"}
                </span>
              </div>
              <ul className="fv-rules" aria-label="Password rules">
                {checks.map((c) => (
                  <li key={c.id} data-ok={c.ok}>
                    {c.ok ? <FaCheckCircle size={12} aria-hidden="true" /> : <FaRegCircle size={12} aria-hidden="true" />}
                    <span>
                      {c.label}
                      <span className="fv-sr-only">{c.ok ? " (done)" : " (not met yet)"}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="fv-hint mt-1">Longer is stronger. We also reject passwords found in known data breaches.</div>
            </div>
          )}
          {allowGenerate && (
            <div className="d-flex flex-wrap gap-2 mt-1">
              <Button size="sm" variant="soft" leftIcon={<FaMagic size={12} />} onClick={suggest}>
                Suggest a strong password
              </Button>
              {value && (
                <Button size="sm" variant="ghost" leftIcon={<FaCopy size={12} />} onClick={copy}>
                  Copy
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </FormField>
  );
}
