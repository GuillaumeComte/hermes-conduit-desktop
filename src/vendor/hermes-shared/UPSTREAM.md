# Vendored from Hermes Agent

These files are copied unchanged from
[NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent)
`apps/shared/src`, under its MIT license (`LICENSE` here).

- Commit: `0d1146454c1f98757ec420f14ab480c29dc8367e` (2026-12-13)
- Files: `json-rpc-channel.ts`, `json-rpc-gateway.ts`, `gateway-events.ts`,
  `gateway-liveness-policy.ts`, `user-device.ts`, `websocket-url.ts`,
  `gateway-contract.generated.ts`, `reconnect-backoff.ts`

They give us the gateway's JSON-RPC client and its generated wire types, so
the desktop app speaks the same protocol as Hermes' own clients. Don't edit
them here: run `scripts/sync-hermes-shared.sh <commit>` to take a newer
copy, then fix whatever stops compiling in our code.
