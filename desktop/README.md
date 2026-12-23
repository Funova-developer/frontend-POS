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
