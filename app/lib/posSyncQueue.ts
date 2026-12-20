import { posCoreApi } from "./api/posCoreApi";
import { newUuid, OfflineQueueCommand } from "./api/posTypes";

const QUEUE_KEY = "funova_pos_offline_queue";
const SEQ_KEY = "funova_pos_offline_seq";
const BILL_COUNTER_KEY = "funova_pos_bill_counter";

function readQueue(): OfflineQueueCommand[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueueCommand[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: OfflineQueueCommand[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("pos:queue-changed", { detail: { count: items.length } }));
  } catch {
    // Ignore storage errors
  }
}

function nextSeq(): number {
  if (typeof window === "undefined") return 1;
  try {
    const curr = Number(localStorage.getItem(SEQ_KEY) || "0") + 1;
    localStorage.setItem(SEQ_KEY, String(curr));
    return curr;
  } catch {
    return Date.now();
  }
}

export const posSyncQueue = {
  list(): OfflineQueueCommand[] {
    return readQueue();
  },

  pendingCount(): number {
    return readQueue().filter((c) => c.status !== "attention").length;
  },

  attentionItems(): OfflineQueueCommand[] {
    return readQueue().filter((c) => c.status === "attention");
  },

  enqueue(type: string, payload: Record<string, unknown>): OfflineQueueCommand {
    const cmd: OfflineQueueCommand = {
      id: newUuid(),
      seq: nextSeq(),
      type,
      payload,
      created_at: new Date().toISOString(),
      status: "pending",
    };
    const next = [...readQueue(), cmd];
    writeQueue(next);
    return cmd;
  },

  reserveBillNumber(seriesNo = "B1"): string {
    if (typeof window === "undefined") return `${seriesNo}-0001`;
    try {
      const nextNum = Number(localStorage.getItem(BILL_COUNTER_KEY) || "0") + 1;
      localStorage.setItem(BILL_COUNTER_KEY, String(nextNum));
      return `${seriesNo}-${String(nextNum).padStart(4, "0")}`;
    } catch {
      return `${seriesNo}-${Date.now().toString().slice(-4)}`;
    }
  },

  dismissAttention(id: string) {
    writeQueue(readQueue().filter((c) => c.id !== id));
  },

  async flush(): Promise<{ pushed: number; attention: number }> {
    const queue = readQueue();
    const pending = queue.filter((c) => c.status === "pending").slice(0, 100);
    if (pending.length === 0) return { pushed: 0, attention: this.attentionItems().length };

    const res = await posCoreApi.pushSync(pending);
    const appliedSet = new Set(res.applied || []);
    const attentionMap = new Map(
      (res.attention || []).map((a) => [a.id, a.reason || a.error || "Needs manager review"])
    );

    const updated = queue
      .filter((c) => !appliedSet.has(c.id))
      .map((c) =>
        attentionMap.has(c.id)
          ? { ...c, status: "attention" as const, error: attentionMap.get(c.id) }
          : c
      );
    writeQueue(updated);
    return {
      pushed: appliedSet.size,
      attention: updated.filter((c) => c.status === "attention").length,
    };
  },
};
