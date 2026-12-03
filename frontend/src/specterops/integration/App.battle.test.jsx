/**
 * Cinematic battle integration tests: the real App with a fake fetch and a fake EventSource. The Events are
 * synthetic test input; they show how the ghost and the holy light follow the documented Event contract.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, screen, cleanup, waitFor, act, within } from '@testing-library/react';
import App from '../../App.jsx';
import { ev, stateEv } from '../../components/testHelpers.js';
import { CELEBRATION_MS } from '../hooks/useBattleDisplay.js';

class FakeES {
  static instances = [];
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.listeners = new Map();
    FakeES.instances.push(this);
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  close() { this.readyState = 2; }
  emit(type, evt) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn(evt); }
}

const reply = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body) });
const HEALTH_OK = {
  status: 'ok',
  testApp: { reachable: true, httpStatus: 200, components: { button: { status: 'ok' }, card: { status: 'ok' }, dataPanel: { status: 'ok' }, layout: { status: 'ok' } } },
  storage: { ok: true },
};
const INCIDENT = {
  incidentId: 'inc-1', state: 'detected', component: 'button', detectedAt: '2024-01-01T00:00:00.000Z',
  attemptCount: 0, evidenceRefs: [], terminalReason: null,
};

function installFetch({ events = [], incidents = [INCIDENT] } = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    const path = url.replace('/api/v1', '');
    if (init.method === 'POST') return reply(202, { runId: 'run-1' });
    if (path.startsWith('/health')) return reply(200, HEALTH_OK);
    if (path.startsWith('/scenarios')) return reply(200, { scenarios: [{ id: 's1', label: 'Break button', severity: 'low' }] });
    if (path.startsWith('/incidents/')) {
      const id = decodeURIComponent(path.slice('/incidents/'.length).split('/')[0]);
      const found = incidents.find((i) => i.incidentId === id);
      return found ? reply(200, found) : reply(404, { error: { code: 'incident_not_found', message: 'no such incident' } });
    }
    if (path.startsWith('/incidents')) return reply(200, { incidents });
    if (path.startsWith('/events')) return reply(200, { events });
    return reply(404, { error: { code: 'not_found', message: 'nope' } });
  }));
}

const cardFor = (key) => screen.getAllByTestId('so-card').find((el) => el.getAttribute('data-key') === key);
const battleOf = (key) => cardFor(key).getAttribute('data-battle');
const send = (es, event) => act(() => es.emit(event.type, { data: JSON.stringify(event) }));
const injection = (seq, target) => ev(seq, 'chaos.injection', { scenarioId: 's1', targetComponent: target }, { incidentId: null, component: 'scenario-engine' });
const pass = (seq) => ev(seq, 'verification', { incidentId: 'inc-1', verificationId: 'v-1', overall: 'pass', checks: [{ outcome: 'pass' }] });

async function renderConnected(options) {
  installFetch(options);
  render(<App />);
  await waitFor(() => expect(FakeES.instances).toHaveLength(1));
  const es = FakeES.instances[0];
  act(() => es.emit('open', {}));
  await waitFor(() => expect(within(cardFor('button')).getByTestId('so-card-tech').textContent).toContain('inc-1'));
  return es;
}

beforeEach(() => {
  FakeES.instances = [];
  vi.stubGlobal('EventSource', FakeES);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Poltergeist ghost', () => {
  it('does not appear for historical Events', async () => {
    await renderConnected({ events: [injection(1, 'button')] });
    await waitFor(() => expect(screen.getAllByTestId('event-row')).toHaveLength(1));
    expect(screen.queryByTestId('so-ghost')).toBeNull();
    expect(battleOf('button')).toBeNull();
  });

  it('enters on a live chaos.injection and marks only the affected card', async () => {
    const es = await renderConnected();
    expect(screen.queryByTestId('so-ghost')).toBeNull();
    send(es, injection(1, 'layout'));
    expect(screen.getByTestId('so-ghost').getAttribute('data-target')).toBe('layout');
    expect(battleOf('layout')).toBe('struck');
    for (const key of ['dataPanel', 'button', 'card']) expect(battleOf(key)).toBeNull();
    expect(within(cardFor('layout')).getByTestId('so-card-battle').textContent).toBe('Poltergeist strike injected. Waiting for detection.');
  });

  it('does not play the Reaper plasma strike: the ghost is the only attacker', async () => {
    const es = await renderConnected();
    send(es, injection(1, 'button'));
    expect(screen.getByTestId('so-ghost')).toBeTruthy();
    expect(screen.queryByTestId('so-reaper')).toBeNull();
    expect(screen.queryByTestId('so-slash')).toBeNull();
  });

  it('emphasises the affected card when detection arrives', async () => {
    const es = await renderConnected();
    send(es, injection(1, 'button'));
    expect(cardFor('button').hasAttribute('data-detected')).toBe(false);
    send(es, ev(2, 'detection', { failingComponent: 'button' }, { incidentId: null, component: 'button' }));
    expect(cardFor('button').getAttribute('data-detected')).toBe('true');
    expect(battleOf('button')).toBe('haunted');
    expect(screen.getByTestId('so-ghost').getAttribute('data-detected')).toBe('true');
  });

  it('leaves the page controls clickable and out of the tab order', async () => {
    const es = await renderConnected();
    send(es, injection(1, 'button'));
    const overlay = screen.getByTestId('so-battle');
    expect(overlay.getAttribute('aria-hidden')).toBe('true');
    expect(overlay.querySelectorAll('a, button, input, [tabindex]')).toHaveLength(0);
  });

  it('opens no second EventSource', async () => {
    const es = await renderConnected();
    send(es, injection(1, 'button'));
    expect(FakeES.instances.filter((i) => i.readyState !== 2)).toHaveLength(1);
  });
});

describe('golden holy light', () => {
  it('follows diagnosis, repair and a passing verification without claiming recovery', async () => {
    const es = await renderConnected();
    send(es, injection(1, 'button'));
    send(es, ev(2, 'diagnosis', { status: 'ok' }));
    expect(screen.getByTestId('so-holy').getAttribute('data-stage')).toBe('scan');
    expect(battleOf('button')).toBe('scanning');
    send(es, ev(3, 'repair', { target: 'x' }));
    expect(screen.getByTestId('so-holy').getAttribute('data-stage')).toBe('repair');
    expect(battleOf('button')).toBe('healing');
    send(es, pass(4));
    expect(screen.getByTestId('so-holy').getAttribute('data-stage')).toBe('verify');
    expect(battleOf('button')).toBe('verifying');
    expect(screen.queryByText('Recovery verified')).toBeNull();
    expect(screen.queryByTestId('so-heal')).toBeNull();
  });

  it('announces the diagnosis with its genuine source, and shows no source label when none is reported', async () => {
    const es = await renderConnected();
    send(es, ev(1, 'diagnosis', { status: 'accepted', source: 'rule_based', diagnosis: { rootCause: 'handler removed' } }));
    expect(screen.getByTestId('so-exorcist-say').textContent).toContain('handler removed');
    expect(screen.getByTestId('so-exorcist-source').textContent).toBe('source: rule_based');
    expect(screen.getByRole('log', { name: 'Agent activity' }).textContent).toContain('This came from pre-written repair rules.');
    cleanup();
    FakeES.instances = [];
    const es2 = await renderConnected();
    send(es2, ev(1, 'diagnosis', { status: 'ok' }));
    expect(screen.getByTestId('so-exorcist-say').textContent).toContain('Diagnosis recorded.');
    expect(screen.queryByTestId('so-exorcist-source')).toBeNull();
  });

  it('shows the Exorcist and a golden beam during repair and keeps them through verification', async () => {
    const es = await renderConnected();
    send(es, ev(1, 'repair', {}));
    expect(screen.getByTestId('so-exorcist')).toBeTruthy();
    expect(screen.getByTestId('so-beam')).toBeTruthy();
    send(es, pass(2));
    expect(screen.getByTestId('so-holy').getAttribute('data-stage')).toBe('verify');
    expect(screen.getByTestId('so-beam')).toBeTruthy();
    expect(screen.queryByTestId('so-wash')).toBeNull(); // no salvation wash before recovery
  });

  it('celebrates only after verified recovery, then returns the card to normal', async () => {
    const es = await renderConnected();
    send(es, injection(1, 'button'));
    send(es, ev(2, 'repair', {}));
    send(es, pass(3));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    send(es, stateEv(4, 'recovered'));
    expect(screen.getByTestId('so-holy').getAttribute('data-stage')).toBe('recovered');
    expect(screen.getByTestId('so-wash')).toBeTruthy();
    expect(battleOf('button')).toBe('recovered');
    expect(screen.getByTestId('so-ghost').className).toContain('so-ghost--leaving'); // the ghost leaves once recovery is authoritative
    await act(async () => { await vi.advanceTimersByTimeAsync(CELEBRATION_MS + 50); });
    expect(screen.queryByTestId('so-holy')).toBeNull();
    expect(screen.queryByTestId('so-ghost')).toBeNull();
    expect(battleOf('button')).toBeNull();
    expect(within(cardFor('button')).getByTestId('so-card-badge').textContent).toBe('PATCHED // VERIFIED');
  });

  it('never celebrates a recovered state that has no passing verification', async () => {
    const es = await renderConnected();
    send(es, ev(1, 'repair', {}));
    expect(screen.getByTestId('so-holy').getAttribute('data-stage')).toBe('repair');
    send(es, stateEv(2, 'recovered'));
    expect(screen.queryByTestId('so-holy')).toBeNull();
    expect(battleOf('button')).toBeNull();
  });

  it('does not heal a different card than the Incident component', async () => {
    const es = await renderConnected();
    send(es, ev(1, 'repair', {}));
    expect(screen.getByTestId('so-holy').getAttribute('data-target')).toBe('button');
    for (const key of ['dataPanel', 'card', 'layout']) expect(battleOf(key)).toBeNull();
  });
});

describe('rollback and escalation', () => {
  it('rollback stops the golden light and shows a distinct warning', async () => {
    const es = await renderConnected();
    send(es, ev(1, 'repair', {}));
    expect(screen.getByTestId('so-holy')).toBeTruthy();
    send(es, ev(2, 'rollback', { snapshotId: 's' }));
    // Healing is interrupted: the beam is cut, never a salvation burst.
    expect(screen.getByTestId('so-holy').getAttribute('data-stage')).toBe('interrupted');
    expect(screen.getByTestId('so-holy').getAttribute('data-reason')).toBe('rollback');
    expect(document.querySelector('.so-holy__burst')).toBeNull();
    expect(battleOf('button')).toBe('rollback');
    expect(within(cardFor('button')).getByTestId('so-card-battle').textContent).toContain('Rollback');
  });

  it('escalation stops the golden light and shows an escalation visual', async () => {
    const es = await renderConnected();
    send(es, injection(1, 'button'));
    send(es, ev(2, 'repair', {}));
    send(es, ev(3, 'escalation', { reason: 'attempts exhausted' }));
    send(es, stateEv(4, 'escalated'));
    expect(screen.getByTestId('so-holy').getAttribute('data-stage')).toBe('interrupted');
    expect(screen.getByTestId('so-holy').getAttribute('data-reason')).toBe('escalation');
    expect(document.querySelector('.so-holy__burst')).toBeNull();
    // The ghost stays as an unresolved threat. There is no healing or victory effect.
    expect(screen.getByTestId('so-ghost').getAttribute('data-threat')).toBe('true');
    expect(screen.getByTestId('so-ghost').className).not.toContain('so-ghost--leaving');
    expect(battleOf('button')).toBe('escalation');
    expect(within(cardFor('button')).getByTestId('so-card-battle').textContent).toContain('Escalated');
  });
});

describe('reduced motion', () => {
  it('draws no overlay and keeps the static card label and outline', async () => {
    vi.stubGlobal('matchMedia', (query) => ({
      matches: query.includes('prefers-reduced-motion'), media: query, addEventListener() {}, removeEventListener() {},
    }));
    const es = await renderConnected();
    send(es, injection(1, 'button'));
    send(es, ev(2, 'repair', {}));
    expect(screen.queryByTestId('so-battle')).toBeNull();
    expect(screen.queryByTestId('so-ghost')).toBeNull();
    expect(screen.queryByTestId('so-holy')).toBeNull();
    expect(battleOf('button')).toBe('healing');
    expect(within(cardFor('button')).getByTestId('so-card-battle').textContent).toBe('Exorcist is repairing');
  });
});
