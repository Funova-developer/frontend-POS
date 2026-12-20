/** Plain-language description of each built-in role, shown under the role name in dropdowns. */
const ROLE_TEXT: Record<string, string> = {
  tenant_owner: "Full control of the business",
  manager: "Runs the whole property: staff, menu, reports",
  outlet_manager: "Runs one outlet: billing, tables, kitchen, stock",
  accountant: "Views sales, bills and audit records (read only)",
  external_auditor: "Time-limited read-only access for auditors",
  cashier: "Takes orders, bills and payments at the counter",
  captain: "Takes orders at the table and sends them to the kitchen",
  store_keeper: "Views and adjusts stock",
  platform_admin: "Funova team: manages all businesses",
};

export function roleDescription(role: { key?: string; description?: string | null }): string | undefined {
  return (role.key && ROLE_TEXT[role.key]) || role.description || undefined;
}
