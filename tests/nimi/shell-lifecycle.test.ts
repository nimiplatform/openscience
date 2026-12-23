// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import {
  attachOpenScienceScopeLifecycle,
  type NimiShellLifecycleTarget,
  type NimiShellSnapshotLike,
} from '../../src/nimi/shell-bootstrap.js';
import { extractProposedExperiment } from '../../src/nimi/assistant.js';
import { shouldAuthorizeElectronProxyRequest } from '../../src-electron/openscience-proxy.js';

class MockShellElement extends EventTarget implements NimiShellLifecycleTarget {
  snapshot: NimiShellSnapshotLike | null = null;
}

describe('OpenScience App Shell 0.28.0 lifecycle & security guards', () => {
  it('never treats guest view === null as revocation', () => {
    const shell = new MockShellElement();
    shell.snapshot = { revoked: false, view: null };
    const onRevoked = vi.fn();
    const onTransient = vi.fn();
    const onConnected = vi.fn();

    const ctrl = attachOpenScienceScopeLifecycle(shell, {
      onConnected,
      onTransientDisconnect: onTransient,
      onAccountRevoked: onRevoked,
    });

    expect(ctrl.getAccountEpoch()).toBe(0);
    expect(ctrl.getCurrentViewKey()).toBeNull();
    expect(onRevoked).not.toHaveBeenCalled();

    ctrl.dispose();
  });

  it('preserves accountEpoch on same-view transient disconnect and increments on viewKey switch or revocation', () => {
    const shell = new MockShellElement();
    shell.snapshot = { revoked: false, view: { viewKey: 'acct-alpha' } };
    const onRevoked = vi.fn();
    const onTransient = vi.fn();
    const onConnected = vi.fn();

    const ctrl = attachOpenScienceScopeLifecycle(shell, {
      onConnected,
      onTransientDisconnect: onTransient,
      onAccountRevoked: onRevoked,
    });
    expect(ctrl.getAccountEpoch()).toBe(0);

    // Same-view transient disconnect: must NOT increment accountEpoch or revoke.
    shell.dispatchEvent(new CustomEvent('nimi:scope-change', {
      detail: { scope: null, viewKey: 'acct-alpha', reason: 'disconnected' },
    }));
    expect(onTransient).toHaveBeenCalledTimes(1);
    expect(onRevoked).not.toHaveBeenCalled();
    expect(ctrl.getAccountEpoch()).toBe(0);

    // Reconnect on same view: still epoch 0.
    shell.dispatchEvent(new CustomEvent('nimi:scope-change', {
      detail: { scope: { signal: new AbortController().signal }, viewKey: 'acct-alpha', reason: 'connected' },
    }));
    expect(onConnected).toHaveBeenCalledTimes(1);
    expect(onRevoked).not.toHaveBeenCalled();
    expect(ctrl.getAccountEpoch()).toBe(0);

    // Direct switch to different viewKey: MUST increment accountEpoch and fire onAccountRevoked.
    shell.snapshot = { revoked: false, view: { viewKey: 'acct-beta' } };
    shell.dispatchEvent(new CustomEvent('nimi:scope-change', {
      detail: { scope: { signal: new AbortController().signal }, viewKey: 'acct-beta', reason: 'connected' },
    }));
    expect(onRevoked).toHaveBeenCalledTimes(1);
    expect(ctrl.getAccountEpoch()).toBe(1);
    expect(ctrl.getCurrentViewKey()).toBe('acct-beta');

    // Explicit nimi:revoked event: MUST increment accountEpoch again.
    shell.snapshot = { revoked: true, view: null };
    shell.dispatchEvent(new CustomEvent('nimi:revoked'));
    expect(onRevoked).toHaveBeenCalledTimes(2);
    expect(ctrl.getAccountEpoch()).toBe(2);
    expect(ctrl.getCurrentViewKey()).toBeNull();

    ctrl.dispose();
  });

  it('triggers immediate revocation if mounted when snapshot.revoked === true', () => {
    const shell = new MockShellElement();
    shell.snapshot = { revoked: true, view: null };
    const onRevoked = vi.fn();
    const ctrl = attachOpenScienceScopeLifecycle(shell, { onAccountRevoked: onRevoked });
    expect(onRevoked).toHaveBeenCalledTimes(1);
    expect(ctrl.getAccountEpoch()).toBe(1);
    ctrl.dispose();
  });

  it('extracts structured experiment run spec from fenced JSON block', () => {
    const spec = extractProposedExperiment(
      'Here is your protocol:\n```json\n{"name":"dose-response-v1","config":{"dose_um":[1,5,10]}}\n```',
    );
    expect(spec).toEqual({
      name: 'dose-response-v1',
      config: { dose_um: [1, 5, 10] },
    });
    expect(extractProposedExperiment('No json block here')).toBeNull();
  });

  it('enforces Electron proxy authorization policy strictly', () => {
    const policy = {
      proxyHost: '127.0.0.1:41234',
      proxyOrigin: 'http://127.0.0.1:41234',
      rendererOrigin: 'https://openscience.invalid',
      allowedWebContentsIds: new Set([42]),
    };

    expect(
      shouldAuthorizeElectronProxyRequest(
        {
          url: 'http://127.0.0.1:41234/',
          method: 'GET',
          resourceType: 'subFrame',
          webContentsId: 42,
          initiatorOrigin: 'https://openscience.invalid',
          requestHeaders: { 'sec-fetch-site': 'cross-site' },
        },
        policy,
      ),
    ).toBe(true);

    expect(
      shouldAuthorizeElectronProxyRequest(
        {
          url: 'http://127.0.0.1:41234/experiments/runs',
          method: 'POST',
          resourceType: 'xhr',
          webContentsId: 42,
          initiatorOrigin: 'https://openscience.invalid',
          requestHeaders: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
        },
        policy,
      ),
    ).toBe(false);

    expect(
      shouldAuthorizeElectronProxyRequest(
        {
          url: 'http://127.0.0.1:41234/experiments/runs',
          method: 'GET',
          resourceType: 'xhr',
          webContentsId: 99,
          initiatorOrigin: 'http://127.0.0.1:41234',
          requestHeaders: {},
        },
        policy,
      ),
    ).toBe(false);
  });
});
