/** Words a person at the counter reads, instead of the words the system stores. */
const STATUS: Record<string, string> = {
  open: "Open",
  billed: "Bill printed",
  completed: "Paid",
  partially_refunded: "Part refunded",
  refunded: "Refunded",
  cancelled: "Cancelled",
  voided: "Voided",
};

const CHANNEL: Record<string, string> = {
  dine_in: "Dine-in",
  takeaway: "Takeaway",
  delivery: "Delivery",
  quick_sale: "Quick sale",
  qr: "QR order",
  online: "Online",
};

const plain = (value: string) => {
  const words = value.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const orderStatusLabel = (status?: string | null) => (status ? STATUS[status] ?? plain(status) : "");
export const channelLabel = (channel?: string | null) => (channel ? CHANNEL[channel] ?? plain(channel) : "");
