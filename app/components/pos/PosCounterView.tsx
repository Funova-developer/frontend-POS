"use client";

import { channelLabel, orderStatusLabel } from "../../lib/orderLabels";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FaBell,
  FaCashRegister,
  FaCheck,
  FaClock,
  FaConciergeBell,
  FaFire,
  FaHistory,
  FaPlus,
  FaPrint,
  FaQrcode,
  FaRedo,
  FaSync,
  FaTimes,
  FaUtensils,
} from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { orgApi } from "../../lib/api/orgApi";
import { posCoreApi } from "../../lib/api/posCoreApi";
import {
  formatOutletTime,
  formatPaise,
  newUuid,
  PosApproval,
  PosKdsTicket,
  PosMenuCategory,
  PosMenuItem,
  PosOrder,
  PosQrOrder,
  PosQrRequest,
  PosRegister,
  PosShift,
  PosTable,
} from "../../lib/api/posTypes";
import { Outlet } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import { CORE_API_BASE_URL, outletStorage } from "../../lib/coreApiClient";
import { posSyncQueue } from "../../lib/posSyncQueue";
import { terminalStorage } from "../../lib/terminalCrypto";
import PageHeader from "../PageHeader";
import PosBillingModal from "./PosBillingModal";
import OrderToolsModal from "./OrderToolsModal";
import PosOrderDrawer from "./PosOrderDrawer";
import PosShiftDialog from "./PosShiftDialog";

type PosTab = "tables" | "orders" | "qr" | "kds" | "approvals";

export default function PosCounterView({ initialTab = "tables" }: { initialTab?: PosTab }) {
  const { user, can, logout } = useAuth();
  const toast = useToast();

  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [activeOutletId, setActiveOutletId] = useState<string>("");
  const [tab, setTab] = useState<PosTab>(initialTab);
  const [loading, setLoading] = useState(true);

  // Core POS Data
  const [tables, setTables] = useState<PosTable[]>([]);
  const [mapError, setMapError] = useState<string | null>(null);
  const [outletTimezone, setOutletTimezone] = useState<string>("Asia/Kolkata");
  const [categories, setCategories] = useState<PosMenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<PosMenuItem[]>([]);
  const [runningOrders, setRunningOrders] = useState<PosOrder[]>([]);
  const [orderHistory, setOrderHistory] = useState<PosOrder[]>([]);
  const [registers, setRegisters] = useState<PosRegister[]>([]);
  const [activeShift, setActiveShift] = useState<PosShift | null>(null);
  const [approvals, setApprovals] = useState<PosApproval[]>([]);
  const [qrOrders, setQrOrders] = useState<PosQrOrder[]>([]);
  const [qrRequests, setQrRequests] = useState<PosQrRequest[]>([]);
  const [kdsQueue, setKdsQueue] = useState<PosKdsTicket[]>([]);

  // Active Order / Billing / Shift Modals
  const [activeOrder, setActiveOrder] = useState<PosOrder | null>(null);
  const [toolsOrder, setToolsOrder] = useState<PosOrder | null>(null);
  const openTools = async (summary: PosOrder) => {
    try {
      setToolsOrder(await posCoreApi.getOrder(summary.id));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not open the order tools.");
    }
  };
  /** Lists carry a short version of an order (no items). Open the full order before it is shown. */
  const openFull = async (summary: PosOrder) => {
    try {
      setActiveOrder(await posCoreApi.getOrder(summary.id));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not open the order.");
    }
  };
  const [billingOrder, setBillingOrder] = useState<PosOrder | null>(null);
  const [shiftModalMode, setShiftModalMode] = useState<"open" | "movement" | "close" | null>(null);

  // Offline Queue state
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [online, setOnline] = useState(true);

  // Initialize active outlet from paired terminal or user's outlets
  useEffect(() => {
    const id = setTimeout(() => {
      const term = terminalStorage.get();
      const stored = outletStorage.getOutletId();
      if (term?.outlet_id) {
        outletStorage.setOutletId(term.outlet_id);
        setActiveOutletId(term.outlet_id);
      } else if (stored) {
        setActiveOutletId(stored);
      } else if (user?.access?.outlets) {
        const firstId = Object.keys(user.access.outlets)[0];
        if (firstId) {
          outletStorage.setOutletId(firstId);
          setActiveOutletId(firstId);
        }
      }
    }, 0);
    void orgApi
      .listOutlets()
      .then((list) => {
        setOutlets(list);
        if (!outletStorage.getOutletId() && list.length > 0) {
          outletStorage.setOutletId(list[0].id);
          setActiveOutletId(list[0].id);
        }
      })
      .catch(() => {
        // Fallback for Cashier / PIN sessions without /identity/outlets permission
        const outletIds = Object.keys(user?.access?.outlets || {});
        if (outletIds.length > 0) {
          setOutlets(
            outletIds.map((oid) => ({
              id: oid,
              name: oid === "01900000-0000-7000-8000-000000000101" ? "Main Restaurant" : `Outlet ${oid.slice(0, 6)}`,
            }))
          );
          if (!outletStorage.getOutletId()) {
            outletStorage.setOutletId(outletIds[0]);
            setActiveOutletId(outletIds[0]);
          }
        }
      });
    return () => clearTimeout(id);
  }, [user]);

  useEffect(() => {
    const updateQueue = () => setPendingSyncCount(posSyncQueue.pendingCount());
    const updateOnline = () => setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    updateQueue();
    updateOnline();
    window.addEventListener("pos:queue-changed", updateQueue);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("pos:queue-changed", updateQueue);
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const loadPosState = useCallback(async () => {
    if (!activeOutletId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const canTable = can("table.operate", activeOutletId);
      const canApprovals =
        can("approval.request", activeOutletId) || can("approval.grant", activeOutletId);
      const canQr = can("guest.operate", activeOutletId);
      const canKds = can("kot.view", activeOutletId) || can("kot.operate", activeOutletId);

      const [mapRes, menuRes, runRes, histRes, regRes, appRes, qrORes, qrRRes, kdsRes] =
        await Promise.allSettled([
          canTable
            ? posCoreApi.getDiningMap()
            : Promise.reject(new Error("Missing permission: table.operate")),
          posCoreApi.getOutletMenu(),
          posCoreApi.listRunningOrders(),
          posCoreApi.listOrders({ limit: 30 }),
          posCoreApi.listRegisters(),
          canApprovals ? posCoreApi.listApprovals("pending", !can("approval.grant", activeOutletId)) : Promise.resolve([]),
          canQr ? posCoreApi.listQrOrders("pending") : Promise.resolve([]),
          canQr ? posCoreApi.listQrRequests() : Promise.resolve([]),
          canKds ? posCoreApi.getKdsQueue() : Promise.resolve([]),
        ]);

      if (mapRes.status === "fulfilled") {
        setTables(mapRes.value.tables);
        setMapError(null);
      } else {
        setTables([]);
        setMapError(
          mapRes.reason instanceof Error
            ? mapRes.reason.message
            : "Failed to load dining floor map."
        );
      }
      if (menuRes.status === "fulfilled") {
        setCategories(menuRes.value.categories);
        setMenuItems(menuRes.value.items);
        if (menuRes.value.timezone) setOutletTimezone(menuRes.value.timezone);
      } else if (process.env.NODE_ENV === "development") {
        console.error("[POS] GET /menu/outlet failed:", menuRes.reason);
      }
      if (runRes.status === "fulfilled") setRunningOrders(runRes.value);
      if (histRes.status === "fulfilled") setOrderHistory(histRes.value);
      if (regRes.status === "fulfilled") {
        setRegisters(regRes.value);
        // Only people who run a till look for a shift (captains have no till access).
        // With several registers, the first one that has an open shift is the one used.
        let found: PosShift | null = null;
        if (can("shift.operate", activeOutletId)) {
          for (const reg of regRes.value) {
            try {
              found = await posCoreApi.getCurrentShift(reg.id);
            } catch {
              found = null;
            }
            if (found) break;
          }
        }
        setActiveShift(found);
      }
      if (appRes.status === "fulfilled") setApprovals(appRes.value);
      if (qrORes.status === "fulfilled") setQrOrders(qrORes.value);
      if (qrRRes.status === "fulfilled") setQrRequests(qrRRes.value);
      if (kdsRes.status === "fulfilled") setKdsQueue(kdsRes.value);
    } finally {
      setLoading(false);
    }
  }, [activeOutletId, can]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadPosState();
    }, 0);
    return () => clearTimeout(id);
  }, [loadPosState]);

  // Live SSE Stream (Section 9) with 5-10s polling fallback
  const eventSourceRef = useRef<EventSource | null>(null);
  useEffect(() => {
    if (!activeOutletId) return;
    let cancelled = false;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;

    const connectStream = async () => {
      try {
        const { ticket } = await posCoreApi.createStreamTicket();
        if (cancelled || !ticket) return;
        const url = `${CORE_API_BASE_URL}/kds/stream?ticket=${encodeURIComponent(ticket)}`;
        const es = new EventSource(url);
        eventSourceRef.current = es;
        es.onmessage = () => {
          void loadPosState();
        };
        es.addEventListener("bye", () => {
          es.close();
          if (!cancelled) void connectStream();
        });
        es.onerror = () => {
          es.close();
          if (!fallbackTimer && !cancelled) {
            fallbackTimer = setInterval(() => void loadPosState(), 8000);
          }
        };
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) return;
        if (!fallbackTimer && !cancelled) {
          fallbackTimer = setInterval(() => void loadPosState(), 8000);
        }
      }
    };

    void connectStream();
    return () => {
      cancelled = true;
      eventSourceRef.current?.close();
      if (fallbackTimer) clearInterval(fallbackTimer);
    };
  }, [activeOutletId, loadPosState]);

  // Poll pending approvals every 5s (Section 7) if permitted
  useEffect(() => {
    if (!activeOutletId) return;
    if (!can("approval.request", activeOutletId) && !can("approval.grant", activeOutletId)) {
      return;
    }
    let stopped = false;
    const timer = setInterval(() => {
      if (stopped) return;
      void posCoreApi.listApprovals("pending", !can("approval.grant", activeOutletId)).then(setApprovals).catch((err) => {
        if (err instanceof ApiError && err.status === 403) stopped = true;
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [activeOutletId, can]);

  const handleOpenOrCreateOrder = async (
    channel: "dine_in" | "takeaway" | "delivery",
    table?: PosTable
  ) => {
    const existingOrderId = table?.order_id || table?.active_order_id;
    if (existingOrderId) {
      try {
        const existing = await posCoreApi.getOrder(existingOrderId);
        void openFull(existing);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : "Could not load table order.");
      }
      return;
    }

    const newId = newUuid();
    try {
      const created = await posCoreApi.createRunningOrder(
        {
          id: newId,
          order_type: channel,
          table_ids: table ? [table.id] : [],
          source: "pos",
        },
        newUuid()
      );
      setActiveOrder(created);
      void loadPosState();
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        posSyncQueue.enqueue("order.create", {
          id: newId,
          order_type: channel,
          table_ids: table ? [table.id] : [],
        });
        toast.success("Offline order queued", "Saved locally for sync when online.");
      } else {
        toast.error(err instanceof ApiError ? err.message : "Could not start order.");
      }
    }
  };

  const handleSyncNow = async () => {
    try {
      const res = await posSyncQueue.flush();
      toast.success("Sync complete", `Pushed ${res.pushed} command(s).`);
      await loadPosState();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Sync failed.");
    }
  };

  const tableBadgeColor = (status: PosTable["status"]) => {
    switch (status) {
      case "occupied":
        return { bg: "rgba(245, 158, 11, 0.14)", color: "#b45309" };
      case "billed":
        return { bg: "rgba(16, 78, 59, 0.14)", color: "#104e3b" };
      case "blocked":
        return { bg: "rgba(239, 68, 68, 0.14)", color: "#dc2626" };
      default:
        return { bg: "rgba(16, 185, 129, 0.14)", color: "#059669" };
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Counter POS"
        title="Funova Counter & Floor"
        subtitle="Manage dine-in tables, takeaway/quick-sale orders, kitchen tickets, billing, cash shifts, and QR inbox."
        icon={<FaUtensils size={11} />}
      />

      {/* Top POS Bar: Outlet + Shift Status + Offline Queue */}
      <div className="pos-surface p-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <select
            value={activeOutletId}
            onChange={(e) => {
              outletStorage.setOutletId(e.target.value);
              setActiveOutletId(e.target.value);
            }}
            className="pos-input px-3 py-2"
            style={{ fontSize: "0.84rem", minHeight: 40 }}
            aria-label="Active Outlet"
          >
            <option value="">Select Outlet...</option>
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>

          {activeShift ? (
            <div className="d-flex flex-wrap align-items-center gap-2">
              <span className="badge rounded-pill text-bg-success px-3 py-2">
                Shift Open · {formatPaise(activeShift.opening_cash_paise)}
              </span>
              <button
                type="button"
                onClick={() => setShiftModalMode("movement")}
                className="pos-btn-icon px-3 py-2 small"
                style={{ minHeight: 38 }}
              >
                Cash In/Out
              </button>
              <button
                type="button"
                onClick={() => setShiftModalMode("close")}
                className="pos-btn-icon px-3 py-2 small text-danger"
                style={{ minHeight: 38 }}
              >
                Close Shift
              </button>
            </div>
          ) : registers.length === 0 ? (
            <div className="d-flex flex-wrap align-items-center gap-2">
              <span
                className="badge rounded-pill px-3 py-2"
                style={{
                  backgroundColor: "rgba(245, 158, 11, 0.14)",
                  color: "#b45309",
                  fontSize: "0.8rem",
                }}
              >
                No register found. A manager must create one
              </span>
              {can("register.manage", activeOutletId) && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await posCoreApi.createRegister("Counter 1", newUuid());
                      toast.success("Register 'Counter 1' created");
                      await loadPosState();
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : "Could not create register.");
                    }
                  }}
                  className="pos-btn-primary px-3 py-1 small"
                >
                  + Create Counter 1
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShiftModalMode("open")}
              className="pos-btn-primary px-3 py-2 d-inline-flex align-items-center gap-2"
              style={{ fontSize: "0.82rem", minHeight: 40 }}
            >
              <FaCashRegister size={13} />
              No Shift Open · Open Register
            </button>
          )}
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <span
            className={`badge rounded-pill px-2 py-1 ${online ? "text-bg-light border" : "text-bg-warning"}`}
          >
            {online ? "Online" : "Offline · Orders saved on device"}
          </span>
          {pendingSyncCount > 0 && (
            <button
              type="button"
              onClick={() => void handleSyncNow()}
              className="pos-btn-icon px-3 py-1 d-inline-flex align-items-center gap-1 small"
            >
              <FaSync size={11} /> Sync ({pendingSyncCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadPosState()}
            className="pos-btn-icon px-2 py-2"
            title="Refresh POS"
          >
            <FaRedo size={12} />
          </button>
        </div>
      </div>

      {/* Active Order Drawer */}
      {activeOrder ? (
        <PosOrderDrawer
          order={activeOrder}
          categories={categories}
          items={menuItems}
          onOrderUpdated={(updated) => {
            setActiveOrder(updated);
            void loadPosState();
          }}
          onOpenBilling={(ord) => setBillingOrder(ord)}
          onOpenTools={(ord) => void openTools(ord)}
          onClose={() => {
            setActiveOrder(null);
            void loadPosState();
          }}
        />
      ) : (
        <>
          {/* POS Navigation Tabs */}
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab("tables")}
                className={`pos-pill ${tab === "tables" ? "active" : ""}`}
                style={{ minHeight: 42 }}
              >
                Tables &amp; Counter ({tables.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("orders")}
                className={`pos-pill d-inline-flex align-items-center gap-1 ${tab === "orders" ? "active" : ""}`}
                style={{ minHeight: 42 }}
              >
                <FaHistory size={11} /> Orders ({orderHistory.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("qr")}
                className={`pos-pill d-inline-flex align-items-center gap-1 ${tab === "qr" ? "active" : ""}`}
                style={{ minHeight: 42 }}
              >
                <FaQrcode size={11} /> QR Inbox ({qrOrders.length + qrRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("kds")}
                className={`pos-pill d-inline-flex align-items-center gap-1 ${tab === "kds" ? "active" : ""}`}
                style={{ minHeight: 42 }}
              >
                <FaFire size={11} /> Kitchen KDS ({kdsQueue.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("approvals")}
                className={`pos-pill d-inline-flex align-items-center gap-1 ${tab === "approvals" ? "active" : ""}`}
                style={{ minHeight: 42 }}
              >
                <FaBell size={11} /> Approvals ({approvals.length})
              </button>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleOpenOrCreateOrder("takeaway")}
                className="pos-btn-primary px-3 py-2 d-inline-flex align-items-center gap-1"
                style={{ minHeight: 42, fontSize: "0.82rem" }}
              >
                <FaPlus size={11} /> Quick Sale
              </button>
              <button
                type="button"
                onClick={() => void handleOpenOrCreateOrder("takeaway")}
                className="pos-btn-icon px-3 py-2"
                style={{ minHeight: 42, fontSize: "0.82rem" }}
              >
                Takeaway
              </button>
              <button
                type="button"
                onClick={() => void handleOpenOrCreateOrder("delivery")}
                className="pos-btn-icon px-3 py-2"
                style={{ minHeight: 42, fontSize: "0.82rem" }}
              >
                Delivery
              </button>
            </div>
          </div>

          {/* Tab: Tables & Running Orders */}
          {tab === "tables" && (
            <div className="row g-3">
              <div className="col-12 col-lg-8">
                <div className="pos-surface p-4">
                  <h2 className="h6 fw-bold mb-3">Dining Floor Map</h2>
                  {loading ? (
                    <div className="text-center py-5 text-secondary small">Loading floor map...</div>
                  ) : mapError ? (
                    <div className="alert alert-danger py-3 px-4 mb-0 d-flex flex-wrap align-items-center justify-content-between gap-2 small">
                      <div>
                        <div className="fw-semibold">{mapError}</div>
                        {mapError.toLowerCase().includes("permission") && (
                          <div className="mt-1" style={{ fontSize: "0.78rem" }}>
                            If permissions were recently updated, sign out and sign in again to refresh your token.
                          </div>
                        )}
                      </div>
                      <div className="d-flex gap-2">
                        {mapError.toLowerCase().includes("permission") && (
                          <button
                            type="button"
                            onClick={() => void logout()}
                            className="btn btn-sm btn-danger"
                          >
                            Sign Out &amp; Re-Login
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void loadPosState()}
                          className="btn btn-sm btn-outline-danger"
                        >
                          Retry
                        </button>
                      </div>
                    </div>
                  ) : tables.length === 0 ? (
                    <div className="text-center py-5 text-secondary small">
                      No tables for{" "}
                      <strong>
                        {outlets.find((o) => o.id === activeOutletId)?.name || "this outlet"}
                      </strong>
                      . Ask a manager to add floors and tables in the back office.
                    </div>
                  ) : (
                    <div className="row row-cols-2 row-cols-md-3 row-cols-xl-4 g-3">
                      {tables.map((t) => {
                        const badge = tableBadgeColor(t.status);
                        return (
                          <div key={t.id} className="col">
                            <button
                              type="button"
                              disabled={t.status === "blocked"}
                              onClick={() => void handleOpenOrCreateOrder("dine_in", t)}
                              className="pos-surface-muted p-3 w-100 text-start border rounded-3 d-flex flex-column justify-content-between gap-2"
                              style={{ minHeight: 102 }}
                            >
                              <div className="d-flex justify-content-between align-items-center w-100">
                                <span className="fw-bold">{t.name}</span>
                                <span
                                  className="badge rounded-pill text-uppercase"
                                  style={{ background: badge.bg, color: badge.color, fontSize: "0.66rem" }}
                                >
                                  {t.status}
                                </span>
                              </div>
                              <div className="small text-secondary">
                                {t.active_order_no ? `Order #${t.active_order_no}` : `${t.capacity || 4} seats`}
                              </div>
                              {t.total_paise ? (
                                <div className="fw-bold tabular-nums small" style={{ color: "var(--accent)" }}>
                                  {formatPaise(t.total_paise)}
                                </div>
                              ) : null}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="col-12 col-lg-4">
                <div className="pos-surface p-4 h-100">
                  <h3 className="h6 fw-bold mb-3">Running Orders ({runningOrders.length})</h3>
                  <div className="d-flex flex-column gap-2" style={{ maxHeight: 420, overflowY: "auto" }}>
                    {runningOrders.length === 0 ? (
                      <div className="small text-secondary py-4 text-center">No active orders.</div>
                    ) : (
                      runningOrders.map((ord) => (
                        <div key={ord.id} className="pos-surface-muted p-3 border rounded-3 d-flex justify-content-between align-items-center gap-2">
                          <button type="button" onClick={() => void openFull(ord)} className="text-start flex-grow-1" style={{ background: "none", border: 0, padding: 0, color: "inherit" }}>
                          <div>
                            <div className="fw-semibold small">
                              #{ord.order_no || ord.id.slice(0, 6)} ·{" "}
                              {ord.table_name ? `Table ${ord.table_name}` : ord.channel}
                              {ord.split_label && <span className="fv-chip fv-chip-info ms-2" title="A separate bill cut from another order">{ord.split_label}</span>}
                            </div>
                            <div className="small text-secondary" style={{ fontSize: "0.72rem" }}>
                              {ord.item_count ?? ord.items?.length ?? 0} items · {orderStatusLabel(ord.status)}
                            </div>
                          </div>
                          </button>
                          <span className="fw-bold tabular-nums small">
                            {formatPaise(ord.total_paise)}
                          </span>
                          <button type="button" onClick={() => void openTools(ord)} className="pos-btn-icon px-2 py-1" style={{ fontSize: "0.74rem" }} title="Move, join, split, cancel">
                            Tools
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab: Orders History & Corrections */}
          {tab === "orders" && (
            <div className="pos-surface p-4">
              <h2 className="h6 fw-bold mb-3">Orders &amp; Corrections</h2>
              <div className="table-responsive">
                <table className="table pos-table align-middle mb-0">
                  <thead>
                    <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                      <th>Order #</th>
                      <th>Channel / Table</th>
                      <th>Status</th>
                      <th>Total</th>
                      <th>Created</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody style={{ fontSize: "0.84rem" }}>
                    {orderHistory.length === 0 ? (
                      <tr><td colSpan={6} className="text-center py-4">No orders found.</td></tr>
                    ) : (
                      orderHistory.map((ord) => (
                        <tr key={ord.id}>
                          <td className="fw-semibold">#{ord.order_no || ord.id.slice(0, 6)}</td>
                          <td>{ord.table_name ? `Table ${ord.table_name}` : channelLabel(ord.channel ?? ord.order_type)}</td>
                          <td>
                            <span className="badge rounded-pill text-uppercase" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                              {orderStatusLabel(ord.status)}
                            </span>
                          </td>
                          <td className="fw-bold tabular-nums">{formatPaise(ord.total_paise)}</td>
                          <td className="small text-secondary">
                            {formatOutletTime(ord.created_at, outletTimezone)}
                          </td>
                          <td className="text-end">
                            <div className="d-inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => void openFull(ord)}
                                className="pos-btn-icon px-2 py-1"
                                style={{ fontSize: "0.74rem" }}
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await posCoreApi.reprintBill(ord.id, newUuid());
                                  toast.success("Reprint queued");
                                }}
                                className="pos-btn-icon px-2 py-1"
                                style={{ fontSize: "0.74rem" }}
                                title="Reprint Bill"
                              >
                                <FaPrint size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void openTools(ord)}
                                className="pos-btn-icon px-2 py-1"
                                style={{ fontSize: "0.74rem" }}
                              >
                                Tools
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab: QR Inbox */}
          {tab === "qr" && (
            <div className="row g-3">
              <div className="col-12 col-lg-6">
                <div className="pos-surface p-4 h-100">
                  <h2 className="h6 fw-bold mb-3">Pending QR Orders ({qrOrders.length})</h2>
                  <div className="d-flex flex-column gap-2">
                    {qrOrders.length === 0 ? (
                      <div className="small text-secondary py-4 text-center">No pending QR orders.</div>
                    ) : (
                      qrOrders.map((q) => (
                        <div key={q.id} className="pos-surface-muted p-3 rounded-3 d-flex justify-content-between align-items-center gap-2">
                          <div>
                            <div className="fw-semibold small">
                              {q.table_name ? `Table ${q.table_name}` : "QR Basket"} · {q.guest_name || "Guest"}
                            </div>
                            <div className="small text-secondary">
                              {q.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                            </div>
                          </div>
                          <div className="d-flex gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await posCoreApi.acceptQrOrder(q.id, newUuid());
                                toast.success("QR order accepted & sent to kitchen");
                                await loadPosState();
                              }}
                              className="pos-btn-primary px-2 py-1 small"
                            >
                              <FaCheck size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await posCoreApi.rejectQrOrder(q.id, "Unavailable", newUuid());
                                toast.success("QR order rejected");
                                await loadPosState();
                              }}
                              className="pos-btn-icon px-2 py-1 text-danger small"
                            >
                              <FaTimes size={11} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="col-12 col-lg-6">
                <div className="pos-surface p-4 h-100">
                  <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
                    <FaConciergeBell size={13} /> Waiter Calls ({qrRequests.length})
                  </h2>
                  <div className="d-flex flex-column gap-2">
                    {qrRequests.length === 0 ? (
                      <div className="small text-secondary py-4 text-center">No active waiter calls.</div>
                    ) : (
                      qrRequests.map((r) => (
                        <div key={r.id} className="pos-surface-muted p-3 rounded-3 d-flex justify-content-between align-items-center gap-2">
                          <div>
                            <div className="fw-semibold small">
                              {r.table_name ? `Table ${r.table_name}` : "Guest"} · {r.kind}
                            </div>
                            {r.note && <div className="small text-secondary">{r.note}</div>}
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await posCoreApi.resolveQrRequest(r.id, newUuid());
                              toast.success("Waiter call resolved");
                              await loadPosState();
                            }}
                            className="pos-btn-primary px-3 py-1 small"
                          >
                            Resolve
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab: Kitchen Display (KDS) */}
          {tab === "kds" && (
            <div className="pos-surface p-4">
              <h2 className="h6 fw-bold mb-3">Kitchen Display Queue ({kdsQueue.length})</h2>
              {kdsQueue.length === 0 ? (
                <div className="text-center py-5 text-secondary small">Kitchen queue is clear.</div>
              ) : (
                <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3">
                  {kdsQueue.map((ticket) => (
                    <div key={ticket.id} className="col">
                      <div className="pos-surface-muted p-3 rounded-3 border h-100 d-flex flex-column justify-content-between gap-2">
                        <div>
                          <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="fw-bold">
                              #{ticket.order_no || ticket.order_id.slice(0, 6)} ·{" "}
                              {ticket.table_name || ticket.channel}
                            </span>
                            <span className="badge rounded-pill text-bg-warning text-uppercase">
                              {ticket.status}
                            </span>
                          </div>
                          <ul className="list-unstyled mb-0 small d-flex flex-column gap-1">
                            {ticket.items.map((it) => (
                              <li key={it.id}>
                                <strong>{it.qty}×</strong> {it.name}
                                {it.note ? <span className="text-secondary"> ({it.note})</span> : null}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="d-flex flex-wrap gap-1 pt-2 border-top">
                          {(["start", "ready", "serve", "hold"] as const).map((act) => (
                            <button
                              key={act}
                              type="button"
                              onClick={async () => {
                                await posCoreApi.kdsAction({ ticket_id: ticket.id, action: act }, newUuid());
                                toast.success(`Ticket ${act}`);
                                await loadPosState();
                              }}
                              className="pos-btn-icon px-2 py-1 text-capitalize small flex-grow-1"
                            >
                              {act}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab: Approvals */}
          {tab === "approvals" && (
            <div className="pos-surface p-4">
              <h2 className="h6 fw-bold mb-3">Pending Manager Approvals ({approvals.length})</h2>
              <div className="d-flex flex-column gap-2">
                {approvals.length === 0 ? (
                  <div className="small text-secondary py-4 text-center">
                    <FaClock className="me-1" /> No pending approval requests.
                  </div>
                ) : (
                  approvals.map((a) => (
                    <div key={a.id} className="pos-surface-muted p-3 rounded-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <div className="fw-semibold small">
                          {a.action} · Requested by {a.requested_by_name || "Cashier"}
                        </div>
                        <div className="small text-secondary">
                          {a.reason || "No reason provided"} · ID: <code>{a.id}</code>
                        </div>
                      </div>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await posCoreApi.decideApproval(a.id, { decision: "approved" }, newUuid());
                              toast.success("Approval granted");
                              await loadPosState();
                            } catch (err) {
                              toast.error(err instanceof ApiError ? err.message : "Cannot approve.");
                            }
                          }}
                          className="pos-btn-primary px-3 py-1 small"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await posCoreApi.decideApproval(a.id, { decision: "rejected", note: "Not approved at the counter" }, newUuid());
                              toast.success("Approval rejected");
                              await loadPosState();
                            } catch (err) {
                              toast.error(err instanceof ApiError ? err.message : "Cannot reject.");
                            }
                          }}
                          className="pos-btn-icon px-3 py-1 text-danger small"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}

      {toolsOrder && (
        <OrderToolsModal
          key={toolsOrder.id + toolsOrder.version}
          order={toolsOrder}
          outletId={activeOutletId}
          tables={tables}
          runningOrders={runningOrders}
          registerId={activeShift?.register_id || registers[0]?.id}
          onClose={() => setToolsOrder(null)}
          onChanged={(updated) => {
            setActiveOrder((cur) => (cur && cur.id === updated.id ? updated : cur));
            void loadPosState();
          }}
        />
      )}

      {billingOrder && (
        <PosBillingModal
          order={billingOrder}
          registerId={activeShift?.register_id || registers[0]?.id}
          onClose={() => setBillingOrder(null)}
          onCompleted={() => {
            setBillingOrder(null);
            setActiveOrder(null);
            void loadPosState();
          }}
        />
      )}

      {shiftModalMode && (
        <PosShiftDialog
          open={Boolean(shiftModalMode)}
          mode={shiftModalMode}
          registers={registers}
          activeShift={activeShift}
          onClose={() => setShiftModalMode(null)}
          onUpdated={(shift) => setActiveShift(shift)}
        />
      )}
    </div>
  );
}
