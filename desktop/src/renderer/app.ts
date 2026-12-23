import qrcode from 'qrcode-generator';
import type { AppState, FunovaBridge, StaffEntry } from '../core/shared.ts';
import { h, icon, qrSvg } from './dom.ts';

declare global { interface Window { funova: FunovaBridge } }
const api = window.funova;
const root = document.getElementById('root')!;

/* ------------------------------------------------ what only this window remembers (never sent anywhere except to sign in) ------------------------------------------------ */
let state: AppState | null = null;
let pin = '';
let pickedUser: string | null = null;
let mode: 'pick' | 'pin' | 'email' = 'pick';
let managerPick = false;
let email = '', password = '', code = '', useRecovery = false, showPassword = false;
let skipCode = false;   // the person pressed Back on the code screen
let ownPin = { cur: '', next: '', again: '' };
let ownPinError: string | null = null;
let codeText = '';
let lastPhase = '';
let view: 'home' | 'printing' = 'home';
let printNote: { id: string; ok: boolean; text: string } | null = null;
let printBusy: string | null = null;

const colorOf = (name: string) => [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 8;
const initial = (name: string) => (name.trim().charAt(0) || '?').toUpperCase();
const pretty = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
const secondsLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000)) : 0);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const run = (p: Promise<unknown>) => { void p.catch(() => undefined); };
const KIND_NAMES: Record<string, string> = { pos: 'Billing counter', waiter: 'Waiter device', kds: 'Kitchen screen', kiosk: 'Self-order kiosk', manager: 'Manager device', hub: 'Hub' };

function qrFor(text: string, size: number) {
  const qr = qrcode(0, 'M'); qr.addData(text, 'Byte'); qr.make();
  const n = qr.getModuleCount();
  return qrSvg(Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c))), size, 'QR code with the pairing code');
}

/* ------------------------------------------------ small building blocks ------------------------------------------------ */
const btn = (label: string, onClick: () => void, kind: 'primary' | 'ghost' | 'danger' | 'link' = 'primary', disabled = false, ic?: string) =>
  h('button', { class: `btn btn-${kind}`, type: 'button', disabled, on: { click: onClick } }, ic ? icon(ic, 20) : null, label);
const heading = (t: string, sub?: string) => h('div', { class: 'head' }, h('h1', { text: t }), sub ? h('p', { class: 'sub', text: sub }) : null);
const msg = (s: AppState) => (s.message ? h('div', { class: 'msg', role: 'alert', text: s.message }) : null);
const banner = (s: AppState) => (s.banner ? h('div', { class: `banner banner-${s.banner.tone}`, text: s.banner.text }) : null);
const spinner = () => h('div', { class: 'spinner', 'aria-hidden': 'true' });
const avatar = (name: string, big = false) => h('span', { class: `avatar av${colorOf(name)} ${big ? 'big' : ''}`, text: initial(name) });
const back = (fn: () => void, label = 'Back') => h('button', { class: 'back', type: 'button', on: { click: fn } }, icon('back', 20), label);

function steps(active: 1 | 2 | 3) {
  const item = (n: number, t: string, d: string) => h('li', { class: n < active ? 'done' : n === active ? 'now' : '' },
    h('span', { class: 'step-dot' }, n < active ? icon('check', 16) : String(n)), h('span', { class: 'step-text' }, h('strong', { text: t }), h('small', { text: d })));
  return h('ol', { class: 'steps' }, item(1, 'Connect', 'Link this counter to your business'), item(2, 'Check the number', 'A manager confirms it is really you'), item(3, 'Start working', 'Staff pick their name and sign in'));
}

/* ------------------------------------------------ the frame: left panel + main area ------------------------------------------------ */
function sidePanel(s: AppState): HTMLElement {
  const d = s.device;
  const setup = !d || ['welcome'].includes(s.phase) === false && ['unpaired', 'enter_code', 'awaiting_approval', 'pairing_expired'].includes(s.phase);
  const body = setup
    ? [h('div', { class: 'side-title' }, h('span', { class: 'kicker', text: 'New counter' }), h('h2', { text: 'Let us set this counter up' })),
       steps(s.phase === 'awaiting_approval' ? 2 : 1)]
    : [h('div', { class: 'side-title' }, h('span', { class: 'kicker', text: d!.business }), h('h2', { text: d!.outlet })),
       h('div', { class: 'side-facts' },
         h('div', { class: 'fact' }, icon('screen', 20), h('span', {}, h('small', { text: 'This counter' }), h('strong', { text: d!.name }))),
         h('div', { class: 'fact' }, icon('store', 20), h('span', {}, h('small', { text: 'Type' }), h('strong', { text: `${KIND_NAMES[d!.kind] ?? 'Counter'}${d!.station ? ` · ${d!.station}` : ''}` }))))];
  return h('aside', { class: 'side' },
    h('div', { class: 'brand' }, h('span', { class: 'brand-mark', text: 'F' }), h('span', { class: 'brand-name', text: 'Funova' })),
    ...body, h('div', { class: 'grow' }),
    h('div', { class: 'clock' }, h('span', { class: 'time', id: 'clock-time' }), h('span', { class: 'date', id: 'clock-date' })),
    h('div', { class: 'side-foot' }, h('span', { class: `chip ${s.online ? 'on' : 'off'}` }, h('i', { class: 'dot' }), s.online ? 'Online' : 'Offline'), h('span', { class: 'muted', text: `Version ${s.appVersion}` })));
}
function frame(s: AppState, ...kids: (Node | null | false)[]) {
  return h('div', { class: 'app' }, sidePanel(s), h('main', { class: 'main' }, h('div', { class: 'content' }, ...kids)));
}
function tick() {
  const n = new Date();
  const t = document.getElementById('clock-time'); if (t) t.textContent = n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const d = document.getElementById('clock-date'); if (d) d.textContent = n.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}

/* ------------------------------------------------ before the counter is paired ------------------------------------------------ */
function screenUnpaired(s: AppState) {
  const option = (ic: string, t: string, d: string, tag: string | null, go: () => void) =>
    h('button', { class: 'option', type: 'button', on: { click: go } },
      h('span', { class: 'option-ic' }, icon(ic, 28)),
      h('span', { class: 'option-body' }, h('span', { class: 'option-title' }, t, tag ? h('em', { class: 'tag', text: tag }) : null), h('span', { class: 'option-sub', text: d })));
  return frame(s, heading('Connect this counter', 'Pick how you want to connect it. A manager always has to approve, so nobody can add a counter by accident.'), banner(s), msg(s),
    h('div', { class: 'options' },
      option('qr', 'Show a code and QR on this screen', 'A manager scans it (or types it) in the Funova back office and checks a 4-digit number.', 'Easiest', () => run(api.startPairing())),
      option('keyboard', 'I have a code from a manager', 'The manager made a code in the back office. Type it here.', null, () => run(api.showEnterCode()))));
}
function screenEnterCode(s: AppState) {
  const input = h('input', { class: 'code-input', id: 'code-input', type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, maxlength: 12, placeholder: 'K7QM-4TXD', 'aria-label': 'Pairing code', value: codeText }) as HTMLInputElement;
  input.addEventListener('input', () => { codeText = input.value.toUpperCase(); input.value = codeText; });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(api.enterCode(codeText)); });
  return frame(s, back(() => run(api.backToStart())), heading('Type the pairing code', 'In the back office open Counters & devices, press Pair a device and choose "I have the counter here". The code works once and runs out in 15 minutes.'),
    input, msg(s), h('div', { class: 'actions' }, btn(s.busy ? 'Connecting...' : 'Connect this counter', () => run(api.enterCode(codeText)), 'primary', s.busy)));
}
function screenAwaiting(s: AppState) {
  const p = s.pairing; if (!p) return screenSimple(s, 'Starting...', null, { spin: true });
  const left = secondsLeft(p.expiresAt);
  return frame(s, back(() => run(api.backToStart()), 'Cancel'),
    heading('Waiting for a manager', 'In the Funova back office: Counters & devices, Pair a device, "The counter shows a code". Scan the QR or type the code, then type the number below.'),
    h('div', { class: 'pair' },
      h('div', { class: 'pair-qr' }, qrFor(p.link, 210)),
      h('div', { class: 'pair-main' },
        h('div', { class: 'label', text: 'Code' }), h('div', { class: 'code-big', text: pretty(p.code) }),
        h('div', { class: 'label', text: 'Number to match' }), h('div', { class: 'match', text: p.matchNumber.split('').join(' ') }),
        h('div', { class: `timer ${left < 60 ? 'warn' : ''}`, id: 'pair-timer', text: left > 0 ? `Runs out in ${mmss(left)}` : 'Ran out. Get a new code.' }))),
    banner(s), msg(s), h('div', { class: 'actions' }, btn('Get a new code', () => run(api.newPairingCode()), 'ghost', s.busy)));
}
function screenExpired(s: AppState) {
  return frame(s, heading('That code ran out', s.message ?? undefined), h('div', { class: 'actions' }, btn('Back', () => run(api.backToStart()), 'ghost'), btn('Get a new code', () => run(api.newPairingCode()))));
}

/* ------------------------------------------------ paired: welcome ------------------------------------------------ */
function screenWelcome(s: AppState) {
  const d = s.device!;
  const row = (ic: string, label: string, value: string) => h('div', { class: 'detail' }, h('span', { class: 'detail-ic' }, icon(ic, 22)), h('span', {}, h('small', { text: label }), h('strong', { text: value })));
  return frame(s, h('div', { class: 'success' }, h('span', { class: 'success-ic' }, icon('check', 40))),
    heading('This counter is ready', `Connected to ${d.business}. Check that these details are right.`),
    h('div', { class: 'details' },
      row('store', 'Business', d.business), row('pin', 'Outlet', d.outlet), row('screen', 'Counter name', d.name),
      row('clock', 'Type', `${KIND_NAMES[d.kind] ?? 'Counter'}${d.station ? ` · ${d.station}` : ''}`),
      row('qr', 'Counter number', `#${d.seriesNo}`), row('screen', 'App on this computer', `Funova ${s.appVersion}`)),
    h('p', { class: 'hint', text: 'Wrong outlet or name? Ask a manager to change it in the back office. It updates here by itself.' }),
    h('div', { class: 'actions' }, btn('Continue', () => run(api.continueFromWelcome()), 'primary', false, undefined)));
}

/* ------------------------------------------------ signing in ------------------------------------------------ */
function dots(n: number, total: number) {
  return h('div', { class: 'dots', 'aria-label': `${n} digits entered` }, ...Array.from({ length: Math.max(total, 4) }, (_, i) => h('span', { class: `pin-dot ${i < n ? 'full' : ''}` })));
}
function keypad(disabled: boolean, onDigit: (d: string) => void, onBack: () => void, onOk: () => void, okOn: boolean) {
  const key = (label: string, fn: () => void, cls = '', aria = label) => h('button', { class: `key ${cls}`, type: 'button', disabled, 'aria-label': aria, on: { click: fn } }, label);
  return h('div', { class: 'keypad' },
    ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => key(d, () => onDigit(d))),
    key('⌫', onBack, 'key-soft', 'Delete'), key('0', () => onDigit('0')),
    h('button', { class: 'key key-ok', type: 'button', disabled: disabled || !okOn, 'aria-label': 'Sign in', on: { click: onOk } }, icon('check', 28)));
}
function peopleGrid(list: StaffEntry[], onPick: (p: StaffEntry) => void, lastId: string | null) {
  return h('div', { class: 'people' }, ...list.map((p) =>
    h('button', { class: `person ${p.id === lastId ? 'last' : ''}`, type: 'button', on: { click: () => onPick(p) } },
      avatar(p.name, true), h('strong', { text: p.name }), h('small', { text: p.role || 'Staff' }))));
}
const submitPin = (s: AppState) => {
  if (pin.length < 4) return;
  const p = pin; pin = '';
  run(api.signIn({ pin: p, ...(pickedUser ? { userId: pickedUser } : {}) }));
  render();
  void s;
};

function screenSignIn(s: AppState) {
  const policy = s.policy!;
  const locked = s.phase === 'locked';
  const nameFirst = policy.pin_mode === 'name_pin';
  const emailLink = h('div', { class: 'alt' }, h('span', { text: 'Owner or manager?' }), btn('Sign in with email', () => { mode = 'email'; render(); }, 'link', false, 'mail'));

  if (mode === 'email') return screenEmail(s, locked);

  const person = s.staff.find((x) => x.id === pickedUser) ?? null;
  const waitLeft = secondsLeft(s.pinLockedUntil);
  const stuck = s.busy || waitLeft > 0;

  // Step 1: who is working? (always on name-then-PIN counters; on PIN-only counters only when a manager wants to pick their name)
  if ((nameFirst || managerPick) && !person) {
    return frame(s, managerPick && !nameFirst ? back(() => { managerPick = false; render(); }) : null,
      heading(locked ? 'Locked' : "Who's working?", locked ? 'This counter locked itself. Pick your name to continue.' : 'Tap your name.'),
      banner(s), msg(s),
      s.staff.length ? peopleGrid(s.staff, (p) => { pickedUser = p.id; mode = 'pin'; pin = ''; managerPick = false; render(); }, s.lastUserId)
        : h('div', { class: 'empty' }, icon('user', 34), h('strong', { text: 'Nobody has a Counter PIN here yet' }), h('span', { text: 'A manager can create Counter PINs in the back office under Counters & devices. Owners and managers can sign in with email below.' })),
      emailLink);
  }

  // Step 2: the PIN
  const digits = Math.max(policy.pin_length, 4);
  const add = (d: string) => { if (stuck || pin.length >= 8) return; pin += d; render(); if (pin.length === digits) submitPin(s); };
  return frame(s, nameFirst && person ? back(() => { pickedUser = null; pin = ''; mode = 'pick'; render(); }, 'Not you?') : null,
    heading(person ? `Hello, ${person.name.split(' ')[0]}` : locked ? 'Locked' : 'Type your Counter PIN', person ? 'Type your Counter PIN.' : 'Cashiers just type their PIN. Managers can pick their name.'),
    person ? h('div', { class: 'who' }, avatar(person.name, true), h('span', {}, h('strong', { text: person.name }), h('small', { text: person.role || 'Staff' }))) : null,
    dots(pin.length, digits), waitLeft > 0 ? h('div', { class: 'msg', role: 'alert', id: 'pin-wait', text: `Too many wrong PINs. Try again in ${waitLeft} s.` }) : msg(s), banner(s),
    keypad(stuck, add, () => { pin = pin.slice(0, -1); render(); }, () => submitPin(s), pin.length >= 4),
    h('div', { class: 'alt' }, !nameFirst && s.staff.length ? btn('I am a manager: pick my name', () => { managerPick = true; render(); }, 'link', false, 'user') : null, btn('Sign in with email', () => { mode = 'email'; render(); }, 'link', false, 'mail')));
}

function screenEmail(s: AppState, locked: boolean) {
  const showCode = s.needsCode && !skipCode;
  const field = (id: string, label: string, props: Record<string, string | boolean>, get: () => string, set: (v: string) => void, extra?: Node) => {
    const i = h('input', { class: 'field', id, autocomplete: 'off', spellcheck: false, ...props, value: get() }) as HTMLInputElement;
    i.addEventListener('input', () => set(i.value));
    i.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') go(); });
    return h('label', { class: 'fl' }, h('span', { text: label }), h('span', { class: 'fl-row' }, i, extra ?? null));
  };
  const go = () => {
    skipCode = false;
    const input = { email, password, ...(showCode && code.trim() && (useRecovery ? { recoveryCode: code } : { code })) };
    run(api.signInWithPassword(input));
  };
  if (showCode) {
    // A second screen, only for people who use two-step verification.
    return frame(s, back(() => { skipCode = true; code = ''; render(); }, 'Back'),
      h('div', { class: 'success' }, h('span', { class: 'success-ic' }, icon('lock', 34))),
      heading('Two-step verification', useRecovery ? 'Type one of your recovery codes.' : 'Open your authenticator app and type the 6-digit code for Funova.'),
      field('f-code', useRecovery ? 'Recovery code' : 'Code', { type: 'text', inputmode: useRecovery ? 'text' : 'numeric', maxlength: useRecovery ? '24' : '6', placeholder: useRecovery ? 'XXXXX-XXXXX' : '123456' }, () => code, (v) => { code = useRecovery ? v : v.replace(/\D/g, '').slice(0, 6); }),
      msg(s), banner(s),
      h('div', { class: 'alt' }, btn(useRecovery ? 'Use the app code instead' : 'Use a recovery code instead', () => { useRecovery = !useRecovery; code = ''; render(); }, 'link')),
      h('div', { class: 'actions' }, btn(s.busy ? 'Checking...' : 'Verify and sign in', go, 'primary', s.busy)));
  }
  const eye = h('button', { class: 'eye', type: 'button', 'aria-label': showPassword ? 'Hide password' : 'Show password', on: { click: () => { showPassword = !showPassword; render(); } } }, icon('eye', 22));
  return frame(s, back(() => { mode = 'pick'; password = ''; code = ''; skipCode = false; render(); }, 'Back to the list'),
    heading(locked ? 'Locked' : 'Sign in with email', 'For owners and managers. You can use this counter for billing and counter work. Back-office work stays on the website.'),
    field('f-email', 'Email', { type: 'email', inputmode: 'email', autocapitalize: 'none', placeholder: 'you@business.com' }, () => email, (v) => { email = v; }),
    field('f-pass', 'Password', { type: showPassword ? 'text' : 'password', placeholder: 'Your password' }, () => password, (v) => { password = v; }, eye),
    msg(s), banner(s),
    h('div', { class: 'actions' }, btn(s.busy ? 'Signing in...' : 'Sign in', go, 'primary', s.busy)));
}

function screenChoosePin(s: AppState) {
  const f = ownPin;
  const field = (label: string, key: 'cur' | 'next' | 'again', hint?: string) => {
    const i = h('input', { class: 'field pin-field', id: `f-${key}`, type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 8, 'aria-label': label, value: f[key] }) as HTMLInputElement;
    i.addEventListener('input', () => { f[key] = i.value.replace(/\D/g, '').slice(0, 8); i.value = f[key]; });
    return h('label', { class: 'fl' }, h('span', { text: label }), i, hint ? h('small', { text: hint }) : null);
  };
  const go = () => {
    if (f.next !== f.again) { ownPinError = 'The two new PINs are not the same.'; render(); return; }
    ownPinError = null;
    const cur = f.cur, next = f.next; ownPin = { cur: '', next: '', again: '' };
    run(api.changeOwnPin({ currentPin: cur, newPin: next }));
  };
  return frame(s, heading(`Welcome, ${s.user?.name ?? ''}`, 'A manager gave you a first Counter PIN. Choose your own now. Only you should know it.'),
    field('The PIN you were given', 'cur'), field('Your new Counter PIN', 'next', `${s.policy?.pin_length ?? 4} to 8 digits. Not 1234 or the same digit.`), field('New PIN again', 'again'),
    ownPinError ? h('div', { class: 'msg', role: 'alert', text: ownPinError }) : msg(s),
    h('div', { class: 'actions' }, btn('Switch user', () => run(api.signOut()), 'ghost', s.busy), btn(s.busy ? 'Saving...' : 'Save my PIN', go, 'primary', s.busy)));
}

const STATUS_TEXT: Record<string, string> = { online: 'Ready', unknown: 'Not checked yet', offline: 'Not reachable', paper_out: 'Out of paper', paper_low: 'Paper almost finished', cover_open: 'Cover open', error: 'Needs attention' };
const STATUS_TONE: Record<string, string> = { online: 'good', unknown: 'idle', offline: 'bad', paper_out: 'bad', paper_low: 'warn', cover_open: 'bad', error: 'bad' };
const CONN_TEXT: Record<string, string> = { lan: 'Network', usb: 'USB', system: 'Windows printer', bluetooth: 'Bluetooth', serial: 'Serial port' };
const HUB_TEXT: Record<string, string> = { running: 'Printing is on', waiting_sign_in: 'Waiting for someone to sign in', offline: 'No connection to the server', stopped: 'Printing is off' };
const ago = (iso: string) => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

function printerSummary(s: AppState) {
  const p = s.printing;
  if (!p) return null;
  const bad = p.printers.filter((x) => !['online', 'unknown'].includes(x.status)).length;
  const tone = p.status === 'running' ? (bad ? 'warn' : 'good') : p.status === 'stopped' ? 'idle' : 'warn';
  return h('button', { class: 'card-btn', type: 'button', on: { click: () => { view = 'printing'; render(); } } },
    h('span', { class: 'card-ic' }, icon('printer', 24)),
    h('span', { class: 'card-body' },
      h('strong', { text: p.printers.length ? `${p.printers.length} printer${p.printers.length === 1 ? '' : 's'} on this computer` : 'No printer set up on this computer' }),
      h('small', { text: p.printers.length ? `${HUB_TEXT[p.status] ?? ''}${bad ? ` · ${bad} need${bad === 1 ? 's' : ''} attention` : ''}${p.printedToday ? ` · ${p.printedToday} printed today` : ''}` : 'Add printers on the website under Printing, then they show up here.' })),
    h('i', { class: `dot-s ${tone}` }));
}

function screenHome(s: AppState) {
  if (view === 'printing') return screenPrinting(s);
  const d = s.device!;
  return frame(s, h('div', { class: 'home-top' }, avatar(s.user?.name ?? '?', true), h('div', {}, h('h1', { text: `Hello, ${s.user?.name ?? ''}` }), h('p', { class: 'sub', text: `${d.name} · ${d.outlet}` }))),
    h('div', { class: 'ok-note' }, h('strong', { text: 'You are signed in.' }), h('span', { text: ' Taking orders and billing arrive in the next update. The counter is paired, online and ready.' })),
    printerSummary(s), banner(s), h('div', { class: 'actions' }, btn('Switch user', () => run(api.signOut()), 'primary', false, 'switch')));
}

async function doPrintTest(id: string, kind: 'test' | 'ruler' | 'drawer') {
  printBusy = `${id}:${kind}`; printNote = null; render();
  try { const r = await api.printTest({ printerId: id, kind }); printNote = { id, ok: r.ok, text: r.message }; }
  catch { printNote = { id, ok: false, text: 'Could not start the test.' }; }
  printBusy = null; render();
}

function printerCard(p: NonNullable<AppState['printing']>['printers'][number]) {
  const tone = STATUS_TONE[p.status] ?? 'idle';
  const b = (label: string, kind: 'test' | 'ruler' | 'drawer', ic: string) => h('button', { class: 'mini', type: 'button', disabled: printBusy !== null, on: { click: () => void doPrintTest(p.id, kind) } }, icon(ic, 18), printBusy === `${p.id}:${kind}` ? 'Sending...' : label);
  return h('div', { class: `pcard tone-${tone}` },
    h('div', { class: 'pc-top' }, h('span', { class: 'card-ic' }, icon('printer', 24)),
      h('div', { class: 'pc-name' }, h('strong', { text: p.name }), h('small', { text: `${CONN_TEXT[p.connection] ?? p.connection}${p.address ? ` · ${p.address}` : ''} · ${p.paper}` })),
      h('span', { class: `pill ${tone}` }, h('i', { class: 'dot-s' }), STATUS_TEXT[p.status] ?? p.status)),
    p.detail && tone !== 'good' ? h('div', { class: 'pc-detail', text: p.detail }) : null,
    h('div', { class: 'pc-actions' }, b('Test print', 'test', 'printer'), b('Check width', 'ruler', 'check'), p.hasDrawer ? b('Open drawer', 'drawer', 'drawer') : null),
    printNote && printNote.id === p.id ? h('div', { class: `note ${printNote.ok ? 'ok' : 'bad'}`, role: 'status', text: printNote.text }) : null);
}

function screenPrinting(s: AppState) {
  const p = s.printing;
  const jobs = p?.jobs ?? [];
  return frame(s, back(() => { view = 'home'; render(); }, 'Back'),
    heading('Printing', 'Printers connected to this computer. Slips for the kitchen and bills are drawn by the server and printed here.'),
    p && p.status !== 'running' ? h('div', { class: `banner banner-${p.status === 'waiting_sign_in' ? 'info' : 'warning'}`, text: p.reason ?? HUB_TEXT[p.status] ?? '' }) : null,
    p?.printers.length ? h('div', { class: 'plist' }, ...p.printers.map(printerCard))
      : h('div', { class: 'empty' }, icon('printer', 34), h('strong', { text: 'No printer is set up for this computer' }), h('span', { text: 'On the website, open Printing, add a printer and choose this counter as its computer.' })),
    h('div', { class: 'print-stats' },
      h('div', {}, h('strong', { text: String(p?.printedToday ?? 0) }), h('small', { text: 'printed today' })),
      h('div', {}, h('strong', { text: String(p?.failedToday ?? 0) }), h('small', { text: 'failed today' })),
      h('div', {}, h('strong', { text: String(p?.queued ?? 0) }), h('small', { text: 'waiting' }))),
    jobs.length ? h('div', { class: 'jobs' }, h('h3', { text: 'Recent slips' }), ...jobs.slice(0, 8).map((j) => h('div', { class: `job ${j.status}` },
      h('i', { class: 'dot-s' }), h('span', { class: 'job-t' }, h('strong', { text: j.title }), h('small', { text: `${j.printer} · ${ago(j.at)}` })),
      h('span', { class: 'job-s', text: j.status === 'printed' ? 'Printed' : j.status === 'printing' ? 'Printing...' : (j.error ?? 'Failed') })))) : null,
    h('div', { class: 'actions' }, btn('Check printers again', () => { run(api.printRescan()); }, 'ghost', false, 'refresh'), btn('Done', () => { view = 'home'; render(); }, 'primary')));
}

function screenSimple(s: AppState, title: string, sub: string | null, o: { spin?: boolean; retry?: boolean; ic?: string } = {}) {
  return frame(s, h('div', { class: 'center' }, o.spin ? spinner() : o.ic ? h('span', { class: 'big-ic' }, icon(o.ic, 36)) : null, h('h1', { text: title }), sub ? h('p', { class: 'sub', text: sub }) : null),
    banner(s), o.retry ? h('div', { class: 'actions center-actions' }, btn('Try again', () => run(api.retry()))) : null);
}

function body(s: AppState): HTMLElement {
  switch (s.phase) {
    case 'starting': return screenSimple({ ...s, device: null }, 'Starting...', null, { spin: true });
    case 'unsupported': return screenSimple({ ...s, device: null }, 'This computer is not supported', s.message, { ic: 'lock' });
    case 'unpaired': return screenUnpaired(s);
    case 'enter_code': return screenEnterCode(s);
    case 'awaiting_approval': return screenAwaiting(s);
    case 'pairing_expired': return screenExpired(s);
    case 'connecting': return screenSimple(s, 'Connecting...', s.message, { spin: true, retry: true });
    case 'welcome': return screenWelcome(s);
    case 'sign_in': case 'locked': return s.policy ? screenSignIn(s) : screenSimple(s, 'Starting...', null, { spin: true });
    case 'choose_pin': return screenChoosePin(s);
    case 'signed_in': return screenHome(s);
    case 'paused': return screenSimple(s, 'This counter is paused', s.message ?? 'A manager paused this counter. It works again when they resume it.', { ic: 'pause', retry: true });
    case 'wiping': return screenSimple(s, 'Erasing data', s.message, { spin: true });
    case 'update_required': return screenSimple(s, 'Update needed', s.message, { ic: 'clock', retry: true });
    case 'must_reconnect': return screenSimple(s, 'Connect to continue', s.message, { ic: 'wifioff', retry: true });
  }
}

/* ------------------------------------------------ drawing ------------------------------------------------ */
function render() {
  if (!state) return;
  const s = state;
  if (s.phase !== lastPhase) {
    if (lastPhase) { pin = ''; pickedUser = null; mode = 'pick'; managerPick = false; ownPinError = null; password = ''; code = ''; useRecovery = false; showPassword = false; if (s.phase !== 'sign_in' && s.phase !== 'locked') email = email; }
    lastPhase = s.phase;
    if (s.phase !== 'signed_in') view = 'home';
  }
  if (s.phase === 'locked' && !pickedUser && s.lastUserId && s.policy?.pin_mode === 'name_pin' && s.staff.some((x) => x.id === s.lastUserId)) { pickedUser = s.lastUserId; mode = 'pin'; }
  const active = document.activeElement as HTMLInputElement | null;
  const keep = active?.id ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;
  root.replaceChildren(body(s));
  tick();
  const target = keep ? (document.getElementById(keep.id) as HTMLInputElement | null) : (document.getElementById('code-input') ?? document.getElementById('f-email') ?? document.getElementById('f-cur')) as HTMLInputElement | null;
  if (target && ['INPUT'].includes(target.tagName)) { target.focus(); if (keep && keep.start !== null) { try { target.setSelectionRange(keep.start, keep.end); } catch { /* not a text field */ } } }
}

function everySecond() {
  tick();
  if (!state) return;
  const t = document.getElementById('pair-timer');
  if (t && state.pairing) { const left = secondsLeft(state.pairing.expiresAt); t.textContent = left > 0 ? `Runs out in ${mmss(left)}` : 'Ran out. Get a new code.'; t.classList.toggle('warn', left < 60); }
  const w = document.getElementById('pin-wait');
  if (w) { const left = secondsLeft(state.pinLockedUntil); if (left <= 0) render(); else w.textContent = `Too many wrong PINs. Try again in ${left} s.`; }
}

window.addEventListener('keydown', (e) => {
  if (!state || !['sign_in', 'locked'].includes(state.phase) || !state.policy || mode !== 'pin') {
    if (e.key === 'Enter' && state?.phase === 'welcome') run(api.continueFromWelcome());
    return;
  }
  if (e.target instanceof HTMLInputElement) return;
  if (state.busy || secondsLeft(state.pinLockedUntil) > 0) return;
  if (/^\d$/.test(e.key) && pin.length < 8) { pin += e.key; render(); if (pin.length === Math.max(state.policy.pin_length, 4)) submitPin(state); }
  else if (e.key === 'Backspace') { pin = pin.slice(0, -1); render(); }
  else if (e.key === 'Enter') submitPin(state);
  else if (e.key === 'Escape' && state.policy.pin_mode === 'name_pin') { pickedUser = null; pin = ''; mode = 'pick'; render(); }
});

let lastPing = 0;
for (const ev of ['keydown', 'pointerdown', 'touchstart', 'wheel']) {
  window.addEventListener(ev, () => { const n = Date.now(); if (n - lastPing > 1000) { lastPing = n; api.activity(); } }, { passive: true, capture: true });
}
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());
window.addEventListener('contextmenu', (e) => e.preventDefault());

api.onState((s) => { state = s; render(); });
void api.getState().then((s) => { state = s; render(); });
window.setInterval(everySecond, 1000);
