"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaSave, FaUndo } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useBranch } from "../../context/BranchContext";
import { ApiError } from "../../lib/apiClient";
import { billApi, type BillConfig, type BillDesign, type LogoStatus, type PrinterCatalog } from "../../lib/api/billApi";
import { billErrorText, entryProblem, onlySwitchesChanged, sameConfig, switchesToSend } from "../../lib/billText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import BillPreview from "./BillPreview";
import { ContentCard, LookCard } from "./LookCards";
import PrinterCard from "./PrinterCard";
import StyleCard from "./StyleCard";
import LogoCard from "./LogoCard";
import QrManager from "./QrManager";

/** Settings → Bill and receipt. Everything here belongs to the branch chosen at the top of the page. */
export default function BillSettings() {
  const { can } = useAuth();
  const { activeId, active } = useBranch();
  const { busy, run } = useAction();
  const [design, setDesign] = useState<BillDesign | null>(null);
  const [draft, setDraft] = useState<BillConfig | null>(null);
  const [logo, setLogo] = useState<LogoStatus | null>(null);
  const [catalog, setCatalog] = useState<PrinterCatalog | null>(null);
  const [loadError, setLoadError] = useState("");
  const [switching, setSwitching] = useState<number | null>(null);
  const [conflict, setConflict] = useState(false);

  const canDesign = Boolean(activeId) && can("outlet.settings.manage", activeId);
  const canSwitch = Boolean(activeId) && can("bill.qr.toggle", activeId);

  const load = useCallback(async () => {
    if (!activeId) return;
    try {
      const [d, l] = await Promise.all([billApi.getDesign(activeId), billApi.logoStatus(activeId)]);
      setDesign(d); setDraft(d.config); setLogo(l); setLoadError(""); setConflict(false);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "The bill settings could not be loaded.");
    }
  }, [activeId]);

  useEffect(() => {
    if (!activeId) return;
    let live = true;
    billApi.catalog(activeId).then((c) => { if (live) setCatalog(c); }).catch(() => {});
    Promise.all([billApi.getDesign(activeId), billApi.logoStatus(activeId)])
      .then(([d, l]) => { if (live) { setDesign(d); setDraft(d.config); setLogo(l); } })
      .catch((e) => { if (live) setLoadError(e instanceof Error ? e.message : "The bill settings could not be loaded."); });
    return () => { live = false; };
  }, [activeId]);

  const dirty = useMemo(() => Boolean(design && draft && !sameConfig(design.config, draft)), [design, draft]);
  const problem = useMemo(() => (draft ? draft.qr.map((e) => entryProblem(e)).find(Boolean) ?? null : null), [draft]);
  const switchesOnly = Boolean(design && draft && dirty && onlySwitchesChanged(design.config.qr, draft.qr) && sameConfig({ ...design.config, qr: [] }, { ...draft, qr: [] }));

  // Warn before leaving with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  if (!activeId) return <ErrorState message="Pick a branch at the top of the page first. The bill belongs to a branch." />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => void load()} />;
  if (!design || !draft || !logo) return <LoadingState label="Opening the bill settings…" />;

  const patch = (p: Partial<BillConfig>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const readOnly = !canDesign;

  const save = () => run(async () => {
    try {
      const saved = await billApi.saveDesign(activeId, draft, design.version);
      setDesign(saved); setDraft(saved.config); setConflict(false);
    } catch (e) {
      if (e instanceof ApiError && e.code === "VERSION_CONFLICT") { setConflict(true); throw new Error(billErrorText(e.code, e.message)); }
      if (e instanceof ApiError) throw new Error(billErrorText(e.code, e.message));
      throw e;
    }
  }, { success: "Bill settings saved. New bills use them now." });

  const saveSwitches = () => run(async () => {
    try {
      const saved = await billApi.switchQr(activeId, design.version, switchesToSend(design.config.qr, draft.qr));
      setDesign(saved); setDraft(saved.config); setConflict(false);
    } catch (e) {
      if (e instanceof ApiError && e.code === "VERSION_CONFLICT") setConflict(true);
      if (e instanceof ApiError) throw new Error(billErrorText(e.code, e.message));
      throw e;
    }
  }, { success: "QR codes updated." });

  /** A manager flips a switch: it is sent at once, no Save button needed. */
  const flipNow = async (index: number, enabled: boolean) => {
    setSwitching(index);
    try {
      await run(async () => {
        try {
          const saved = await billApi.switchQr(activeId, design.version, [{ index, enabled }]);
          setDesign(saved); setDraft(saved.config);
        } catch (e) {
          if (e instanceof ApiError && e.code === "VERSION_CONFLICT") { setConflict(true); await load(); }
          if (e instanceof ApiError) throw new Error(billErrorText(e.code, e.message));
          throw e;
        }
      }, { success: enabled ? "QR code switched on." : "QR code switched off." });
    } finally { setSwitching(null); }
  };

  return (
    <div className="df-bill-layout">
      <div className="d-flex flex-column gap-3 min-w-0">
        <div className="small text-secondary">
          Bill for <strong>{active?.name ?? "this branch"}</strong>.
          {design.is_default && " Nothing is saved yet, so the standard bill is shown."}
          {readOnly && !canSwitch && " You can look at the bill, but only the owner or manager can change it."}
          <button type="button" className="btn btn-link btn-sm p-0 ms-2 d-xl-none align-baseline" onClick={() => document.getElementById("bill-preview")?.scrollIntoView({ behavior: "smooth", block: "start" })}>See the preview</button>
        </div>
        <nav className="df-jump" aria-label="Jump to a section">
          {([["bill-logo", "Logo"], ...(readOnly ? [] : [["bill-header", "Top and total"]]), ["bill-qr", "QR codes"], ...(readOnly ? [] : [["bill-look", "Print look"], ["bill-printer", "Printer"], ["bill-content", "Lines"]])] as [string, string][]).map(([id, name]) => (
            <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}>{name}</button>
          ))}
        </nav>
        {conflict && (
          <div className="df-banner" role="alert">
            Someone else changed this bill while you were editing. We loaded their version.
            <Button size="sm" variant="secondary" onClick={() => void load()}>Reload and start again</Button>
          </div>
        )}

        {!readOnly && (
          <>
            <LogoCard
              outletId={activeId} branchName={active?.name ?? "This branch"} status={logo} onStatus={setLogo}
              showLogo={draft.show_logo} onShowLogo={(v) => patch({ show_logo: v })}
              size={draft.logo_size} onSize={(v) => patch({ logo_size: v })} style={draft.logo_style} onStyle={(v) => patch({ logo_style: v })}
              canDesign editable
            />
          </>
        )}
        {readOnly && <LogoCard outletId={activeId} branchName={active?.name ?? "This branch"} status={logo} onStatus={setLogo} showLogo={draft.show_logo} onShowLogo={() => {}} size={draft.logo_size} onSize={() => {}} style={draft.logo_style} onStyle={() => {}} canDesign={false} editable={false} />}

        {!readOnly && <StyleCard config={draft} patch={patch} />}

        <QrManager
          entries={draft.qr}
          onChange={(qr) => patch({ qr })}
          canEdit={!readOnly}
          canSwitch={canSwitch}
          switching={switching}
          onSwitch={(i, on) => void flipNow(i, on)}
        />

        {!readOnly && (
          <>
            <LookCard config={draft} patch={patch} />
            <PrinterCard config={draft} patch={patch} catalog={catalog} editable />
            <ContentCard config={draft} patch={patch} />
          </>
        )}
        <div className="df-savebar-space" />
      </div>

      <aside className="df-bill-side" id="bill-preview">
        <BillPreview outletId={activeId} config={draft} refreshKey={`${logo.business?.sha256 ?? ""}${logo.outlet?.sha256 ?? ""}`} />
      </aside>

      {dirty && (
        <div className="df-savebar" role="region" aria-label="Unsaved changes">
          <span className="df-savebar-text">{problem ? problem.message : "You have changes that are not saved yet."}</span>
          <div className="d-flex gap-2">
            <Button variant="secondary" size="sm" leftIcon={<FaUndo size={11} />} onClick={() => setDraft(design.config)} disabled={busy}>Discard</Button>
            {switchesOnly && !canDesign ? (
              <Button size="sm" leftIcon={<FaSave size={11} />} loading={busy} onClick={() => void saveSwitches()}>Save switches</Button>
            ) : (
              <Button size="sm" leftIcon={<FaSave size={11} />} loading={busy} disabled={Boolean(problem) || !canDesign} onClick={() => void save()}>Save changes</Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
