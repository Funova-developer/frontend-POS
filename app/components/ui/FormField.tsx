"use client";

import { ReactNode, useId } from "react";

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
}

interface FormFieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  /** Shows "(optional)" next to the label. */
  optional?: boolean;
  className?: string;
  /** Pass the control, or a function that receives the id / aria props to spread on it. */
  children: ReactNode | ((props: FieldControlProps) => ReactNode);
}

/**
 * Label + control + hint + error, wired together so screen readers read them as one
 * and clicking the label focuses the input.
 *   <FormField label="Email" required error={err}>{(p) => <input className="fv-input" {...p} />}</FormField>
 */
export default function FormField({ label, hint, error, required, optional, className = "", children }: FormFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  const controlProps: FieldControlProps = {
    id,
    "aria-describedby": describedBy,
    "aria-invalid": error ? true : undefined,
    "aria-required": required ? true : undefined,
  };

  return (
    <div className={`fv-field ${className}`}>
      <label className="fv-label" htmlFor={id}>
        {label}
        {required && <span className="fv-req" aria-hidden="true">*</span>}
        {optional && !required && <span className="fv-opt">(optional)</span>}
      </label>
      {typeof children === "function" ? children(controlProps) : children}
      {hint && !error && (
        <div id={hintId} className="fv-hint">
          {hint}
        </div>
      )}
      {error && (
        <div id={errorId} className="fv-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
