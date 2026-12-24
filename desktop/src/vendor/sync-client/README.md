# Vendored copy of `@pos/sync-client`

The offline engine of a terminal (durable command queue, safe retries, the terminal's own bill numbers). It is written once in the
backend repository (`funova-backend/packages/sync-client`) and tested there against the real server on a bad network. This folder holds
a copy of `engine.ts`, `types.ts` and `memory-storage.ts` taken from backend commit `568b76b` (B-13/B-14), without the LAN hub files
(`hub-client.ts`, `routed.ts`: the hub program is a later phase).

Only type-level changes (`!` on two array reads, for this app's stricter TypeScript) and the three fixes below differ from the backend copy.

Do not edit these files here. When the backend engine changes, copy the three files again and run `npm test`.

## Three local fixes (also sent to the backend repository)

1. `persist()`: a save that failed (disk full) poisoned the chain, so every later save failed until the app restarted. Now the next save starts a fresh chain.
2. `enqueue()`: when the save fails the command is taken out of the queue again (and its number given back) before the error is thrown. Before, the screen said
   "could not save" but the command stayed in memory and was sent later, so trying again made two sales.
3. `reserveBillNumber()`: when the save fails the number is given back, so the bill numbers never have a gap.
