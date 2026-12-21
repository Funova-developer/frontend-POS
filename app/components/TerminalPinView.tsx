"use client";

import Select from "./ui/Select";
import { useCallback, useEffect, useState } from "react";
import {
  FaArrowLeft,
  FaBackspace,
  FaCheckCircle,
  FaDesktop,
  FaKey,
  FaLock,
  FaSyncAlt,
  FaUnlink,
  FaUserTie,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi } from "../lib/api/authApi";
import {
  deviceAuthApi,
  DeviceKind,
  DeviceStaffItem,
} from "../lib/api/deviceAuthApi";
import { ApiError } from "../lib/apiClient";
import {
  generateTerminalKeyPair,
  signTerminalChallenge,
  StoredTerminalState,
  terminalStorage,
} from "../lib/terminalCrypto";

const APP_VERSION = "1.0.0";

interface TerminalPinViewProps {
  onBackToEmailLogin: () => void;
  onPinLoginSuccess: () => void;
}

function isVersionNewer(minVersion?: string | null, current = APP_VERSION): boolean {
  if (!minVersion) return false;
  const a = minVersion.split(".").map((n) => parseInt(n, 10) || 0);
  const b = current.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

export default function TerminalPinView({
  onBackToEmailLogin,
  onPinLoginSuccess,
}: TerminalPinViewProps) {
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [terminal, setTerminal] = useState<StoredTerminalState | null>(() =>
    terminalStorage.get()
  );
  const [pairTab, setPairTab] = useState<"claim" | "request">("claim");
  const [pairCode, setPairCode] = useState("");
  const [requestName, setRequestName] = useState("Counter POS #1");
  const [requestKind, setRequestKind] = useState<DeviceKind>("pos");
  const [pendingRequest, setPendingRequest] = useState<{
    request_id?: string;
    code: string;
    publicKeyPem: string;
    privateKeyJwk: JsonWebKey;
  } | null>(null);

  const [loadingTerminal, setLoadingTerminal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updateRequiredMsg, setUpdateRequiredMsg] = useState<string | null>(null);

  // PIN screen state
  const [staffList, setStaffList] = useState<DeviceStaffItem[]>([]);
  const [pinLength, setPinLength] = useState(6);
  const [pinMode, setPinMode] = useState<"pin_only" | "name_pin">("pin_only");
  const [selectedStaff, setSelectedStaff] = useState<DeviceStaffItem | null>(null);
  const [showStaffPicker, setShowStaffPicker] = useState(false);
  const [pinValue, setPinValue] = useState("");
  const [lockCountdown, setLockCountdown] = useState(0);

  // Forced PIN change state
  const [mustChangePin, setMustChangePin] = useState(false);
  const [currentPinForChange, setCurrentPinForChange] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");

  useEffect(() => {
    if (lockCountdown <= 0) return;
    const t = setInterval(() => {
      setLockCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [lockCountdown]);

  const handleWipeTerminal = useCallback(
    async (token?: string) => {
      if (token) {
        try {
          await deviceAuthApi.confirmWipe(token);
        } catch {
          // Ignore network errors during wipe confirmation
        }
      }
      terminalStorage.clear();
      setTerminal(null);
      setStaffList([]);
      setSelectedStaff(null);
      setPinValue("");
      toast.error("This terminal was revoked or wiped by an administrator.");
    },
    [toast]
  );

  const ensureTerminalAuthAndStaff = useCallback(
    async (state: StoredTerminalState) => {
      setLoadingTerminal(true);
      setErrorMsg(null);
      setUpdateRequiredMsg(null);
      try {
        let token = state.terminal_token;
        if (!terminalStorage.hasValidToken() || !token) {
          const challenge = await deviceAuthApi.getChallenge(state.device_id);
          const msgToSign = `${challenge.message_prefix}:${state.device_id}:${challenge.challenge_id}:${challenge.nonce}`;
          const signature = await signTerminalChallenge(
            state.private_key_jwk,
            msgToSign
          );
          const tokenRes = await deviceAuthApi.exchangeTerminalToken({
            device_id: state.device_id,
            challenge_id: challenge.challenge_id,
            signature,
            app_version: APP_VERSION,
            os_version: typeof navigator !== "undefined" ? navigator.platform : "web",
          });

          if (tokenRes.wipe_required) {
            await handleWipeTerminal(tokenRes.terminal_token);
            return;
          }
          if (isVersionNewer(tokenRes.min_app_version)) {
            setUpdateRequiredMsg(
              `App update required (minimum version ${tokenRes.min_app_version}). Please update this terminal.`
            );
            return;
          }

          token = tokenRes.terminal_token;
          terminalStorage.updateToken(token, tokenRes.expires_in ?? 3600);
          setTerminal(terminalStorage.get());
        }

        const staffRes = await deviceAuthApi.getDeviceStaff(token);
        const list = staffRes.staff || staffRes.data || [];
        setStaffList(list);
        if (staffRes.pin_length) setPinLength(staffRes.pin_length);
        if (staffRes.pin_mode) setPinMode(staffRes.pin_mode);
      } catch (err) {
        if (err instanceof ApiError && err.code === "DEVICE_REVOKED") {
          await handleWipeTerminal(state.terminal_token);
          return;
        }
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : "Failed to authenticate paired terminal."
        );
      } finally {
        setLoadingTerminal(false);
      }
    },
    [handleWipeTerminal]
  );

  const terminalDeviceId = terminal?.device_id;
  useEffect(() => {
    if (!terminalDeviceId) return;
    const id = setTimeout(() => {
      const current = terminalStorage.get();
      if (current) {
        void ensureTerminalAuthAndStaff(current);
      }
    }, 0);
    return () => clearTimeout(id);
  }, [terminalDeviceId, ensureTerminalAuthAndStaff]);

  // Poll pending pairing request
  useEffect(() => {
    if (!pendingRequest) return;
    const interval = setInterval(async () => {
      try {
        const res = await deviceAuthApi.pollPairingStatus({
          request_id: pendingRequest.request_id,
          code: pendingRequest.code,
        });
        if (res.status === "approved" && res.device_id) {
          const nextState: StoredTerminalState = {
            device_id: res.device_id,
            outlet_id: res.outlet?.id || res.outlet_id,
            outlet_name: res.outlet?.name,
            tenant_id: res.tenant?.id || res.tenant_id,
            series_no: res.series_no,
            kind: requestKind,
            device_name: requestName,
            policy: res.policy,
            public_key_pem: pendingRequest.publicKeyPem,
            private_key_jwk: pendingRequest.privateKeyJwk,
          };
          terminalStorage.set(nextState);
          setPendingRequest(null);
          setTerminal(nextState);
          toast.success("Terminal approved and paired!");
        } else if (
          res.status === "expired" ||
          res.status === "rejected" ||
          res.status === "cancelled"
        ) {
          setPendingRequest(null);
          setErrorMsg(`Pairing request ${res.status}. Please request a new code.`);
        }
      } catch {
        // Keep polling on transient errors
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [pendingRequest, requestKind, requestName, toast]);

  const handleClaimPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pairCode.trim().toUpperCase();
    if (!cleaned) {
      setErrorMsg("Enter the pairing code generated by a manager.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const { publicKeyPem, privateKeyJwk } = await generateTerminalKeyPair();
      const res = await deviceAuthApi.claimPairing({
        code: cleaned,
        public_key: publicKeyPem,
        platform: typeof navigator !== "undefined" ? navigator.platform : "web",
        app_version: APP_VERSION,
      });
      const nextState: StoredTerminalState = {
        device_id: res.device_id,
        outlet_id: res.outlet?.id || res.outlet_id,
        outlet_name: res.outlet?.name,
        tenant_id: res.tenant?.id || res.tenant_id,
        series_no: res.series_no,
        policy: res.policy,
        public_key_pem: publicKeyPem,
        private_key_jwk: privateKeyJwk,
      };
      terminalStorage.set(nextState);
      setPairCode("");
      setTerminal(nextState);
      toast.success("Terminal paired successfully.");
    } catch (err) {
      if (err instanceof ApiError && err.code === "DEVICE_LIMIT_REACHED") {
        setErrorMsg(
          `${err.message} Remove an unused terminal in POS Devices first.`
        );
      } else {
        setErrorMsg(
          err instanceof ApiError ? err.message : "Failed to pair terminal."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const { publicKeyPem, privateKeyJwk } = await generateTerminalKeyPair();
      const res = await deviceAuthApi.requestPairing({
        name: requestName.trim() || undefined,
        kind: requestKind,
        public_key: publicKeyPem,
        platform: typeof navigator !== "undefined" ? navigator.platform : "web",
        app_version: APP_VERSION,
      });
      setPendingRequest({
        request_id: res.request_id || res.id,
        code: res.code,
        publicKeyPem,
        privateKeyJwk,
      });
      toast.success("Pairing request created. Ask a manager to approve it.");
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Failed to request pairing."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const submitPin = useCallback(
    async (pinToSubmit: string) => {
      if (!terminal?.terminal_token) return;
      if ((pinMode === "name_pin" || selectedStaff?.requires_name) && !selectedStaff) {
        setShowStaffPicker(true);
        setErrorMsg("Select your name first before entering your PIN.");
        return;
      }

      setSubmitting(true);
      setErrorMsg(null);
      try {
        const res = await deviceAuthApi.pinLogin(terminal.terminal_token, {
          pin: pinToSubmit,
          ...(selectedStaff ? { user_id: selectedStaff.id } : {}),
        });

        if (res.pin_must_change) {
          setCurrentPinForChange(pinToSubmit);
          setMustChangePin(true);
          setPinValue("");
          toast.success("Please choose a new personal PIN to continue.");
        } else {
          await refreshUser();
          toast.success("Signed in via terminal PIN.");
          onPinLoginSuccess();
        }
      } catch (err) {
        setPinValue("");
        if (err instanceof ApiError && err.code === "DEVICE_REVOKED") {
          await handleWipeTerminal(terminal.terminal_token);
          return;
        }
        if (err instanceof ApiError && err.code === "USER_REQUIRED") {
          setShowStaffPicker(true);
          setErrorMsg("Please select your name from the staff list, then enter your PIN.");
        } else if (err instanceof ApiError && err.status === 429) {
          const details = err.details as { retry_after_seconds?: number } | null;
          setLockCountdown(Number(details?.retry_after_seconds || 30));
          setErrorMsg(err.message);
        } else {
          setErrorMsg(
            err instanceof ApiError ? err.message : "Invalid PIN. Try again."
          );
        }
      } finally {
        setSubmitting(false);
      }
    },
    [
      terminal,
      pinMode,
      selectedStaff,
      refreshUser,
      onPinLoginSuccess,
      handleWipeTerminal,
      toast,
    ]
  );

  const handleDigitPress = (digit: string) => {
    if (submitting || lockCountdown > 0) return;
    if (pinValue.length >= pinLength) return;
    const next = pinValue + digit;
    setPinValue(next);
    if (next.length === pinLength) {
      void submitPin(next);
    }
  };

  const handleChangeForcedPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!new RegExp(`^\\d{${pinLength}}$`).test(newPin.trim())) {
      setErrorMsg(`New PIN must be exactly ${pinLength} digits.`);
      return;
    }
    if (newPin !== confirmNewPin) {
      setErrorMsg("PINs do not match.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await authApi.changePin({
        current_pin: currentPinForChange,
        new_pin: newPin.trim(),
      });
      await refreshUser();
      setMustChangePin(false);
      toast.success("Personal PIN updated.");
      onPinLoginSuccess();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Unable to update PIN."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <button
          type="button"
          onClick={onBackToEmailLogin}
          className="btn btn-sm border-0 p-0 d-inline-flex align-items-center gap-2"
          style={{ color: "var(--text-secondary)", fontSize: "0.82rem" }}
        >
          <FaArrowLeft size={11} />
          <span>Back to Staff Email Sign-In</span>
        </button>

        {terminal && (
          <button
            type="button"
            onClick={() => {
              terminalStorage.clear();
              setTerminal(null);
              setStaffList([]);
              setSelectedStaff(null);
              setPinValue("");
              setMustChangePin(false);
              setErrorMsg(null);
            }}
            className="btn btn-link p-0 border-0 text-decoration-none d-inline-flex align-items-center gap-1 text-danger"
            style={{ fontSize: "0.78rem" }}
          >
            <FaUnlink size={11} />
            <span>Unpair Terminal</span>
          </button>
        )}
      </div>

      {/* UNPAIRED: Pair Terminal */}
      {!terminal && (
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <FaDesktop size={18} style={{ color: "var(--accent)" }} />
            <h1 className="h4 fw-bold mb-0">Pair POS Terminal</h1>
          </div>
          <p className="mb-3" style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
            Connect this browser/terminal to an outlet once so staff can sign in with their PIN.
          </p>

          <div
            className="pos-surface-muted p-1 d-grid mb-3"
            style={{ gridTemplateColumns: "1fr 1fr", gap: 4 }}
          >
            <button
              type="button"
              onClick={() => {
                setPairTab("claim");
                setErrorMsg(null);
              }}
              className="btn btn-sm border-0 py-1 fw-medium"
              style={{
                borderRadius: 6,
                background: pairTab === "claim" ? "var(--bg-surface)" : "transparent",
                color: pairTab === "claim" ? "var(--text-primary)" : "var(--text-secondary)",
              }}
            >
              Enter Pairing Code
            </button>
            <button
              type="button"
              onClick={() => {
                setPairTab("request");
                setErrorMsg(null);
              }}
              className="btn btn-sm border-0 py-1 fw-medium"
              style={{
                borderRadius: 6,
                background: pairTab === "request" ? "var(--bg-surface)" : "transparent",
                color: pairTab === "request" ? "var(--text-primary)" : "var(--text-secondary)",
              }}
            >
              Request Approval
            </button>
          </div>

          {errorMsg && (
            <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
              {errorMsg}
            </div>
          )}

          {pairTab === "claim" ? (
            <form onSubmit={handleClaimPairing}>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Pairing Code</label>
                <input
                  type="text"
                  value={pairCode}
                  onChange={(e) => setPairCode(e.target.value.toUpperCase())}
                  placeholder="e.g. K7QM-4TXD"
                  className="pos-input w-100 px-3 py-2 tabular-nums text-uppercase"
                  style={{ fontSize: "0.95rem", letterSpacing: "0.08em" }}
                />
                <div className="mt-1" style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  Generate a code in Back Office → POS Devices.
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="pos-btn-primary w-100 py-2"
                style={{ height: 44 }}
              >
                {submitting ? "Pairing..." : "Pair Terminal"}
              </button>
            </form>
          ) : pendingRequest ? (
            <div className="pos-surface-muted p-4 text-center">
              <div className="small fw-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
                Share this code with your Manager:
              </div>
              <div
                className="fw-bold tabular-nums my-2"
                style={{ fontSize: "1.8rem", letterSpacing: "0.14em", color: "var(--accent)" }}
              >
                {pendingRequest.code}
              </div>
              <div className="d-flex align-items-center justify-content-center gap-2 text-muted small">
                <span className="spinner-border spinner-border-sm" role="status" />
                <span>Waiting for manager approval...</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingRequest(null)}
                className="btn btn-link btn-sm mt-3 text-decoration-none"
              >
                Cancel request
              </button>
            </div>
          ) : (
            <form onSubmit={handleRequestPairing}>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Terminal Name</label>
                <input
                  type="text"
                  value={requestName}
                  onChange={(e) => setRequestName(e.target.value)}
                  className="pos-input w-100 px-3 py-2"
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Terminal Kind</label>
                <Select
                  value={requestKind}
                  onChange={(e) => setRequestKind(e.target.value as DeviceKind)}
                  className="w-100"
                >
                  <option value="pos">POS Counter</option>
                  <option value="waiter">Waiter / Captain</option>
                  <option value="kds">Kitchen Display (KDS)</option>
                  <option value="kiosk">Self-Service Kiosk</option>
                  <option value="manager">Manager Station</option>
                  <option value="hub">Print Hub</option>
                </Select>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="pos-btn-primary w-100 py-2"
                style={{ height: 44 }}
              >
                {submitting ? "Requesting..." : "Get Approval Code"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* PAIRED: Update Required */}
      {terminal && updateRequiredMsg && (
        <div className="alert alert-warning mb-0">
          <div className="fw-semibold mb-1">Terminal Update Required</div>
          <div className="small">{updateRequiredMsg}</div>
        </div>
      )}

      {/* PAIRED: Forced PIN Change */}
      {terminal && !updateRequiredMsg && mustChangePin && (
        <form onSubmit={handleChangeForcedPin}>
          <div className="d-flex align-items-center gap-2 mb-2">
            <FaKey size={16} style={{ color: "var(--accent)" }} />
            <h1 className="h4 fw-bold mb-0">Choose Your Own PIN</h1>
          </div>
          <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            Your first PIN was set by a manager. Choose a personal {pinLength}-digit PIN to continue.
          </p>

          {errorMsg && (
            <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
              {errorMsg}
            </div>
          )}

          <div className="mb-3">
            <label className="form-label small fw-semibold">New {pinLength}-Digit PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={pinLength}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
              className="pos-input w-100 px-3 py-2 tabular-nums"
              placeholder={`Enter ${pinLength} digits`}
            />
          </div>
          <div className="mb-4">
            <label className="form-label small fw-semibold">Confirm New PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={pinLength}
              value={confirmNewPin}
              onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, ""))}
              className="pos-input w-100 px-3 py-2 tabular-nums"
              placeholder={`Re-enter ${pinLength} digits`}
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="pos-btn-primary w-100 py-2"
            style={{ height: 44 }}
          >
            {submitting ? "Saving PIN..." : "Save PIN & Enter"}
          </button>
        </form>
      )}

      {/* PAIRED: Daily PIN Pad */}
      {terminal && !updateRequiredMsg && !mustChangePin && (
        <div>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div>
              <div className="d-flex align-items-center gap-2">
                <FaLock size={15} style={{ color: "var(--accent)" }} />
                <h1 className="h4 fw-bold mb-0">Terminal PIN Sign-In</h1>
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                {terminal.outlet_name || "Paired Outlet"} ·{" "}
                {terminal.series_no || terminal.device_id.slice(0, 8)}
              </div>
            </div>

            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                onClick={() => void ensureTerminalAuthAndStaff(terminal)}
                disabled={loadingTerminal}
                className="pos-btn-icon px-2 py-1 d-inline-flex align-items-center gap-1"
                style={{ fontSize: "0.76rem" }}
                title="Refresh staff list"
              >
                <FaSyncAlt size={10} className={loadingTerminal ? "fa-spin" : ""} />
              </button>
              <button
                type="button"
                onClick={() => setShowStaffPicker((v) => !v)}
                className="pos-btn-icon px-2 py-1 d-inline-flex align-items-center gap-1"
                style={{ fontSize: "0.78rem" }}
              >
                <FaUserTie size={11} />
                <span>{selectedStaff ? selectedStaff.name : "Manager / Owner"}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
              {errorMsg}
            </div>
          )}

          {lockCountdown > 0 && (
            <div className="alert alert-warning py-2 px-3 mb-3 tabular-nums" style={{ fontSize: "0.82rem" }}>
              Too many wrong PINs. Try again in <strong>{lockCountdown}s</strong>.
            </div>
          )}

          {/* Optional Staff Picker */}
          {(showStaffPicker || pinMode === "name_pin") && (
            <div className="pos-surface-muted p-2 mb-3">
              <div className="d-flex justify-content-between align-items-center px-1 mb-2">
                <span className="small fw-semibold">Select Staff Member</span>
                {selectedStaff && (
                  <button
                    type="button"
                    onClick={() => setSelectedStaff(null)}
                    className="btn btn-link btn-sm p-0 text-decoration-none"
                    style={{ fontSize: "0.74rem" }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="d-flex flex-wrap gap-1">
                {staffList.length === 0 ? (
                  <span className="small text-muted px-1">No staff loaded yet.</span>
                ) : (
                  staffList.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setSelectedStaff(st);
                        setShowStaffPicker(false);
                        setErrorMsg(null);
                      }}
                      className={`pos-pill ${selectedStaff?.id === st.id ? "active" : ""}`}
                      style={{ fontSize: "0.76rem" }}
                    >
                      {st.name}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* PIN Dots Display */}
          <div className="d-flex justify-content-center gap-2 my-4">
            {Array.from({ length: pinLength }).map((_, idx) => {
              const filled = idx < pinValue.length;
              return (
                <div
                  key={idx}
                  className="rounded-circle d-flex align-items-center justify-content-center"
                  style={{
                    width: 18,
                    height: 18,
                    border: `2px solid ${filled ? "var(--accent)" : "var(--border-color)"}`,
                    backgroundColor: filled ? "var(--accent)" : "transparent",
                    transition: "all 0.12s ease",
                  }}
                />
              );
            })}
          </div>

          {/* Numeric Keypad */}
          <div
            className="d-grid gap-2 mx-auto"
            style={{ gridTemplateColumns: "repeat(3, 1fr)", maxWidth: 290 }}
          >
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                type="button"
                disabled={submitting || lockCountdown > 0}
                onClick={() => handleDigitPress(d)}
                className="pos-btn-icon py-3 fw-bold tabular-nums"
                style={{ fontSize: "1.1rem" }}
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              disabled={submitting || lockCountdown > 0}
              onClick={() => setPinValue("")}
              className="pos-btn-icon py-3 small fw-semibold"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={submitting || lockCountdown > 0}
              onClick={() => handleDigitPress("0")}
              className="pos-btn-icon py-3 fw-bold tabular-nums"
              style={{ fontSize: "1.1rem" }}
            >
              0
            </button>
            <button
              type="button"
              disabled={submitting || lockCountdown > 0}
              onClick={() => setPinValue((p) => p.slice(0, -1))}
              className="pos-btn-icon py-3 d-flex align-items-center justify-content-center"
              aria-label="Backspace"
            >
              <FaBackspace size={16} />
            </button>
          </div>

          <button
            type="button"
            disabled={submitting || lockCountdown > 0 || pinValue.length < pinLength}
            onClick={() => void submitPin(pinValue)}
            className="pos-btn-primary w-100 py-2 mt-3 d-flex align-items-center justify-content-center gap-2"
            style={{ height: 44 }}
          >
            <FaCheckCircle size={14} />
            <span>{submitting ? "Signing in..." : "Unlock Terminal"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
