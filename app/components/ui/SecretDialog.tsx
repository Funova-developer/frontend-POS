"use client";

import { useEffect, useState } from "react";
import {
  FaCheck,
  FaCopy,
  FaDownload,
  FaKey,
  FaPrint,
  FaShieldAlt,
} from "react-icons/fa";
import { useToast } from "../../context/ToastContext";

export interface SecretDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  secretLabel?: string;
  secretValue?: string;
  codes?: string[];
  qrLink?: string;
  expiresAt?: string;
  note?: string;
  requireAcknowledge?: boolean;
  onClose: () => void;
}

export default function SecretDialog({
  open,
  title,
  subtitle,
  secretLabel = "One-Time Secret",
  secretValue,
  codes,
  qrLink,
  expiresAt,
  note = "Shown only once. Save or share it securely before closing.",
  requireAcknowledge = true,
  onClose,
}: SecretDialogProps) {
  const toast = useToast();
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !expiresAt) {
      const id = setTimeout(() => setSecondsLeft(null), 0);
      return () => clearTimeout(id);
    }
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(Number.isNaN(diff) ? null : diff);
    };
    const initId = setTimeout(update, 0);
    const timer = setInterval(update, 1000);
    return () => {
      clearTimeout(initId);
      clearInterval(timer);
    };
  }, [open, expiresAt]);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      setAcknowledged(false);
      setCopied(false);
    }, 0);
    return () => clearTimeout(id);
  }, [open]);

  if (!open) return null;

  const textToCopy = codes && codes.length > 0 ? codes.join("\n") : secretValue || "";

  const handleCopy = async () => {
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      toast.success("Copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Unable to copy automatically. Please copy manually.");
    }
  };

  const handleDownload = () => {
    if (!textToCopy) return;
    const blob = new Blob([`${title}\n\n${textToCopy}\n`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dineflow-secret.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", zIndex: 1080, backdropFilter: "blur(4px)" }}
      role="dialog"
      aria-modal="true"
    >
      <div className="pos-surface p-4 w-100" style={{ maxWidth: 500, boxShadow: "var(--shadow-md)" }}>
        <div className="d-flex align-items-center gap-2 mb-2">
          <div
            className="rounded-3 d-flex align-items-center justify-content-center"
            style={{ width: 38, height: 38, background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            {codes ? <FaShieldAlt size={17} /> : <FaKey size={16} />}
          </div>
          <div>
            <h5 className="fw-bold mb-0">{title}</h5>
            {subtitle && (
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{subtitle}</div>
            )}
          </div>
        </div>

        <div
          className="alert alert-warning py-2 px-3 my-3"
          style={{ fontSize: "0.8rem" }}
        >
          {note}
        </div>

        {secretValue && (
          <div className="pos-surface-muted p-3 text-center mb-3">
            <div className="text-uppercase fw-bold mb-1" style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>
              {secretLabel}
            </div>
            <div
              className="fw-bold tabular-nums user-select-all"
              style={{ fontSize: "1.65rem", letterSpacing: "0.1em", color: "var(--accent)" }}
            >
              {secretValue}
            </div>
            {secondsLeft !== null && (
              <div className="mt-1 tabular-nums" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                {secondsLeft > 0 ? `Expires in ${formatTimer(secondsLeft)}` : "Expired — generate a new code"}
              </div>
            )}
          </div>
        )}

        {qrLink && (
          <div className="pos-surface-muted p-2 px-3 mb-3" style={{ fontSize: "0.76rem" }}>
            <div className="fw-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
              Pairing QR Link
            </div>
            <code className="d-block text-break user-select-all">{qrLink}</code>
          </div>
        )}

        {codes && codes.length > 0 && (
          <div className="pos-surface-muted p-3 mb-3">
            <div className="text-uppercase fw-bold mb-2" style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>
              Recovery Codes ({codes.length})
            </div>
            <div className="row g-2">
              {codes.map((c) => (
                <div key={c} className="col-6">
                  <code
                    className="d-block text-center py-1 px-2 rounded-2 fw-semibold tabular-nums user-select-all"
                    style={{
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      color: "var(--text-primary)",
                      fontSize: "0.84rem",
                    }}
                  >
                    {c}
                  </code>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="d-flex flex-wrap gap-2 mb-3">
          <button
            type="button"
            onClick={handleCopy}
            className="pos-btn-icon px-3 py-2 d-inline-flex align-items-center gap-2 flex-grow-1 justify-content-center"
            style={{ fontSize: "0.82rem" }}
          >
            {copied ? <FaCheck size={12} className="text-success" /> : <FaCopy size={12} />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="pos-btn-icon px-3 py-2 d-inline-flex align-items-center gap-2"
            style={{ fontSize: "0.82rem" }}
          >
            <FaDownload size={12} />
            <span>Download</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="pos-btn-icon px-3 py-2 d-inline-flex align-items-center gap-2"
            style={{ fontSize: "0.82rem" }}
          >
            <FaPrint size={12} />
            <span>Print</span>
          </button>
        </div>

        {requireAcknowledge && (
          <label className="d-flex align-items-center gap-2 mb-3" style={{ fontSize: "0.82rem", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
            />
            <span>I have saved or shared this secret securely.</span>
          </label>
        )}

        <button
          type="button"
          disabled={requireAcknowledge && !acknowledged}
          onClick={onClose}
          className="pos-btn-primary w-100 py-2"
          style={{ height: 42 }}
        >
          Done
        </button>
      </div>
    </div>
  );
}
