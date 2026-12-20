"use client";

import { ButtonHTMLAttributes, ReactNode, forwardRef } from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "soft"
  | "ghost"
  | "danger"
  | "danger-soft"
  | "success"
  | "success-soft"
  | "warning"
  | "warning-soft";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, blocks clicks and keeps the button width. */
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  block?: boolean;
  /** Square button that holds only an icon. Give it an aria-label. */
  iconOnly?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "primary",
    size = "md",
    loading = false,
    leftIcon,
    rightIcon,
    block = false,
    iconOnly = false,
    disabled,
    className = "",
    type = "button",
    children,
    ...rest
  },
  ref
) {
  const classes = [
    "fv-btn",
    variant !== "primary" ? `fv-btn-${variant}` : "",
    size !== "md" ? `fv-btn-${size}` : "",
    block ? "fv-btn-block" : "",
    iconOnly ? "fv-btn-icon" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="fv-spinner" aria-hidden="true" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
});

export default Button;
