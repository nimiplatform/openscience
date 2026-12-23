# OpenScience

OpenScience is a local-first scientific research workbench powered by the embedded upstream OpenScience server (`@synsci/openscience` v2.0.156, Apache-2.0), its SolidJS research workspace UI, and its local SQLite experiment, session, and artifact ledger.

## What You Can Do

- **Manage local research projects and sessions**: Browse workspace files, inspect notebooks, and run structured research sessions against your local project directory.
- **Track experiments and metric series**: Create experiment runs, log numeric metrics over steps, inspect provenance, and export portable study replay manifests persisted in local SQLite.
- **Use Nimi AI on demand**: Sign in through the Nimi Center pill to bind the `lab_scientist` AI slot. Nimi automatically exposes a per-session loopback OpenAI-compatible bridge (`provider.nimi` -> `slot:lab_scientist`) to OpenScience's built-in agent and powers the on-demand **AI Research Assistant** drawer (Protocol design, Run review, and Methods synthesis).

## First Steps

1. Launch OpenScience — the embedded local server starts automatically in guest mode with zero login required.
2. Work directly inside the embedded OpenScience workbench or click **Workspace** to open your local research folder.
3. Click **AI Assistant** or sign in through the Nimi Center pill whenever you want Nimi AI protocol drafting, run review, or loopback model routing inside OpenScience.

## Configuration

- **AI Slot**: `lab_scientist` (`text.generate`) — configured in Nimi Home / Nimi Center. No API keys need to be manually typed when using Nimi Runtime.
- **Offline-Safe Defaults**: Automatic upstream self-updates (`OPENSCIENCE_DISABLE_AUTOUPDATE=1`), background model-catalog fetches (`OPENSCIENCE_DISABLE_MODELS_FETCH=1`), and automatic LSP downloads (`OPENSCIENCE_DISABLE_LSP_DOWNLOAD=1`) are disabled by default.

## Data & Storage

All user research work is stored locally on your machine inside the Nimi-assigned Electron host profile (`userData`):

- `openscience-workspace/`: Machine-local project files, starter `README.md`, datasets, and outputs.
- `openscience-data/`: Local SQLite databases for research sessions, tracked experiments, metrics, and artifact metadata.
- `openscience-config/` and `openscience-xdg/`: Local configuration, cache, and state directories.

Signing out of Nimi or revoking a Nimi session immediately stops active AI streams, revokes the loopback AI bridge nonce, and clears account-scoped AI assistant output, while leaving your local workspace files and SQLite experiment records completely untouched.

## Limitations

- Desktop-only (`native` Electron carrier); requires Windows x64 or macOS arm64.
- Local research data under `openscience-workspace/` and `openscience-data/` is machine-local per OS profile rather than isolated per Nimi account.
- Scientific database lookups or external model providers configured manually inside OpenScience remain under your explicit control.

## Help & Attribution

Adapted from [synthetic-sciences/openscience](https://github.com/synthetic-sciences/openscience) under the Apache-2.0 license. Report Nimi packaging or integration issues at [nimiplatform/openscience](https://github.com/nimiplatform/openscience/issues).
