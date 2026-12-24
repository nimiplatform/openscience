> **Independent Nimi adaptation** of [synthetic-sciences/openscience](https://github.com/synthetic-sciences/openscience)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# OpenScience (Nimi Native Desktop App)

This repository packages the genuine upstream [OpenScience](https://github.com/synthetic-sciences/openscience) v2.0.156 research workbench (`@synsci/openscience`, Apache-2.0) as a desktop-only Nimi Native Electron App using `@nimiplatform/kit@0.27.0`, `@nimiplatform/app-shell@0.28.0`, `@nimiplatform/sdk@0.27.1`, and `@nimiplatform/app-tools@0.18.1`.

## Architecture

- **Embedded Upstream Engine**: Launches the official platform-specific `@synsci/openscience@2.0.156` native binary (`openscience serve --port <freePort> --format json`) with per-launch `OPENSCIENCE_AUTH_TOKEN`, isolated under Electron `userData` (`openscience-workspace/`, `openscience-data/`, `openscience-config/`, `openscience-xdg/`).
- **Authenticated Loopback Proxy**: `src-electron/openscience-proxy.ts` enforces Host, Origin, `Sec-Fetch-Site`, and per-launch `x-nimi-openscience-proxy-auth` validation injected strictly by Electron main `webRequest.onBeforeSendHeaders`.
- **Nimi AI Integration**:
  - Kit's `registerNimiElectronAppBridge({ localAiBridge: { enabled: true } })` exposes a per-session loopback OpenAI-compatible endpoint wired to OpenScience's `provider.nimi` (`slot:lab_scientist`) via `PATCH /config` and revoked immediately on session invalidation.
  - On-demand **AI Research Assistant** drawer backed by App Shell 0.28.0 (`snapshot.revoked`, `snapshot.view?.viewKey`, monotonic `accountEpoch`).
- **Cross-App Integration (`integration.provide`)**: `src-electron/research-companion.ts` exposes `research.status`, `experiments.list`, `experiments.createRun`, and `experiments.logPoints` backed by the live OpenScience SQLite server.

## Development & Verification

```bash
pnpm install
pnpm run typecheck
pnpm run test:app
pnpm exec nimi-app check --production
pnpm run build:electron:production
```
