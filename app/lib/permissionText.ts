/**
 * Plain-language names for every permission, grouped by the part of the business it touches.
 * The server only knows short technical keys; people see these sentences instead.
 */
export interface PermissionItem {
  key: string;
  label: string;
  help: string;
  /** Some permissions come with a number, e.g. the biggest discount a person may give. */
  limit?: { label: string; unit: string; max: number };
}

export interface PermissionGroup {
  id: string;
  title: string;
  blurb: string;
  items: PermissionItem[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: "orders",
    title: "Taking orders and billing",
    blurb: "Everything at the counter and the table, from the first order to the printed bill.",
    items: [
      { key: "order.view", label: "See orders", help: "Look at open and past orders." },
      { key: "order.create", label: "Take orders and ring up sales", help: "Add items, change an order before it is billed." },
      { key: "order.transfer", label: "Move an order to another table or waiter", help: "Shift a whole order, or a few items, elsewhere." },
      { key: "order.discount", label: "Give discounts", help: "Take money off a bill.", limit: { label: "Biggest discount allowed", unit: "% of the bill", max: 100 } },
      { key: "order.void", label: "Void a finished order", help: "Cancel an order after it was completed. A reason is always recorded." },
      { key: "bill.view", label: "See bills and invoices", help: "Open and look at any bill." },
      { key: "bill.create", label: "Make and print bills", help: "Close an order into a bill and print it." },
      { key: "order.reopen", label: "Re-open a printed bill", help: "Change a bill that was printed but not yet paid." },
      { key: "bill.cancel", label: "Cancel a bill", help: "The bill number stays used, so nothing disappears." },
      { key: "approval.request", label: "Ask a manager for approval", help: "For big discounts or cancellations." },
      { key: "approval.grant", label: "Approve what staff ask for", help: "Say yes or no to requests, only for things they could do themselves." },
    ],
  },
  {
    id: "money",
    title: "Money, shifts and the day's close",
    blurb: "Payments, the cash drawer and closing the books each day.",
    items: [
      { key: "payment.take", label: "Take payments", help: "Cash, card and UPI on a bill." },
      { key: "payment.refund", label: "Refund a payment", help: "Give money back to a guest." },
      { key: "shift.operate", label: "Open and close their own shift", help: "Start the day with a float, count the cash at the end." },
      { key: "register.manage", label: "Set up cash registers", help: "Create and rename the registers of an outlet." },
      { key: "cash_drawer.open", label: "Open the cash drawer without a sale", help: "A reason is required and written down." },
      { key: "day.close", label: "Close the business day", help: "Print the day report and lock the day." },
      { key: "cash.view", label: "See the cash book", help: "The safe, the petty box, every counter and the history. Read only." },
      { key: "cash.move", label: "Move cash in and out of the safe", help: "Add cash, take it out, pay the bank, move between the safe and the petty box. A reason is always written down." },
      { key: "cash.handover", label: "Send and receive cash between outlets", help: "Send cash to another outlet and count what arrives." },
      { key: "cash.approve", label: "Approve cash differences and big pay-outs", help: "Say yes when a counter is short or a big amount leaves the drawer." },
      { key: "cash.shift.reopen", label: "Open a closed shift again", help: "Fix a shift that was closed by mistake. A reason is required." },
      { key: "cash.settings", label: "Change the cash rules", help: "Opening cash, blind count, what happens on a difference and limits." },
      { key: "cash.adjust", label: "Correct the safe by hand", help: "Owner only. Used when the count and the book disagree. A reason is required." },
      { key: "cash.day.reopen", label: "Open a closed day again", help: "Owner only. A reason is required." },
      { key: "expense.view", label: "See expenses", help: "What the outlet spent, with its bills and history. Read only." },
      { key: "expense.create", label: "Write down expenses", help: "Record what was spent, add the bill photo, and correct or cancel an expense of today. Every change is kept." },
      { key: "expense.category.manage", label: "Make expense categories", help: "Make and switch off categories. Someone with this at one outlet makes categories for that outlet only." },
      { key: "expense.past.edit", label: "Change an expense of an earlier day", help: "Owner only. The correction goes into today's cash book, and a reason is required." },
      { key: "attendance.view", label: "See attendance", help: "Who came, who was late, the monthly register, punches and staff. Read only." },
      { key: "attendance.mark", label: "Mark attendance", help: "Mark a day, add a missed punch or dismiss a wrong one, with a reason. A manager can go back only a few days; older days need the owner." },
      { key: "attendance.manage", label: "Manage staff and how attendance is taken", help: "Add, switch off, move and mark staff as left; set shifts, holidays, the QR code, machines and the rules." },
      { key: "attendance.kiosk", label: "Run the counter punch screen", help: "Let staff punch in and out with their code and PIN on the counter terminal." },
      { key: "attendance.edit_past", label: "Change an old day of attendance", help: "Owner only. Days older than the manager's limit. A reason is required." },
      { key: "attendance.month.lock", label: "Lock and open a month of attendance", help: "Owner only. A locked month cannot be changed, so salary stays fixed." },
      { key: "attendance.employee.erase", label: "Erase the personal details of staff who left", help: "Owner only. The days and punches stay for the books." },
    ],
  },
  {
    id: "floor",
    title: "Tables, kitchen and guests",
    blurb: "Floor plan, kitchen screens, reservations and QR ordering by guests.",
    items: [
      { key: "table.operate", label: "Open tables, move and merge parties", help: "Day-to-day table handling." },
      { key: "table.manage", label: "Design the floor plan", help: "Create and edit floors, sections and tables." },
      { key: "kot.view", label: "See kitchen orders", help: "Use the kitchen screen." },
      { key: "kot.operate", label: "Send and update kitchen orders", help: "Send, cancel, reprint, and mark preparing or ready." },
      { key: "reservation.manage", label: "Handle reservations", help: "Take, change and cancel bookings." },
      { key: "guest.operate", label: "Handle orders guests place by QR", help: "Accept, change or reject them and answer waiter calls." },
      { key: "guest.manage", label: "Set up QR ordering", help: "Print table QR codes and choose the rules." },
      { key: "guest.design", label: "Design the guest page", help: "Choose the look, colours, logo and words guests see after scanning." },
      { key: "guest.feedback", label: "Read guest ratings", help: "See the stars and comments guests leave, and mark them as seen." },
    ],
  },
  {
    id: "menu",
    title: "Menu and stock",
    blurb: "What you sell and what is left in the store room.",
    items: [
      { key: "catalog.view", label: "See the menu, categories and taxes", help: "Read only." },
      { key: "catalog.manage", label: "Edit the menu, prices and taxes", help: "Add dishes, change prices, tax rates and categories." },
      { key: "menu.availability", label: "Mark a dish sold out", help: "Switch items off and on during service." },
      { key: "inventory.view", label: "See stock levels", help: "Read only." },
      { key: "inventory.adjust", label: "Change stock", help: "Add, remove and correct stock, count stock and see the stock history." },
      { key: "inventory.manage", label: "Manage stock items and rules", help: "Add and edit stock items, set the low level and what happens when stock runs out." },
      { key: "inventory.recipe", label: "Change recipes", help: "Say what every dish is made of (the grams of each ingredient)." },
      { key: "inventory.purchase", label: "Record purchases", help: "Enter goods received from suppliers and manage the suppliers." },
      { key: "inventory.waste", label: "Record waste", help: "Write off spoiled, expired or spilled stock and thrown-away dishes." },
    ],
  },
  {
    id: "customers",
    title: "Customers and offers",
    blurb: "Your guests and how you bring them back.",
    items: [
      { key: "customer.view", label: "See customers", help: "Read only." },
      { key: "customer.manage", label: "Add and edit customers", help: "Names, phone numbers and notes." },
      { key: "coupon.manage", label: "Make and change coupons", help: "For the outlets this person is given. A coupon for every outlet needs this for the whole business." },
      { key: "loyalty.manage", label: "Change loyalty points rules, give or take points", help: "For the outlets this person is given. The business-wide rules need this for the whole business." },
      { key: "marketing.manage", label: "Send an offer to a group of guests", help: "WhatsApp, SMS or email, only to guests who agreed." },
    ],
  },
  {
    id: "reports",
    title: "Reports and records",
    blurb: "Seeing how the business is doing and what happened.",
    items: [
      { key: "report.view", label: "See sales and other reports", help: "Read only." },
      { key: "audit.view", label: "See the activity history", help: "Who did what, and when." },
      { key: "audit.export", label: "Download the activity history", help: "CSV, Excel, PDF and sealed archives." },
      { key: "audit.verify", label: "Check the history was not altered", help: "Run the integrity check." },
      { key: "audit.policy.manage", label: "Choose how long history is kept", help: "Within what the platform allows." },
    ],
  },
  {
    id: "staff",
    title: "Staff and access",
    blurb: "Who works here and how they sign in. People can only change those below their own level.",
    items: [
      { key: "user.view", label: "See staff", help: "Names, roles and where they work." },
      { key: "user.manage", label: "Add, edit and pause staff, and give roles", help: "Only roles below their own can be given." },
      { key: "user.archive", label: "Archive staff who left, and bring them back", help: "Keeps their history." },
      { key: "user.export", label: "Download staff lists", help: "CSV, Excel, PDF." },
      { key: "user.pin.manage", label: "Set or reset counter PINs", help: "For staff who sign in on terminals." },
      { key: "user.mfa.reset", label: "Reset two-step sign-in for someone", help: "When they lose their phone." },
      { key: "mfa.policy.manage", label: "Decide who must use two-step sign-in", help: "For everyone, a role, or one person." },
      { key: "session.view", label: "See where staff are signed in", help: "Their devices and times." },
      { key: "session.manage", label: "Sign staff out of their devices", help: "End a session remotely." },
      { key: "session.policy.manage", label: "Choose device limits and timeouts", help: "Within what the platform allows." },
      { key: "role.manage", label: "Create and edit roles", help: "This page. They can only hand out what they hold themselves." },
    ],
  },
  {
    id: "setup",
    title: "Business setup",
    blurb: "Properties, outlets and their settings.",
    items: [
      { key: "org.manage", label: "Create and edit properties and outlets", help: "Add a new branch or a hotel." },
      { key: "outlet.settings.view", label: "See outlet settings", help: "Tax registration, invoice series, opening day, printing." },
      { key: "outlet.settings.manage", label: "Change outlet settings", help: "Tax registration, invoice series, rounding, offline time." },
    ],
  },
  {
    id: "devices",
    title: "Terminals, printers and machines",
    blurb: "The hardware at the counter and the programs that run on it.",
    items: [
      { key: "device.view", label: "See paired terminals", help: "POS, kitchen screens and kiosks." },
      { key: "device.manage", label: "Pair, rename, pause and remove terminals", help: "" },
      { key: "device.policy.manage", label: "Choose terminal rules", help: "Offline time, PIN rules and terminal limit." },
      { key: "printer.view", label: "See printers and the print queue", help: "Read only." },
      { key: "printer.manage", label: "Add and change printers", help: "Kitchen stations, print rules and other counter hardware." },
      { key: "sync.view", label: "See offline sync status", help: "What was done offline and what needs a look." },
      { key: "sync.manage", label: "Manage offline settings", help: "Decide what needs attention; block or allow a terminal." },
      { key: "print.hub", label: "Run as the print program of a terminal", help: "Technical: for the terminal itself, not for a person." },
      { key: "sync.push", label: "Run as the sync program of a terminal", help: "Technical: for the terminal itself, not for a person." },
      { key: "sync.hub", label: "Run as the shared hub of an outlet", help: "Technical: for the terminal itself, not for a person." },
    ],
  },
];

const BY_KEY = new Map(PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => [i.key, { ...i, group: g.id }] as const)));

export const permissionItem = (key: string) => BY_KEY.get(key);
export const KNOWN_PERMISSION_KEYS = new Set(BY_KEY.keys());

/** A plain name for any key; an unknown one (newer server) falls back to the server's own sentence. */
export const permissionLabel = (key: string, serverText?: string) => BY_KEY.get(key)?.label ?? serverText ?? key;

/** What a role is meant for, in one line. Custom roles show what the owner wrote, or nothing. */
export const ROLE_PURPOSE: Record<string, string> = {
  tenant_owner: "Owns the business. Can do everything and gives the other roles.",
  manager: "Runs a whole property: staff, menu, reports and settings.",
  outlet_manager: "Runs one outlet: billing, tables, kitchen, stock and the people there.",
  accountant: "Looks at sales, bills and records. Cannot change anything.",
  external_auditor: "Time-limited, read-only access for an outside auditor.",
  cashier: "Works the counter: orders, bills and payments. Signs in with a counter PIN.",
  captain: "Takes orders at the table and sends them to the kitchen.",
  store_keeper: "Looks after the stock room.",
};
