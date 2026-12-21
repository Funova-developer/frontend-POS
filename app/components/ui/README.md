# Funova UI kit (UI-0)

Use these instead of writing new overlay / button / field markup. All colours come from CSS variables in `app/globals.css` (`--accent`, `--bg-surface`, `--fv-*` ...), so light and dark mode work automatically.

| Need | Use |
|---|---|
| Any button | `<Button variant="primary|secondary|soft|ghost|danger|danger-soft" size="sm|md|lg" loading leftIcon>` |
| Popup | `<Modal open onClose title description footer size dirty dismissible>` (X, ESC, click outside, scroll lock, focus trap) |
| "Are you sure?" | `<ConfirmDialog ... danger requireReason requirePassword requireConfirmText>` |
| One-time secret (temp password, recovery codes) | `<SecretDialog>` |
| Label + input + hint + error | `<FormField label required error hint>{(p) => <input className="fv-input" {...p} />}</FormField>` |
| Password | `<PasswordField showStrength allowGenerate autoComplete="new-password" context={{name,email}} />` |
| Status label | `<StatusChip tone="success|warning|danger|info|neutral">` |
| Run an API call safely | `const { busy, run } = useAction(); await run(() => api.x(), { success: "Saved" })` |
| Product name | `BRAND_NAME` from `app/lib/brand.ts` |

Rules: no new `position-fixed` overlays, no `alert()/confirm()`, every destructive action goes through `ConfirmDialog`, every API call goes through `useAction` (or its own try/catch that shows the error).
