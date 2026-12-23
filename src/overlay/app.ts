import './styles.css';
import {
  attachOpenScienceScopeLifecycle,
  initNimiShellForNativeRenderer,
  type NimiShellLifecycleTarget,
} from '../nimi/shell-bootstrap.js';
import {
  createExperimentRun,
  fetchRuntimeInfo,
  fetchWorkspaceSnapshot,
  openWorkspaceFolder,
  type OpenScienceWorkspaceSnapshot,
} from '../nimi/openscience-api.js';
import {
  extractProposedExperiment,
  LAB_SCIENTIST_SLOT_ID,
  runAssistantStream,
  type AssistantTaskMode,
} from '../nimi/assistant.js';

export function mountOpenScienceApp(root: HTMLElement): () => void {
  initNimiShellForNativeRenderer();

  root.innerHTML = `
    <div class="os-shell-root">
      <iframe
        id="os-frame"
        class="os-frame"
        title="OpenScience Research Workbench"
        allow="clipboard-read; clipboard-write; fullscreen"
      ></iframe>
      <div id="os-loading" class="os-loading">
        <strong id="os-loading-title">Starting local OpenScience server…</strong>
        <span id="os-loading-detail">Initializing local SQLite workspace and upstream SolidJS workbench.</span>
      </div>
      <button type="button" class="os-ai-trigger" id="os-toggle-ai" aria-expanded="false">
        AI Assistant
      </button>
      <aside id="os-drawer" class="os-drawer hidden" aria-label="AI Research Assistant">
        <div class="os-drawer-header">
          <span class="os-drawer-title">AI Research Assistant</span>
          <div class="os-actions">
            <button type="button" class="os-btn" id="os-open-folder" title="Open local workspace folder">Folder</button>
            <button type="button" class="os-btn" id="os-reload" title="Reload workbench">Reload</button>
            <button type="button" class="os-btn" id="os-close-ai">Close</button>
          </div>
        </div>
        <div class="os-drawer-body">
          <div class="os-toolbar">
            <nimi-model-pill slot-id="${LAB_SCIENTIST_SLOT_ID}"></nimi-model-pill>
            <span id="os-status" class="os-status-note">Starting…</span>
          </div>
          <div class="os-notice">
            AI outputs are generated from your local OpenScience workspace metadata and require scientific verification. Local workspace files and SQLite experiments remain on this device.
          </div>
          <div class="os-mode-row">
            <button type="button" class="os-btn os-mode-btn active" data-mode="protocol">Protocol</button>
            <button type="button" class="os-btn os-mode-btn" data-mode="review">Review Runs</button>
            <button type="button" class="os-btn os-mode-btn" data-mode="synthesize">Synthesize</button>
          </div>
          <textarea
            id="os-prompt"
            class="os-textarea"
            placeholder="Design a falsifiable experimental protocol, audit tracked runs, or synthesize methods…"
          ></textarea>
          <div class="os-actions">
            <button type="button" class="os-btn os-btn-primary" id="os-run-ai">Generate</button>
            <button type="button" class="os-btn" id="os-cancel-ai" disabled>Stop</button>
            <button type="button" class="os-btn" id="os-log-run" disabled>Log Proposed Run</button>
          </div>
          <div id="os-ai-error" class="os-error"></div>
          <div id="os-ai-output" class="os-output">Ready. Click Generate to invoke your bound Nimi AI slot on demand.</div>
        </div>
      </aside>
    </div>
  `;

  const statusEl = root.querySelector<HTMLSpanElement>('#os-status')!;
  const frameEl = root.querySelector<HTMLIFrameElement>('#os-frame')!;
  const loadingEl = root.querySelector<HTMLDivElement>('#os-loading')!;
  const loadingTitleEl = root.querySelector<HTMLElement>('#os-loading-title')!;
  const loadingDetailEl = root.querySelector<HTMLElement>('#os-loading-detail')!;
  const drawerEl = root.querySelector<HTMLElement>('#os-drawer')!;
  const promptEl = root.querySelector<HTMLTextAreaElement>('#os-prompt')!;
  const outputEl = root.querySelector<HTMLDivElement>('#os-ai-output')!;
  const errorEl = root.querySelector<HTMLDivElement>('#os-ai-error')!;
  const runBtn = root.querySelector<HTMLButtonElement>('#os-run-ai')!;
  const cancelBtn = root.querySelector<HTMLButtonElement>('#os-cancel-ai')!;
  const logRunBtn = root.querySelector<HTMLButtonElement>('#os-log-run')!;
  const openFolderBtn = root.querySelector<HTMLButtonElement>('#os-open-folder')!;
  const reloadBtn = root.querySelector<HTMLButtonElement>('#os-reload')!;
  const toggleAiBtn = root.querySelector<HTMLButtonElement>('#os-toggle-ai')!;
  const closeAiBtn = root.querySelector<HTMLButtonElement>('#os-close-ai')!;
  const shellEl = document.querySelector<HTMLElement>('nimi-shell') as NimiShellLifecycleTarget | null;
  const modeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.os-mode-btn'));

  let activeMode: AssistantTaskMode = 'protocol';
  let activeAppUrl = '';
  let activeAbort: AbortController | null = null;
  let lastAiOutput = '';
  let disposed = false;

  const stopActiveGeneration = (): void => {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    runBtn.disabled = false;
    cancelBtn.disabled = true;
  };

  const lifecycle = attachOpenScienceScopeLifecycle(shellEl, {
    onConnected: () => {
      errorEl.textContent = '';
    },
    onTransientDisconnect: () => {
      stopActiveGeneration();
    },
    onAccountRevoked: () => {
      stopActiveGeneration();
      lastAiOutput = '';
      outputEl.textContent = 'Nimi session ended. Account-scoped AI output was cleared; your local OpenScience workspace remains intact.';
      errorEl.textContent = '';
      logRunBtn.disabled = true;
    },
  });

  const handleNavigateEvent = (event: Event): void => {
    const detail = (event as CustomEvent<{ url?: string }>).detail;
    if (detail?.url && activeAppUrl) {
      try {
        const target = new URL(detail.url);
        const base = new URL(activeAppUrl);
        if (target.origin === base.origin) {
          frameEl.src = target.toString();
        }
      } catch {
        // Ignore invalid navigation URLs.
      }
    }
  };
  window.addEventListener('nimi-openscience:navigate', handleNavigateEvent);

  for (const btn of modeButtons) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.mode as AssistantTaskMode | undefined;
      if (!next) return;
      activeMode = next;
      for (const other of modeButtons) {
        other.classList.toggle('active', other === btn);
      }
    });
  }

  toggleAiBtn.addEventListener('click', () => {
    const nextHidden = !drawerEl.classList.contains('hidden');
    drawerEl.classList.toggle('hidden', nextHidden);
    toggleAiBtn.setAttribute('aria-expanded', String(!nextHidden));
  });
  closeAiBtn.addEventListener('click', () => {
    drawerEl.classList.add('hidden');
    toggleAiBtn.setAttribute('aria-expanded', 'false');
  });
  openFolderBtn.addEventListener('click', () => {
    void openWorkspaceFolder().catch((error: unknown) => {
      errorEl.textContent = error instanceof Error ? error.message : 'Unable to open workspace folder.';
    });
  });
  reloadBtn.addEventListener('click', () => {
    if (activeAppUrl) {
      frameEl.src = activeAppUrl;
    }
  });
  cancelBtn.addEventListener('click', () => {
    stopActiveGeneration();
  });

  runBtn.addEventListener('click', async () => {
    const userPrompt = promptEl.value.trim();
    if (!userPrompt) {
      errorEl.textContent = 'Enter a research prompt first.';
      return;
    }
    stopActiveGeneration();
    errorEl.textContent = '';
    lastAiOutput = '';
    logRunBtn.disabled = true;
    runBtn.disabled = true;
    cancelBtn.disabled = false;

    const runEpoch = lifecycle.getAccountEpoch();
    const controller = new AbortController();
    activeAbort = controller;

    try {
      const snapshot: OpenScienceWorkspaceSnapshot = await fetchWorkspaceSnapshot(controller.signal);
      if (disposed || runEpoch !== lifecycle.getAccountEpoch()) return;

      outputEl.textContent = 'Generating…';
      const result = await runAssistantStream({
        context: { mode: activeMode, snapshot, userPrompt },
        signal: controller.signal,
        onDelta: (text) => {
          if (disposed || runEpoch !== lifecycle.getAccountEpoch()) return;
          lastAiOutput = text;
          outputEl.textContent = text;
        },
      });

      if (disposed || runEpoch !== lifecycle.getAccountEpoch()) return;

      if (result.status === 'completed') {
        lastAiOutput = result.text;
        outputEl.textContent = result.text || '(Empty AI response)';
        logRunBtn.disabled = extractProposedExperiment(result.text) === null;
      } else if (result.status === 'connection-required') {
        outputEl.textContent = 'Open Nimi Center to connect your Nimi Runtime before running AI generation.';
      } else if (result.status === 'canceled') {
        outputEl.textContent = result.text || 'Generation canceled.';
      } else {
        errorEl.textContent = result.message;
      }
    } catch (error) {
      if (!controller.signal.aborted && runEpoch === lifecycle.getAccountEpoch()) {
        errorEl.textContent = error instanceof Error ? error.message : 'AI request failed.';
      }
    } finally {
      if (activeAbort === controller) {
        activeAbort = null;
      }
      runBtn.disabled = false;
      cancelBtn.disabled = true;
    }
  });

  logRunBtn.addEventListener('click', async () => {
    const spec = extractProposedExperiment(lastAiOutput);
    if (!spec) return;
    logRunBtn.disabled = true;
    errorEl.textContent = '';
    try {
      const created = await createExperimentRun(spec.name, spec.config);
      statusEl.textContent = `Logged ${created.name} (${created.id})`;
    } catch (error) {
      errorEl.textContent = error instanceof Error ? error.message : 'Failed to log experiment run.';
      logRunBtn.disabled = false;
    }
  });

  void fetchRuntimeInfo()
    .then((info) => {
      if (disposed) return;
      activeAppUrl = info.appUrl;
      statusEl.textContent = `OpenScience v${info.version}`;
      frameEl.addEventListener(
        'load',
        () => {
          loadingEl.classList.add('hidden');
        },
        { once: true },
      );
      frameEl.src = info.appUrl;
    })
    .catch((error: unknown) => {
      if (disposed) return;
      const message = error instanceof Error ? error.message : 'Embedded OpenScience server failed to start.';
      statusEl.textContent = 'Engine unavailable';
      loadingTitleEl.textContent = 'Unable to start embedded OpenScience server';
      loadingDetailEl.textContent = message;
    });

  return () => {
    disposed = true;
    stopActiveGeneration();
    lifecycle.dispose();
    window.removeEventListener('nimi-openscience:navigate', handleNavigateEvent);
  };
}
