# Funova Counter (Windows desktop app)

The program that runs on a counter PC. **E-1 (this phase)**: secure window, pairing with the back office, proving the device's identity, PIN sign-in for staff of *this outlet only*, lock/sign-out, and the "removed / reset / paused" rules. Taking orders, printing, offline mode and the installer come in later phases (E-2 to E-5).

## Run it (development)

```
cd desktop
npm install
npm run build
FUNOVA_API_URL=http://localhost:4000/api/identity FUNOVA_DEV_INSECURE_VAULT=1 npm start
```

`FUNOVA_DEV_INSECURE_VAULT=1` is for development only: it lets the app keep its secrets without Windows data protection. Never set it for real counters. `FUNOVA_FULLSCREEN=1` opens full screen.

## Checks

```
npm run typecheck   # main process and window
npm test            # logic tests (the end-to-end file is skipped unless FUNOVA_E2E_ENV is set)
npm run lint        # static security guard (window options, CSP, no network/HTML injection in the window)
```

## How it is built

- `src/core`: the brain. Plain TypeScript, no Electron. Talks to the identity service (`api.ts`), keeps the device key and identity (`identity.ts`, `crypto.ts`), and runs the state machine (`agent.ts`). Everything platform-specific is a port (`ports.ts`): secure vault, host info, wiping local data. Printers (E-2) and the local database (E-3) will be ports too, so a tablet shell can reuse the same core.
- `src/electron`: the thin Windows layer. Secure window rules (`security.ts`), the `app://` page server (`protocol.ts`), the narrow bridge (`preload.ts`, `ipc.ts`), the encrypted file vault (`vault.ts`), startup (`main.ts`).
- `src/renderer`: the screens. They only see a safe state object. No network, no secrets.

## Security rules in short

The private key, the device token and the staff token never leave the main process and are never shown to the window. The window cannot reach the network, open other pages, ask for permissions or run inline code. The staff PIN is typed in the window, sent once to the main process and never stored. `scripts/fuses.mjs` turns off `RunAsNode`, `NODE_OPTIONS`, `--inspect` and loose app folders in the packaged program (E-4 runs it).

## Printing (E-2)

The counter app is the **print agent** of its outlet. The server draws every slip (plain text, Hindi, logo, QR, label languages, PDF); this app only fetches the slips and delivers the bytes.

```
server (core-api /printing/hub/*)  --claim-->  PrintHub  --router-->  LAN | COM / Bluetooth | Windows queue (RAW) | USB | PDF / picture
                                   <--result--           (status of every printer goes back with the heartbeat)
```

| Printer connected how | What the app does | Needs |
| --- | --- | --- |
| Network (LAN / Wi-Fi) | raw TCP to port 9100 (private addresses only) | nothing |
| COM port | `serialport`, slips in 512-byte pieces | `serialport` (optional dependency) |
| Bluetooth (classic) | pair in Windows; the COM port Windows creates is found from the Bluetooth address | `serialport` |
| USB, or any printer with a Windows driver | RAW data to the Windows print queue through PowerShell (`winspool`) | Windows |
| USB, `vendor:product` address | direct libusb | `usb`, and the WinUSB driver (Zadig) |
| A4 / A5 (`system` language) | PDF through `pdf-to-printer` (SumatraPDF) | `pdf-to-printer` |
| Picture slips on a driver printer | hidden window, silent print | Windows |

Not in this version: Bluetooth Low Energy pocket printers (pair them as a normal Bluetooth printer instead).

Things to know:

- The hub uses the **session of whoever is signed in** (the print server only accepts staff tokens). **Lock** only hides the screen: printing goes on. **Switch user** ends the session, and printing waits until the next person signs in. Fixing that fully needs a device-token print route on the server (B-16).
- A printer whose computer is set to "any counter" (a network printer) is served by every counter that is signed in.
- Results that could not be sent (no internet) are kept in the encrypted vault and reported later.
- The window's quick tests (**Test print**, **Check width**, **Open drawer**) go straight to the printer, without the server.
- Hardware that was **not** tested for this patch: every real printer. The LAN path is tested against a real TCP socket, everything else against fakes. Test on the real printers before trusting a model.
- `serialport`, `usb` and `pdf-to-printer` are `optionalDependencies` and are never bundled (`scripts/build.mjs` keeps them external). When packaging, add them (and `node_modules/pdf-to-printer/dist`, which holds SumatraPDF) to the files that stay outside the asar archive.
- The print server address is taken from `FUNOVA_API_URL` (`.../api/identity` becomes `.../api/core`). Override it with `FUNOVA_CORE_URL`.

## Working without internet (E-3)

The counter keeps working when the internet is gone, and nothing is lost or done twice.

- **Signing in offline.** While online, the counter gets a signed *offline pass* from the server (`GET /device/pass`): the people allowed to work here and the
  argon2 hash of each PIN (never the PIN). Offline, a person picks their name and types their PIN; it is checked on this computer (`hash-wasm`, about 0.1 s).
  The pass is renewed every hour (and at once after someone chooses their own PIN), lasts as long as the counter's "offline hours" rule, cannot be stretched by
  turning the clock back, locks a person for a few minutes after 5 wrong PINs (the lock survives a restart), and refuses people who still have a first-time PIN.
- **Saving work.** Every piece of work (`syncRecord`) is written to the disk *before* the screen is told it worked. If the disk is full the answer is a plain
  "not saved" and nothing is queued. Files are sealed with AES-256-GCM; the key lives only in the operating system's vault. Writes are atomic (temporary file, fsync, rename),
  the previous copy is kept, and a damaged file falls back to the previous copy or to the daily backup (7 are kept).
- **Sending.** The offline engine in `src/vendor/sync-client` (a copy of the backend's `packages/sync-client`, with 3 small fixes listed in its README) sends work in order, once
  (every command has an id; the server answers "duplicate" if it already has it), and gives this counter its own gap-free bill numbers (`CODE/FY/00001`).
  Work waits, in order, while nobody is signed in or the server refuses the token.
- **Who sends.** Core-api needs a staff token. If somebody signs in offline and nobody holds a session, the screen asks them for their PIN **once** when the internet is back
  (`upgradeSession`); it is checked online and never kept. Work done by someone other than the token holder carries the offline pass so the server can verify who did it.
- **Menu and orders on this computer.** `bootstrap` (menu, taxes, floors, settings, printing, kitchen, tills, open orders) is downloaded once and kept fresh by `pull`.
- **Erase.** When the server says "erase yourself" (reset or removed), the queue, menu, pass, PIN locks and the key are all destroyed.
- **Closing the app** tells the back office "offline" at once (`POST /device/bye`); the heartbeat is every 15 s.

Not done here (see the roadmap): device-token auth for `/sync` and `/printing/hub` (B-16), the order screens that use `syncRecord`/`syncBillNumber` (E-4).

Tests: `npm test` (store, pass, sync service, transport, agent offline). The two end-to-end scripts that run the real identity-service and core-api are in `e2e/` (see `e2e/README.md`).
