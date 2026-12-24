import { writeFileSync } from 'node:fs';
const { PASSWORD, startHarness } = await import(`${process.env.FUNOVA_BACKEND_DIR}/apps/identity-service/src/test-support/harness.ts`);

const h = await startHarness();
const tenant = await h.makeTenant('e2e');
const other = await h.makeTenant('e2e-other');
const owner = await h.makeUser(tenant, { email: 'owner@e2e.test', role: 'tenant_owner', name: 'Olivia Owner' });
const manager = await h.makeUser(tenant, { email: 'manager@e2e.test', role: 'manager', name: 'Manu Manager' });
const root = await h.makeUser(null, { email: 'root@e2e.test', role: 'platform_admin' });
await h.db('session_policies').insert({ id: crypto.randomUUID(), scope: 'platform_default', max_devices: 0 });
const ownerToken = (await h.mustSignIn(owner.email)).token;
const managerToken = (await h.mustSignIn(manager.email)).token;
const rootToken = (await h.mustSignIn(root.email)).token;
await h.call('PUT', `/platform/tenants/${tenant}/device-policy`, { token: rootToken, body: { kind: null, rule: { max_devices_per_outlet: 50 } } });
let n = 0;
const outletIn = async (name: string) => {
  const p = await h.call('POST', '/properties', { token: ownerToken, body: { name: `P ${name}` } });
  const o = await h.call('POST', '/outlets', { token: ownerToken, body: { property_id: p.json.id, name, code: `E${++n}X` } });
  return o.json.id as string;
};
const main = await outletIn('Main Restaurant');
const bar = await outletIn('Roof Bar');
const till = async (name: string, role: string, outlet: string, pin: string) => {
  const r = await h.call('POST', '/users', { token: managerToken, body: { name, pin, assignment: { role_id: h.roleIds[role], scope_type: 'outlet', scope_id: outlet } } });
  if (r.status !== 201) throw new Error(JSON.stringify(r.json));
  return { id: r.json.id, name, pin: r.json.temporary_pin ?? pin };
};
const ravi = await till('Ravi Kumar', 'cashier', main, '482915');
const sunita = await till('Sunita Devi', 'captain', main, '736204');
const stranger = await till('Barman Bunty', 'cashier', bar, '915073');
writeFileSync(process.env.FUNOVA_E2E_ENV!, JSON.stringify({ base: h.base, password: PASSWORD, ownerEmail: owner.email, managerEmail: manager.email, main, bar, ravi, sunita, stranger }));
console.log('READY', h.base);
setInterval(() => {}, 1 << 30);
process.on('SIGTERM', async () => { await h.close(); process.exit(0); });
