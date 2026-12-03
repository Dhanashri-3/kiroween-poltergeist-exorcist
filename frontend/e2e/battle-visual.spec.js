/**
 * Cinematic battle: browser checks at four screen sizes against the FAKE API harness. The Events are SYNTHETIC
 * and written by the test, so this shows how the UI reacts to the documented Event contract; it is not
 * evidence of a real repair. Screenshots go to test-results/battle/.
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

for (const size of SIZES) {
  test.describe(`SYNTHETIC battle at ${size.name}px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('ghost haunts, golden light heals, verified recovery celebrates once', async ({ page, fake }) => {
      fake.addIncident({
        incidentId: INCIDENT, state: 'detected', component: 'button', detectedAt: new Date().toISOString(),
        attemptCount: 0, evidenceRefs: [], terminalReason: null,
      });
      await openDashboard(page);
      await page.locator('#so-defense-mesh').scrollIntoViewIfNeeded();
      await expect(page.getByTestId('so-ghost')).toHaveCount(0); // nothing before a live Event

      // Chaos injection: the ghost enters and flies.
      fake.pushEvent({ type: 'chaos.injection', component: 'scenario-engine', runId: RUN, payload: { scenarioId: 's1', targetComponent: 'button' } });
      await expect(page.getByTestId('so-ghost')).toBeVisible();
      await expect(card(page)).toHaveAttribute('data-battle', 'haunted');
      await page.waitForTimeout(2500);
      const a = await fly(page).evaluate((el) => el.style.transform);
      await page.waitForTimeout(700);
      const b = await fly(page).evaluate((el) => el.style.transform);
      expect(a).not.toBe(b); // it is moving
      await shot(page, size, '1-ghost');

      // The ghost never crosses a card: sample its centre for six seconds against every card rectangle.
      const trespass = await page.evaluate(async () => {
        const cards = () => [...document.querySelectorAll('[data-testid="so-card"]')].map((c) => c.getBoundingClientRect());
        const ghost = document.querySelector('.so-ghost__fly');
        let worst = 0;
        for (let i = 0; i < 60; i += 1) {
          const g = ghost.getBoundingClientRect();
          const x = g.left + g.width / 2;
          const y = g.top + g.height / 2;
          for (const r of cards()) {
            const depth = Math.min(x - r.left, r.right - x, y - r.top, r.bottom - y);
            if (depth > worst) worst = depth; // positive only while the centre is inside the card
          }
          await new Promise((res) => setTimeout(res, 100));
        }
        return worst;
      });
      expect(trespass).toBeLessThanOrEqual(1);

      // Detection: affected component is emphasised.
      fake.pushEvent({ type: 'detection', component: 'monitor', runId: RUN, payload: { failingComponent: 'button' } });
      fake.pushEvent({ ...stateEvent('detected') });
      await expect(card(page)).toHaveAttribute('data-detected', 'true');
      await page.waitForTimeout(1200);
      await shot(page, size, '2-detected');

      // Diagnosis: scanning light.
      fake.pushEvent({ ...stateEvent('investigating') });
      fake.pushEvent({ type: 'diagnosis', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { diagnosis: { component: 'button', rootCause: 'synthetic' } } });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'scan');
      await page.waitForTimeout(900);
      await shot(page, size, '3-scan');

      // Repair: converging particles, rising glow.
      fake.pushEvent({ ...stateEvent('repairing') });
      fake.pushEvent({ type: 'repair', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { incidentId: INCIDENT, target: 'testapp/src/Button.jsx' } });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'repair');
      await page.waitForTimeout(2600);
      await shot(page, size, '4-repair');

      // Passing verification: steady pulse, still not recovered.
      fake.pushEvent({ ...stateEvent('verifying') });
      fake.pushEvent({
        type: 'verification', component: 'verifier', incidentId: INCIDENT, runId: RUN,
        payload: { incidentId: INCIDENT, verificationId: 'v-1', overall: 'pass', attemptNo: 1, checks: [{ checkId: 'c1', outcome: 'pass' }] },
      });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'verify');
      await expect(card(page)).not.toHaveAttribute('data-battle', 'recovered');
      await page.waitForTimeout(1200);
      await shot(page, size, '5-verify');

      // Authoritative recovery: one burst, then back to normal.
      fake.pushEvent({ ...stateEvent('recovered') });
      await expect(page.getByTestId('so-holy')).toHaveAttribute('data-stage', 'recovered');
      await page.waitForTimeout(500);
      await shot(page, size, '6-recovered');
      await expect(page.getByTestId('so-holy')).toHaveCount(0, { timeout: 5000 });
      await expect(card(page)).not.toHaveAttribute('data-battle', /.+/);
      await expect(page.getByTestId('so-ghost')).toHaveCount(0, { timeout: 3000 });
      await shot(page, size, '7-after');

      // The page never grew a horizontal scrollbar because of the effects.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test('the overlay never takes clicks or focus, and controls stay reachable', async ({ page, fake }) => {
      fake.addIncident({
        incidentId: INCIDENT, state: 'detected', component: 'button', detectedAt: new Date().toISOString(),
        attemptCount: 0, evidenceRefs: [], terminalReason: null,
      });
      await openDashboard(page);
      fake.pushEvent({ type: 'chaos.injection', component: 'scenario-engine', runId: RUN, payload: { scenarioId: 's1', targetComponent: 'button' } });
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
    fake.addIncident({
      incidentId: INCIDENT, state: 'detected', component: 'button', detectedAt: new Date().toISOString(),
      attemptCount: 0, evidenceRefs: [], terminalReason: null,
    });
    await openDashboard(page);
    await page.locator('#so-defense-mesh').scrollIntoViewIfNeeded();
    fake.pushEvent({ type: 'chaos.injection', component: 'scenario-engine', runId: RUN, payload: { scenarioId: 's1', targetComponent: 'button' } });
    await expect(card(page)).toHaveAttribute('data-battle', 'haunted');
    await expect(page.getByTestId('so-ghost')).toHaveCount(0);
    fake.pushEvent({ ...stateEvent('repairing') });
    fake.pushEvent({ type: 'repair', component: 'exorcist', incidentId: INCIDENT, runId: RUN, payload: { incidentId: INCIDENT } });
    await expect(card(page)).toHaveAttribute('data-battle', 'healing');
    await expect(page.getByTestId('so-holy')).toHaveCount(0);
    await expect(page.getByTestId('so-card-battle').first()).toHaveText('Exorcist is repairing');
    await page.screenshot({ path: 'test-results/battle/360-reduced-motion.png' });
  });
});
