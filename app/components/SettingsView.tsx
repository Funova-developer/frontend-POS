"use client";

import Link from "next/link";
import { FaBell, FaCheck, FaExternalLinkAlt, FaRedo, FaServer, FaSlidersH } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useBranch } from "../context/BranchContext";
import { DensityMode, TOAST_POSITIONS, ToastPosition, usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { LANDING_OPTIONS, NavPageId, PAGE_PATH } from "../data/navData";
import { API_BASE_URL } from "../lib/apiClient";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import BillSettings from "./settings/BillSettings";
import Seg from "./settings/Seg";
import Button from "./ui/Button";
import Select from "./ui/Select";

type Tab = "me" | "bill" | "workspace";

const POSITION_NAME: Record<ToastPosition, string> = {
  "top-left": "Top left", "top-center": "Top middle", "top-right": "Top right",
  "bottom-left": "Bottom left", "bottom-center": "Bottom middle", "bottom-right": "Bottom right",
};

const ADMIN_PERMS = ["mfa.policy.manage", "session.policy.manage", "device.policy.manage", "audit.policy.manage", "org.manage", "user.manage", "device.manage", "device.view"];

export default function SettingsView() {
  const { canAnywhere } = useAuth();
  const { activeId } = useBranch();
  const showBill = canAnywhere("bill.view");
  const showWorkspace = ADMIN_PERMS.some((p) => canAnywhere(p));
  const tabs: { id: Tab; label: string }[] = [
    { id: "me", label: "My preferences" },
    ...(showBill ? [{ id: "bill" as Tab, label: "Bill and receipt" }] : []),
    ...(showWorkspace ? [{ id: "workspace" as Tab, label: "Workspace" }] : []),
  ];
  const [tab, setTab] = useTabParam(tabs.map((t) => t.id) as readonly Tab[], "me");
  const { resetPrefs } = usePreferences();
  const toast = useToast();

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Settings"
        title="Settings"
        subtitle="Your own preferences, and how the bill looks at the branch you picked at the top."
        icon={<FaSlidersH size={11} />}
        actions={tab === "me" ? (
          <Button variant="secondary" size="sm" leftIcon={<FaRedo size={11} />} onClick={() => { resetPrefs(); toast.success("Your preferences are back to the standard ones."); }}>
            Reset my preferences
          </Button>
        ) : undefined}
      />
      {tabs.length > 1 && (
        <div className="fv-tabs" role="tablist" aria-label="Settings sections">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`fv-tab ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
      )}
      {tab === "me" && <MyPreferences />}
      {tab === "bill" && showBill && <BillSettings key={activeId} />}
      {tab === "workspace" && showWorkspace && <Workspace />}
    </div>
  );
}

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
      <div style={{ maxWidth: 420 }}>
        <div className="fw-semibold" style={{ fontSize: "0.88rem" }}>{title}</div>
        <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>{hint}</div>
      </div>
      <div>{children}</div>
    </div>
  );
}

function MyPreferences() {
  const { canAnywhere } = useAuth();
  const { prefs, updatePrefs } = usePreferences();
  const toast = useToast();
  const canLook = canAnywhere("theme.personal") || canAnywhere("theme.outlet.manage") || canAnywhere("theme.business.manage");

  const showTest = (pos: ToastPosition) => {
    updatePrefs({ toastPosition: pos });
    toast.info("This is where messages will appear.");
  };

  return (
    <div className="row g-4">
      <div className="col-12 col-lg-7 d-flex flex-column gap-4">
        <section className="pos-surface p-3 p-md-4">
          <h3 className="h6 fw-bold mb-3">Screen and layout</h3>
          <div className="d-flex flex-column gap-4">
            <Row title="Side menu" hint="Show full names, or only icons to leave more room.">
              <Seg value={prefs.sidebarCollapsed ? "c" : "e"} onChange={(v) => updatePrefs({ sidebarCollapsed: v === "c" })} label="Side menu" options={[{ id: "e", name: "Full" }, { id: "c", name: "Icons only" }]} />
            </Row>
            <Row title="Table spacing" hint="Tighter rows fit more on the screen in Staff, Invites and Audit.">
              <Seg value={prefs.density} onChange={(v) => updatePrefs({ density: v as DensityMode })} label="Table spacing" options={[{ id: "comfortable", name: "Comfortable" }, { id: "compact", name: "Compact" }]} />
            </Row>
            <Row title="Colours and look" hint="Light or dark is the sun and moon button at the top. Brand colour and finish are on the Appearance page.">
              {canLook ? <Link href={PAGE_PATH.appearance} className="btn btn-sm pos-btn-primary px-3">Open Appearance</Link> : <span style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>Your manager chooses the look</span>}
            </Row>
          </div>
        </section>

        <section className="pos-surface p-3 p-md-4">
          <h3 className="h6 fw-bold mb-3 d-flex align-items-center gap-2"><FaCheck size={13} style={{ color: "var(--accent)" }} /><span>When you sign in</span></h3>
          <div className="row g-3">
            <div className="col-12 col-md-6">
              <label className="small fw-semibold mb-1 d-block" htmlFor="landing">Page to open first</label>
              <Select id="landing" value={prefs.defaultPage} onValueChange={(v) => { updatePrefs({ defaultPage: v as NavPageId }); toast.success("Start page updated."); }} options={LANDING_OPTIONS.map((o) => ({ value: o.id, label: o.label }))} />
            </div>
            <div className="col-12 col-md-6">
              <label className="small fw-semibold mb-1 d-block" htmlFor="devname">Name of this computer</label>
              <input id="devname" className="fv-input" value={prefs.defaultDeviceName} onChange={(e) => updatePrefs({ defaultDeviceName: e.target.value })} />
              <div className="small text-secondary mt-1">Used when you add this computer as a counter.</div>
            </div>
          </div>
        </section>
      </div>

      <div className="col-12 col-lg-5">
        <section className="pos-surface p-3 p-md-4">
          <h3 className="h6 fw-bold mb-1 d-flex align-items-center gap-2"><FaBell size={13} style={{ color: "var(--accent)" }} /><span>Where messages appear</span></h3>
          <div className="small text-secondary mb-3">Choose a corner. A test message shows there as soon as you pick. On a phone, messages always sit at the bottom.</div>
          <div className="df-toastpos" role="radiogroup" aria-label="Message position">
            {TOAST_POSITIONS.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={prefs.toastPosition === p} className={`df-toastpos-btn ${prefs.toastPosition === p ? "is-on" : ""}`} onClick={() => showTest(p)}>
                <span className={`df-toastpos-dot df-toastpos-${p}`} aria-hidden="true" />
                <span>{POSITION_NAME[p]}</span>
              </button>
            ))}
          </div>
          <div className="mt-3"><Button variant="secondary" size="sm" onClick={() => toast.success("Test message: all good.")}>Show a test message</Button></div>
        </section>
      </div>
    </div>
  );
}

function Workspace() {
  const { hasPerm } = useAuth();
  const sign = hasPerm("device.view") || hasPerm("session.policy.manage") || hasPerm("device.policy.manage");
  return (
    <div className="row g-4">
      {sign && (
        <div className="col-12 col-lg-6">
          <section className="pos-surface p-3 p-md-4 h-100">
            <h3 className="h6 fw-bold mb-1">Counters and sign-in</h3>
            <div className="small text-secondary mb-3">The rules every counter, handheld and website sign-in follows: PIN length, screen lock, how long a counter works offline.</div>
            <div className="d-flex flex-wrap gap-2">
              <Link href="/security?tab=policies" className="btn btn-sm btn-outline-secondary">Counter and sign-in rules</Link>
              <Link href="/devices" className="btn btn-sm btn-outline-secondary">Counters &amp; devices</Link>
              <Link href="/devices?tab=pins" className="btn btn-sm btn-outline-secondary">Counter PINs</Link>
            </div>
          </section>
        </div>
      )}
      <div className="col-12 col-lg-6">
        <section className="pos-surface p-3 p-md-4 h-100">
          <h3 className="h6 fw-bold mb-1 d-flex align-items-center gap-2"><FaServer size={14} style={{ color: "var(--accent)" }} /><span>For your technical person</span></h3>
          <div className="small text-secondary mb-3">The server this website talks to, and its full list of functions for developers.</div>
          <div className="pos-surface-muted p-3 mb-3" style={{ fontSize: "0.82rem" }}><code className="d-block text-break">{API_BASE_URL}</code></div>
          <a href="http://localhost:4000/docs" target="_blank" rel="noopener noreferrer" className="pos-btn-primary d-inline-flex align-items-center gap-2 px-3 py-2 text-decoration-none" style={{ fontSize: "0.8rem" }}>
            <span>Open developer documentation</span><FaExternalLinkAlt size={11} />
          </a>
        </section>
      </div>
    </div>
  );
}
