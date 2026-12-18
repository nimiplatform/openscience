import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKBENCH_STORAGE_KEY } from '@/science/seed';

const requireNimiRuntimeMock = vi.fn();
let mockShellElement: HTMLElement | null = null;

vi.mock('@nimiplatform/app-shell', () => ({
  getNimiShell: () => mockShellElement,
  waitForNimiShell: () =>
    mockShellElement
      ? Promise.resolve(mockShellElement)
      : Promise.reject(new Error('no shell')),
  requireNimiRuntime: (...args: unknown[]) => requireNimiRuntimeMock(...args),
  isNimiConnectionRequiredResult: (res: { ok?: boolean; reasonCode?: string } | null) =>
    Boolean(res && res.ok === false && res.reasonCode === 'NIMI_CONNECTION_REQUIRED'),
  isNimiSlotReady: (slot: { ready?: boolean } | null | undefined) => Boolean(slot?.ready),
}));

import { App } from '@/App';

describe('OpenScience Nimi v2 adaptation & UI lifecycle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    requireNimiRuntimeMock.mockReset();
    mockShellElement = document.createElement('div');
    (mockShellElement as unknown as { scope: unknown }).scope = null;
  });

  it('opens immediately in guest-preview mode with 3 seeded experiments and no model-pill outside the AI drawer', () => {
    const { container } = render(<App />);

    expect(screen.getByTestId('sci-nav-experiments')).toBeInTheDocument();
    expect(screen.getByTestId('sci-nav-data')).toBeInTheDocument();
    expect(screen.getByTestId('sci-nav-literature')).toBeInTheDocument();
    expect(screen.getByTestId('sci-exp-count').textContent).toBe('3');
    expect(requireNimiRuntimeMock).not.toHaveBeenCalled();

    // Zero <nimi-model-pill> outside the on-demand AI drawer
    expect(container.querySelector('nimi-model-pill')).toBeNull();
  });

  it('mounts nimi-model-pill inside AI drawer, handles connection-required, and creates a new experiment live', async () => {
    render(<App />);

    expect(screen.getByTestId('sci-exp-count').textContent).toBe('3');

    fireEvent.click(screen.getByTestId('sci-open-ai-btn'));
    const drawer = screen.getByTestId('sci-ai-drawer');
    expect(drawer).toBeInTheDocument();

    const pill = drawer.querySelector('nimi-model-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('slot-id')).toBe('lab_scientist');

    // Fill sample question
    fireEvent.click(screen.getByTestId('sci-ai-sample-btn'));
    expect((screen.getByTestId('sci-ai-input') as HTMLTextAreaElement).value).toContain(
      'Arabidopsis',
    );

    // Disconnected -> shows clean inline error without losing input
    requireNimiRuntimeMock.mockResolvedValueOnce({
      ok: false,
      reasonCode: 'NIMI_CONNECTION_REQUIRED',
      prompted: true,
    });
    fireEvent.click(screen.getByTestId('sci-ai-generate-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('sci-ai-error')).toBeInTheDocument();
    });

    // Connected -> streams structured experiment JSON and creates live project
    const scopeController = new AbortController();
    const generatedJson = [
      '```json',
      JSON.stringify({
        title: 'Arabidopsis Blue-Light Hypocotyl Elongation Trial',
        domain: 'Plant Biology',
        hypothesis:
          'Blue light (450 nm) inhibits Arabidopsis hypocotyl elongation significantly more than 660 nm red light across 10-120 umol/m2/s.',
        independentVar: 'Irradiance (umol/m2/s) & Light Spectrum',
        dependentVar: 'Hypocotyl Length (mm)',
        controlCondition: '660 nm red-light chamber at 22 C',
        protocol: [
          'Sterilize and stratify seeds at 4 C for 48 h.',
          'Grow cohorts under 450 nm or 660 nm LEDs for 5 days.',
          'Quantify hypocotyl length from calibrated macro images.',
        ],
        columns: [
          { key: 'irradiance', label: 'Irradiance', unit: 'umol/m2/s', kind: 'numeric' },
          { key: 'length_mm', label: 'Hypocotyl Length', unit: 'mm', kind: 'numeric' },
          { key: 'spectrum', label: 'Spectrum', kind: 'category' },
        ],
        xColumn: 'irradiance',
        yColumn: 'length_mm',
        groupColumn: 'spectrum',
      }),
      '```',
    ].join('\n');

    requireNimiRuntimeMock.mockResolvedValueOnce({
      ok: true,
      scope: {
        signal: scopeController.signal,
        client: {
          ai: {
            text: {
              streamTurn: async () => ({
                cancel: async () => {},
                async *[Symbol.asyncIterator]() {
                  yield { type: 'delta', text: generatedJson };
                  yield { type: 'completed' };
                },
              }),
            },
          },
        },
      },
    });

    fireEvent.click(screen.getByTestId('sci-ai-generate-btn'));

    const createBtn = await screen.findByTestId('sci-ai-create-btn');
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(screen.getByTestId('sci-exp-count').textContent).toBe('4');
    });
    expect(window.localStorage.getItem(WORKBENCH_STORAGE_KEY)).toContain(
      'Arabidopsis Blue-Light Hypocotyl Elongation Trial',
    );
  });

  it('switches to Data & Statistics studio, renders live SVG scientific plotter, and updates on edits', () => {
    render(<App />);

    fireEvent.click(screen.getByTestId('sci-nav-data'));
    const svg = screen.getByTestId('sci-plot-svg');
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('circle').length).toBe(14);

    // Switch plot mode to Group Bars and Histogram cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Group Bars' }));
    expect(svg.querySelectorAll('rect').length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Histogram' }));
    expect(svg.querySelectorAll('rect').length).toBeGreaterThanOrEqual(4);
  });

  it('switches to Literature & BibTeX library and imports new .bib entries live', () => {
    render(<App />);

    fireEvent.click(screen.getByTestId('sci-nav-literature'));
    expect(screen.getByText('@michaelis1913kinetik')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Import \.bib/i }));
    const bibTextarea = screen.getByPlaceholderText(/@article\{smith2026catalyst/i);
    fireEvent.change(bibTextarea, {
      target: {
        value: `@article{feynman1960plenty, author={Feynman, Richard P.}, title={There's Plenty of Room at the Bottom}, journal={Engineering and Science}, year={1960}}`,
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Parse & Add BibTeX/i }));

    expect(screen.getByText('@feynman1960plenty')).toBeInTheDocument();
  });

  it('retains local experiments and observations across transient nimi:scope-change disconnect', () => {
    render(<App />);

    const obsTextarea = screen.getByPlaceholderText(/Record bench notes/i) as HTMLTextAreaElement;
    const customNote = 'Spectrophotometer lamp recalibrated at 340 nm before batch B.';
    fireEvent.change(obsTextarea, { target: { value: customNote } });

    expect(window.localStorage.getItem(WORKBENCH_STORAGE_KEY)).toContain(customNote);

    // Emit transient disconnect from sibling <nimi-shell>
    act(() => {
      mockShellElement?.dispatchEvent(
        new CustomEvent('nimi:scope-change', {
          detail: { scope: null, retained: true, reason: 'transient-disconnect' },
        }),
      );
    });

    expect((screen.getByPlaceholderText(/Record bench notes/i) as HTMLTextAreaElement).value).toBe(
      customNote,
    );
    expect(screen.getByTestId('sci-exp-count').textContent).toBe('3');
    expect(window.localStorage.getItem(WORKBENCH_STORAGE_KEY)).toContain(customNote);
  });
});
