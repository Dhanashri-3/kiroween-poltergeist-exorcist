/**
 * Cinematic battle: browser checks at four screen sizes against the FAKE API harness. The Events are SYNTHETIC
 * and written by the test, so this shows how the UI reacts to the documented Event contract; it is not
 * evidence of a real repair or of a real backend run. Screenshots go to test-results/battle/.
 */
import { test, expect, openDashboard } from './support/fixtures.js';

const SIZES = [
  { name: '360', width: 360, height: 740 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1920', width: 1920, height: 1080 },
];
const INCIDENT = 'incident-battle-1';
const RUN = 'run-battle-1';
const stateEvent = (to) => ({ type: 'incident.state', component: 'incident-manager', incidentId: INCIDENT, runId: RUN, payload: { to } });
const shot = (page, size, stage) => page.screenshot({ path: `test-results/battle/${size.name}-${stage}.png` });
const card = (page) => page.locator('[data-testid="so-card"][data-key="button"]');
const fly = (page) => page.locator('.so-ghost__fly');
const injectionEvent = { type: 'chaos.injection', component: 'scenario-engine', runId: RUN, payload: { scenarioId: 's1', targetComponent: 'button' } };

const addIncident = (fake) => fake.addIncident({
  incidentId: INCIDENT, state: 'detected', component: 'button', detectedAt: new Date().toISOString(),
  attemptCount: 0, evidenceRefs: [], terminalReason: null,
});

/** Samples the ghost centre against the viewport and the target card every `every` ms for `ms` ms. */
const sampleGhost = (page, ms, every = 100) => page.evaluate(async ({ ms: total, every: step }) => {
  const out = [];
  const g = document.querySelector('.so-ghost__fly');
  const c = document.querySelector('[data-testid="so-card"][data-key="button"]');
  for (let t = 0; t < total; t += step) {
    const gr = g.getBoundingClientRect();
    const cr = c.getBoundingClientRect();
    out.push({
      x: gr.left + gr.width / 2, y: gr.top + gr.height / 2, w: gr.width,
      card: { left: cr.left, top: cr.top, right: cr.right, bottom: cr.bottom, height: cr.height },
      vw: window.innerWidth, vh: window.innerHeight,
    });
    await new Promise((res) => setTimeout(res, step));
  }
  return out;
}, { ms, every });

for (const size of SIZES) {
  test.describe(`SYNTHETIC battle at ${size.name}px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test.setTimeout(120_000);

    test('ghost flies in, strikes the card; the Exorcist descends, heals and saves it', async ({ page, fake }) => {
      addIncident(fake);
      await openDashboard(page);
      await page.locator('#so-defense-mesh').scrollIntoViewIfNeeded();
      await expect(page.getByTestId('so-ghost')).toHaveCount(0); // nothing before a live Event

      // 1. Poltergeist entry: the ghost flies INTO the dashboard, not along the screen edge.
      fake.pushEvent(injectionEvent);
      await expect(page.getByTestId('so-ghost')).toBeVisible();
      await expect(card(page)).toHaveAttribute('data-battle', 'struck');
      await page.waitForTimeout(900);
      await shot(page, size, '1-enter');
      const flight = await sampleGhost(page, 2400);
      const inner = flight.filter((s) => s.x > s.vw * 0.12 && s.x < s.vw * 0.88 && s.y > 0 && s.y < s.vh);
      expect(inner.length / flight.length).toBeGreaterThan(0.6); // mostly in the middle of the screen
      expect(flight.every((s) => s.w >= 60)).toBe(true); // a visible character, not a speck

      // 2. Attack: it dashes at the card and the strike lands.
      await expect(page.getByTestId('so-impact')).toBeAttached({ timeout: 25_000 });
      const atImpact = (await sampleGhost(page, 100, 100))[0]; // sampled first: the ghost retreats 650 ms after the strike
      await shot(page, size, '2-attack');
      await expect(page.getByTestId('so-hit')).toBeVisible();
      expect(atImpact.x).toBeGreaterThan(atImpact.card.left - 40);
      expect(atImpact.x).toBeLessThan(atImpact.card.right + 40);
      expect(atImpact.y).toBeGreaterThan(atImpact.card.top - 60);
      expect(atImpact.y).toBeLessThan(atImpact.card.bottom);
      // The lasting failure look still waits for real data: the badge is not invented by the strike.
      await expect(page.getByTestId('so-card-badge').nth(1)).not.toHaveText(/BREACHED/);

      // After the strike it backs off to a perch above the card and does not sit on the card's text.
      await page.waitForTimeout(1700);
      const perched = await sampleGhost(page, 2000, 100);
      for (const s of perched) expect(s.y).toBeLessThan(s.card.top + s.card.height * 0.2);

      // Detection: the affected card is emphasised.
      fake.pushEvent({ type: 'detection', component: 'monitor', runId: RUN, payload: { failingComponent: 'button' } });
      fake.pushEvent({ ...stateEvent('detected') });
      await expect(card(page)).toHaveAttribute('data-detected', 'true');
      await page.waitForTimeout(800);
      await shot(page, size, '3-detected');

      // 3. Exorcist response: descends and announces the diagnosis, honestly labelled.
      fake.pushEvent({ ...stateEvent('investigating') });
      fake.pushEvent({
        type: 'diagnosis', component: 'exorcist', incidentId: INCIDENT, runId: RUN,
        payload: { status: 'accepted', source: 'rule_based', diagnosis: { component: 'button', rootCause: 'onClick handler was removed (synthetic)' } },
      });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'scan');
      await expect(page.getByTestId('so-exorcist')).toBeAttached();
      await expect(page.getByTestId('so-exorcist-say')).toContainText('onClick handler was removed');
      await expect(page.getByTestId('so-exorcist-source')).toHaveText('source: rule_based');
      await page.waitForTimeout(1300);
      await shot(page, size, '4-scan');

      // 4. Healing: a golden beam from the Exorcist onto the card, intensifying through repair.
      fake.pushEvent({ ...stateEvent('repairing') });
      fake.pushEvent({ type: 'repair', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { incidentId: INCIDENT, target: 'testapp/src/Button.jsx' } });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'repair');
      await expect(page.getByTestId('so-beam')).toBeVisible();
      await page.waitForTimeout(2800);
      await shot(page, size, '5-repair');

      // A passing verification holds the beam steady. It is NOT salvation.
      fake.pushEvent({ ...stateEvent('verifying') });
      fake.pushEvent({
        type: 'verification', component: 'verifier', incidentId: INCIDENT, runId: RUN,
        payload: { incidentId: INCIDENT, verificationId: 'v-1', overall: 'pass', attemptNo: 1, checks: [{ checkId: 'c1', outcome: 'pass' }] },
      });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'verify');
      await expect(page.getByTestId('so-wash')).toHaveCount(0);
      await expect(card(page)).not.toHaveAttribute('data-battle', 'recovered');
      await page.waitForTimeout(1200);
      await shot(page, size, '6-verify');

      // 5. Salvation: only now, with the authoritative recovered state.
      fake.pushEvent({ ...stateEvent('recovered') });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'recovered');
      await expect(page.getByTestId('so-wash')).toBeVisible();
      await page.waitForTimeout(550);
      await shot(page, size, '7-salvation');
      await expect(page.getByTestId('so-holy')).toHaveCount(0, { timeout: 6000 });
      await expect(card(page)).not.toHaveAttribute('data-battle', /.+/);
      await expect(page.getByTestId('so-card-badge').nth(1)).toHaveText('PATCHED // VERIFIED');
      await expect(page.getByTestId('so-ghost')).toHaveCount(0, { timeout: 4000 });
      await shot(page, size, '8-after');

      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });

    test('rollback cuts the beam; escalation leaves the ghost as an unresolved threat; no salvation either way', async ({ page, fake }) => {
      addIncident(fake);
      await openDashboard(page);
      await page.locator('#so-defense-mesh').scrollIntoViewIfNeeded();
      fake.pushEvent(injectionEvent);
      await expect(page.getByTestId('so-impact')).toBeAttached({ timeout: 25_000 });

      fake.pushEvent({ ...stateEvent('repairing') });
      fake.pushEvent({ type: 'repair', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { incidentId: INCIDENT } });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'repair');
      await page.waitForTimeout(1200);

      fake.pushEvent({ type: 'rollback', component: 'file-guard', incidentId: INCIDENT, runId: RUN, payload: { status: 'restored', snapshotId: 's-1' } });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'interrupted');
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-reason', 'rollback');
      await expect(card(page)).toHaveAttribute('data-battle', 'rollback');
      await page.waitForTimeout(350);
      await shot(page, size, '9-rollback');
      await expect(page.getByTestId('so-holy')).toHaveCount(0, { timeout: 4000 });

      fake.pushEvent({ ...stateEvent('repairing') });
      fake.pushEvent({ type: 'repair', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { incidentId: INCIDENT } });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'repair');
      fake.pushEvent({ type: 'escalation', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { reason: 'attempts exhausted (synthetic)' } });
      fake.pushEvent({ ...stateEvent('escalated') });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-reason', 'escalation');
      await expect(card(page)).toHaveAttribute('data-battle', 'escalation');
      await expect(page.getByTestId('so-ghost')).toHaveAttribute('data-threat', 'true');
      await page.waitForTimeout(2600);
      await shot(page, size, '10-escalation-threat');
      await expect(page.getByTestId('so-holy')).toHaveCount(0);
      await expect(page.getByTestId('so-wash')).toHaveCount(0);
      await expect(page.locator('.so-holy__burst')).toHaveCount(0);
      await expect(page.getByTestId('so-ghost')).toBeVisible(); // still there
      expect(await page.getByTestId('so-ghost').getAttribute('class')).not.toContain('leaving');
    });

    test('shows an edge chip for an off-screen target and never scrolls the page', async ({ page, fake }) => {
      addIncident(fake);
      await openDashboard(page);
      const before = await page.evaluate(() => window.scrollY);
      fake.pushEvent(injectionEvent);
      await expect(page.getByTestId('so-offscreen-chip')).toBeVisible();
      await expect(page.getByTestId('so-offscreen-chip')).toHaveText('EDGE FIREWALL \u2193');
      await page.waitForTimeout(1200);
      await shot(page, size, '11-offscreen-chip');
      await page.waitForTimeout(2500);
      expect(await page.evaluate(() => window.scrollY)).toBe(before);
    });

    test('the overlay never takes clicks or focus, and controls stay reachable', async ({ page, fake }) => {
      addIncident(fake);
      await openDashboard(page);
      fake.pushEvent(injectionEvent);
      await expect(page.getByTestId('so-ghost')).toBeVisible();
      fake.pushEvent({ ...stateEvent('repairing') });
      fake.pushEvent({ type: 'repair', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { incidentId: INCIDENT } });
      await expect(page.getByTestId('so-holy')).toBeVisible();

      const overlay = await page.evaluate(() => {
        const el = document.querySelector('.so-battle');
        const cs = getComputedStyle(el);
        return { pointerEvents: cs.pointerEvents, focusable: el.querySelectorAll('a,button,input,select,textarea,[tabindex]').length };
      });
      expect(overlay).toEqual({ pointerEvents: 'none', focusable: 0 });

      const start = page.getByRole('button', { name: 'Start chaos' });
      await start.scrollIntoViewIfNeeded();
      const box = await start.boundingBox();
      const hit = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        return el ? Boolean(el.closest('.so-battle')) : null;
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      expect(hit).toBe(false);
      await start.focus();
      await expect(start).toBeFocused();
    });
  });
}

test.describe('SYNTHETIC battle with reduced motion', () => {
  test.use({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });

  test('draws no moving overlay and keeps the static label and outline', async ({ page, fake }) => {
    addIncident(fake);
    await openDashboard(page);
    await page.locator('#so-defense-mesh').scrollIntoViewIfNeeded();
    fake.pushEvent(injectionEvent);
    await expect(card(page)).toHaveAttribute('data-battle', 'struck');
    await expect(page.getByTestId('so-ghost')).toHaveCount(0);
    await expect(page.getByTestId('so-impact')).toHaveCount(0);
    fake.pushEvent({ ...stateEvent('repairing') });
    fake.pushEvent({ type: 'repair', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { incidentId: INCIDENT } });
    await expect(card(page)).toHaveAttribute('data-battle', 'healing');
    await expect(page.getByTestId('so-holy')).toHaveCount(0);
    await expect(page.getByTestId('so-exorcist')).toHaveCount(0);
    await expect(page.getByTestId('so-card-battle').first()).toHaveText('Exorcist is repairing');
    await page.screenshot({ path: 'test-results/battle/360-reduced-motion.png' });
  });
});
