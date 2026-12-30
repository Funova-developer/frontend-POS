export type NavPageId =
  | "dashboard"
  | "pos"
  | "users"
  | "invites"
  | "organization"
  | "roles"
  | "devices"
  | "printing"
  | "menu"
  | "tables"
  | "customers"
  | "offers"
  | "qr-ordering"
  | "kitchen"
  | "sync"
  | "invoices"
  | "stock"
  | "cash"
  | "day-close"
  | "reports"
  | "payments"
  | "accounting"
  | "messages"
  | "delivery"
  | "report-schedules"
  | "expenses"
  | "attendance"
  | "outlet-settings"
  | "security"
  | "platform-users"
  | "platform-businesses"
  | "platform-audit"
  | "platform-rules"
  | "platform-themes"
  | "appearance"
  | "profile"
  | "settings";

/** The address of every page. Sidebar, header, dashboard shortcuts and redirects all read from here. */
export const PAGE_PATH: Record<NavPageId, string> = {
  dashboard: "/dashboard",
  pos: "/pos",
  users: "/staff",
  invites: "/staff/invitations",
  organization: "/organization",
  roles: "/roles",
  devices: "/devices",
  printing: "/printing",
  menu: "/menu",
  tables: "/tables",
  customers: "/customers",
  offers: "/offers",
  "qr-ordering": "/qr-ordering",
  kitchen: "/kitchen",
  sync: "/sync",
  invoices: "/invoices",
  stock: "/stock",
  cash: "/cash",
  "day-close": "/day-close",
  reports: "/reports",
  payments: "/payments",
  accounting: "/accounting",
  messages: "/messages",
  delivery: "/delivery",
  "report-schedules": "/report-schedules",
  expenses: "/expenses",
  attendance: "/attendance",
  "outlet-settings": "/outlet-settings",
  security: "/security",
  "platform-users": "/platform/team",
  "platform-businesses": "/platform/businesses",
  "platform-audit": "/platform/audit",
  "platform-rules": "/platform/rules",
  "platform-themes": "/platform/themes",
  appearance: "/appearance",
  profile: "/profile",
  settings: "/settings",
};

/** Pages a person can choose as their landing page in Settings. */
export const LANDING_OPTIONS: { id: NavPageId; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "pos", label: "Counter POS" },
  { id: "users", label: "Staff" },
  { id: "organization", label: "Organization" },
  { id: "devices", label: "POS Devices" },
  { id: "security", label: "Security & Audit" },
];

/** Which sidebar item should light up for the current address. */
export function pageFromPath(pathname: string): NavPageId | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  const hit = (Object.keys(PAGE_PATH) as NavPageId[])
    .filter((id) => p === PAGE_PATH[id] || p.startsWith(PAGE_PATH[id] + "/"))
    .sort((a, b) => PAGE_PATH[b].length - PAGE_PATH[a].length)[0];
  return hit ?? null;
}

/** The real permission keys each page needs (any one is enough). */
export const PAGE_PERMS: Partial<Record<NavPageId, string[]>> = {
  pos: ["order.create", "order.view", "table.operate", "bill.create", "payment.take", "shift.operate", "catalog.view"],
  users: ["user.view", "user.manage"],
  invites: ["user.view", "user.manage"],
  organization: ["org.manage", "role.manage", "user.manage", "user.view"],
  roles: ["role.manage", "user.manage", "user.view"],
  devices: ["device.view", "device.manage"],
  printing: ["printer.view", "printer.manage"],
  menu: ["catalog.view", "catalog.manage"],
  tables: ["table.manage", "table.operate"],
  customers: ["customer.view", "customer.manage"],
  offers: ["coupon.manage", "loyalty.manage"],
  "qr-ordering": ["guest.operate", "guest.manage", "guest.design", "guest.feedback"],
  kitchen: ["kot.view", "kot.operate"],
  sync: ["sync.view", "sync.manage"],
  invoices: ["bill.view"],
  stock: ["inventory.view", "inventory.adjust", "inventory.manage", "inventory.purchase", "inventory.waste", "inventory.recipe"],
  cash: ["cash.view", "cash.move", "cash.handover", "cash.settings", "cash.approve"],
  "day-close": ["report.view"],
  reports: ["report.view"],
  payments: ["payment.view"],
  accounting: ["report.view"],
  delivery: ["order.view"],
  "report-schedules": ["report.schedule"],
  // Messages has no entry: everyone has an inbox.
  expenses: ["expense.view", "expense.create", "expense.category.manage"],
  attendance: ["attendance.view", "attendance.mark", "attendance.manage", "attendance.kiosk"],
  "outlet-settings": ["outlet.settings.view", "outlet.settings.manage"],
  security: [
    "audit.view",
    "session.view",
    "mfa.policy.manage",
    "session.policy.manage",
    "device.policy.manage",
    "audit.policy.manage",
  ],
  appearance: ["theme.business.manage", "theme.outlet.manage", "theme.personal"],
  // Settings has no entry: "My preferences" is for everyone. The admin parts inside decide for themselves.
};

/** The name of each page, shown in the header and the sidebar. */
export const PAGE_TITLE: Record<NavPageId, string> = {
  dashboard: "Dashboard",
  pos: "Counter POS",
  users: "Staff",
  invites: "Staff invitations",
  organization: "Organization",
  roles: "Roles & access",
  devices: "POS devices",
  printing: "Printing",
  menu: "Menu",
  tables: "Tables",
  customers: "Customers",
  offers: "Offers",
  "qr-ordering": "QR ordering",
  kitchen: "Kitchen",
  sync: "Offline and sync",
  invoices: "GST invoices",
  stock: "Stock",
  cash: "Cash drawer",
  "day-close": "Day close",
  reports: "Reports",
  payments: "Payments",
  accounting: "Tally export",
  messages: "Messages",
  delivery: "Delivery apps",
  "report-schedules": "Scheduled reports",
  expenses: "Expenses",
  attendance: "Attendance",
  "outlet-settings": "Outlet settings",
  security: "Security & audit",
  "platform-users": "Platform admins",
  "platform-businesses": "Businesses",
  "platform-audit": "Platform audit",
  "platform-rules": "Platform rules",
  "platform-themes": "Platform themes",
  appearance: "Appearance",
  profile: "Profile",
  settings: "Settings",
};

/** The groups of the sidebar, in order, and the pages in each. A page the person may not open is left out; an empty group is not shown. */
export const NAV_SECTIONS: { title: string; items: NavPageId[]; platformOnly?: boolean }[] = [
  { title: "Daily work", items: ["dashboard", "pos", "kitchen", "tables", "menu", "customers", "offers", "qr-ordering", "delivery", "messages"] },
  { title: "Money and stock", items: ["reports", "report-schedules", "day-close", "cash", "payments", "expenses", "invoices", "accounting", "stock"] },
  { title: "People", items: ["users", "roles", "attendance", "organization"] },
  { title: "Set up", items: ["outlet-settings", "printing", "devices", "sync"] },
  { title: "Platform", items: ["platform-businesses", "platform-users", "platform-rules", "platform-themes", "platform-audit"], platformOnly: true },
  { title: "Account", items: ["security", "appearance", "profile", "settings"] },
];
