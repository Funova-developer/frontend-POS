"use client";

import { InputHTMLAttributes, ReactNode, useState } from "react";
import { FaEye, FaEyeSlash } from "react-icons/fa";

interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  leftIcon?: ReactNode;
  isInvalid?: boolean;
}

export default function PasswordInput({
  leftIcon,
  isInvalid = false,
  className = "",
  style,
  onKeyUp,
  onKeyDown,
  onBlur,
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const trackCaps = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") setCapsLock(e.getModifierState("CapsLock"));
  };

  return (
    <div>
      <div className="position-relative">
        {leftIcon && (
          <span
            className="position-absolute top-50 translate-middle-y d-flex align-items-center"
            style={{ left: 13, color: "var(--text-secondary)", pointerEvents: "none" }}
          >
            {leftIcon}
          </span>
        )}
        <input
          {...rest}
          type={visible ? "text" : "password"}
          aria-invalid={isInvalid || rest["aria-invalid"] ? true : undefined}
          onKeyUp={(e) => {
            trackCaps(e);
            onKeyUp?.(e);
          }}
          onKeyDown={(e) => {
            trackCaps(e);
            onKeyDown?.(e);
          }}
          onBlur={(e) => {
            setCapsLock(false);
            onBlur?.(e);
          }}
          className={`pos-input w-100 py-2 ${isInvalid ? "is-invalid" : ""} ${className}`}
          style={{
            paddingLeft: leftIcon ? 38 : 12,
            paddingRight: 38,
            ...style,
          }}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="btn btn-sm border-0 position-absolute top-50 translate-middle-y end-0 me-1 d-flex align-items-center justify-content-center"
          style={{ color: "var(--text-secondary)", width: 28, height: 28 }}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          {visible ? <FaEyeSlash size={14} /> : <FaEye size={14} />}
        </button>
      </div>
      {capsLock && (
        <div className="fv-hint mt-1" role="status" style={{ color: "var(--fv-amber)" }}>
          Caps Lock is on.
        </div>
      )}
    </div>
  );
}
