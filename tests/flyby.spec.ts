import { openMission } from './helpers/onboarding';
import { expect, test } from '@playwright/test';
import { enterDirectory } from './helpers/onboarding';

test('pilot the rocket from the launch pad and watch its live camera move', async ({ page }) => {
  test.setTimeout(60_000);
  await enterDirectory(page);
  await openMission(page, 'flyby');
  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'flyby');
  await expect(page.locator('#game-container canvas')).toBeVisible();
  await expect(page.getByRole('img', { name: /rocket camera showing earth, moon, .*ship position/i })).toBeVisible();
  await expect(page.locator('#flyby-ship')).toBeVisible();
  await expect(page.locator('#flyby-ship text')).toHaveText('SURVEY • 01');
  expect(Number(await page.locator('#flyby-earth > circle').first().getAttribute('r'))).toBe(60);
  expect(Number(await page.locator('#flyby-moon > circle').first().getAttribute('r'))).toBe(20);
  const missionGrid = await page.locator('.flyby-panel .mission-grid').boundingBox();
  const camera = await page.locator('.flyby-panel .camera').boundingBox();
  const telemetry = await page.locator('.flyby-panel .telemetry').boundingBox();
  expect(camera?.width).toBeGreaterThan((missionGrid?.width ?? 0) * 0.5);
  expect(camera?.height).toBeGreaterThan((missionGrid?.height ?? 0) * 0.9);
  expect(telemetry?.height).toBeLessThan(50);
  expect(telemetry!.y).toBeGreaterThan(camera!.y + camera!.height * 0.75);
  await expect(page.locator('#flyby-live-camera')).toHaveAttribute('viewBox', '0 0 1000 200');
  await expect(page.locator('#flyby-orbit-guide')).toHaveCount(0);
  await expect(page.locator('.flyby-panel .first-person')).toHaveCount(0);
  await expect(page.locator('#flyby-action-dock')).toBeInViewport();
  await expect(page.locator('#fuel-fill')).toBeInViewport();
  await expect(page.locator('#battery-store')).toBeInViewport();

  await page.locator('#fuel-fill').evaluate((input: HTMLInputElement) => {
    input.value = '25';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#battery-store').evaluate((input: HTMLInputElement) => {
    input.value = '75';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.getByText(/fly around the moon once/i)).toBeVisible();
  await expect(page.locator('#flyby-orbit-guide')).toHaveCount(0);
  await expect(page.locator('#flyby-orbit-label')).toContainText('MOON CIRCUIT');
  await expect(page.locator('#flyby-time')).toHaveCount(0);
  const startingPosition = await page.locator('#flyby-position').textContent();
  await page.getByRole('button', { name: /launch the survey rocket/i }).click();
  await expect(page.locator('#flyby-ship')).toHaveAttribute('transform', /scale\(\.28\)/);
  await expect(page.locator('#flyby-fuel')).toHaveText('25%');
  await expect(page.locator('#flyby-battery')).toHaveText('75%');
  await page.keyboard.press('p');
  await expect(page.locator('#flyby-message')).toContainText('Crater photographs unavailable here');
  await page.keyboard.press('r');
  await expect(page.locator('#flyby-message')).toContainText('Radiation readings unavailable here');
  await page.keyboard.press('s');
  await expect(page.locator('#flyby-message')).toContainText('Sunlight readings unavailable here');
  await page.keyboard.press('g');
  await expect(page.locator('#flyby-message')).toContainText('Lunar gravity reading unavailable here');
  await expect(page.locator('#flyby-action-dock')).toBeInViewport();
  await expect(page.locator('#flyby-action-dock')).toHaveCSS('position', 'relative');
  await expect(page.getByRole('button', { name: /Crater photographs/i })).toBeInViewport();
  const thrusterButton = page.getByRole('button', { name: 'Thrust forward' });
  for (let pulse = 0; pulse < 8; pulse += 1) {
    await thrusterButton.click();
  }

  await expect(page.locator('#flyby-position')).not.toHaveText(startingPosition ?? '');
  await expect(page.locator('#flyby-camera-state')).toContainText('LIVE');
  const rocket = await page.locator('#flyby-ship').boundingBox();
  const earth = await page.locator('#flyby-earth').boundingBox();
  const liveCamera = await page.locator('#flyby-live-camera').boundingBox();
  const liveTelemetry = await page.locator('.flyby-panel .telemetry').boundingBox();
  expect(rocket).not.toBeNull();
  expect(earth).not.toBeNull();
  expect(rocket!.x).toBeGreaterThanOrEqual(liveCamera!.x);
  expect(rocket!.x + rocket!.width).toBeLessThanOrEqual(liveCamera!.x + liveCamera!.width);
  expect(rocket!.y + rocket!.height).toBeLessThan(liveTelemetry!.y);
  expect(earth!.width).toBeGreaterThan(rocket!.width * 10);
  expect(earth!.x).toBeLessThan(liveCamera!.x);
  const moon = await page.locator('#flyby-moon').boundingBox();
  expect(moon!.width).toBeLessThan(earth!.width);
  expect(moon!.width).toBeGreaterThan(rocket!.width * 2);
  await expect(page.locator('#flyby-moon')).toHaveAttribute('transform', /scale\(1.4\)/);
  await expect(page.getByText(/release to brake/i)).toBeVisible();
  await page.getByRole('button', { name: 'Restart flight' }).click();
  await expect(page.getByRole('button', { name: /launch the survey rocket/i })).toBeVisible();

  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#home')).toBeVisible();
});


test('launch responds immediately to held keyboard controls and can be restarted', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 700 });
  await enterDirectory(page);
  await openMission(page, 'flyby');
  const start = await page.locator('#flyby-position').textContent();
  await page.getByRole('button', { name: /launch the survey rocket/i }).click();
  await page.keyboard.down('ArrowUp');
  await expect(page.locator('#flyby-position')).not.toHaveText(start ?? '', { timeout: 3000 });
  await page.keyboard.up('ArrowUp');
  await expect(page.locator('#flyby-flight-message')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restart flight' })).toBeInViewport();
  await page.getByRole('button', { name: 'Restart flight' }).click();
  await expect(page.locator('#flyby-position')).toHaveText(start ?? '');
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#home')).toBeVisible();
});


test('turns the ship and flies forward or backward in the direction it faces', async ({ page }) => {
  await enterDirectory(page);
  await openMission(page, 'flyby');
  await page.getByRole('button', { name: /launch the survey rocket/i }).click();
  const ship = page.locator('#flyby-ship');
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => {
    const transform = await ship.getAttribute('transform');
    return Number(transform?.match(/rotate\(([-.\d]+)\)/)?.[1] ?? 0);
  }).toBeGreaterThan(60);
  await page.keyboard.up('ArrowRight');
  const readX = async () => Number((await page.locator('#flyby-position').textContent())?.split(',')[0]);
  const beforeForward = await readX();
  await page.keyboard.down('ArrowUp');
  await expect.poll(readX).toBeGreaterThan(beforeForward + 2);
  await page.keyboard.up('ArrowUp');
  // Let the automatic braking settle before checking reverse thrust.
  await expect.poll(async () => Number((await page.locator('#flyby-speed').textContent())?.split(' ')[0])).toBeLessThan(4);
  const beforeReverse = await readX();
  await page.getByRole('button', { name: 'Thrust backward' }).click();
  await page.keyboard.down('ArrowDown');
  await expect.poll(readX).toBeLessThan(beforeReverse - 2);
  await page.keyboard.up('ArrowDown');
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#home')).toBeVisible();
});


test('an asteroid collision shows a failure screen and Retry starts a fresh flight', async ({ page }) => {
  test.setTimeout(40_000);
  await enterDirectory(page);
  await openMission(page, 'flyby');
  await expect(page.locator('#fuel-fill')).toHaveValue('30');
  await page.getByRole('button', { name: /launch the survey rocket/i }).click();
  let left = false, right = false, forward = false;
  const setKey = async (key: string, pressed: boolean, wasPressed: boolean) => {
    if (pressed !== wasPressed) {
      if (pressed) await page.keyboard.down(key);
      else await page.keyboard.up(key);
    }
  };
  for (let i = 0; i < 200 && !(await page.getByRole('dialog').isVisible()); i += 1) {
    const [x, y] = (await page.locator('#flyby-position').innerText()).split(',').map(Number);
    const transform = await page.locator('#flyby-ship').getAttribute('transform');
    const rotation = Number(transform?.match(/rotate\(([-.\d]+)\)/)?.[1] ?? 0);
    const heading = (90 - rotation) * Math.PI / 180;
    const target = Math.atan2((185 - y) * 92 / 600, (340 - x) * 964 / 1000);
    const turn = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
    const nextLeft = turn > 0.08, nextRight = turn < -0.08, nextForward = Math.abs(turn) < 0.25;
    await setKey('ArrowLeft', nextLeft, left);
    await setKey('ArrowRight', nextRight, right);
    await setKey('ArrowUp', nextForward, forward);
    left = nextLeft; right = nextRight; forward = nextForward;
    await page.waitForTimeout(80);
  }
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowLeft');
  const dialog = page.getByRole('dialog', { name: 'Mission failed' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Asteroid hit')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Retry' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Retry' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: /launch the survey rocket/i })).toBeVisible();
  await expect(page.locator('#flyby-fuel')).toHaveText('30%');
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#home')).toBeVisible();
});


test('a full Moon circuit and return to Earth shows the completion screen', async ({ page }) => {
  test.setTimeout(120_000);
  await enterDirectory(page);
  await openMission(page, 'flyby');
  await page.getByRole('button', { name: /launch the survey rocket/i }).click();
  const points = [[250, 300], [540, 340], [600, 330], [600, 590], [950, 590],
    [950, 50], [600, 50], [600, 590], [540, 340], [250, 300], [100, 90]];
  let waypoint = 0;
  let left = false, right = false, forward = false;
  const setKey = async (key: string, pressed: boolean, previous: boolean) => {
    if (pressed !== previous) {
      if (pressed) await page.keyboard.down(key); else await page.keyboard.up(key);
    }
  };
  for (let i = 0; i < 1000 && !(await page.getByRole('dialog').isVisible()); i += 1) {
    const [x, y] = (await page.locator('#flyby-position').innerText()).split(',').map(Number);
    const [targetX, targetY] = points[waypoint];
    if (Math.abs(targetX - x) < 20 && Math.abs(targetY - y) < 65 && waypoint < points.length - 1) {
      waypoint += 1;
      continue;
    }
    const transform = await page.locator('#flyby-ship').getAttribute('transform');
    const rotation = Number(transform?.match(/rotate\(([-.\d]+)\)/)?.[1] ?? 0);
    const heading = (90 - rotation) * Math.PI / 180;
    const target = Math.atan2((targetY - y) * 92 / 600, (targetX - x) * 964 / 1000);
    const turn = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
    const nextLeft = turn > 0.08, nextRight = turn < -0.08, nextForward = Math.abs(turn) < 0.25;
    await setKey('ArrowLeft', nextLeft, left);
    await setKey('ArrowRight', nextRight, right);
    await setKey('ArrowUp', nextForward, forward);
    left = nextLeft; right = nextRight; forward = nextForward;
    await page.waitForTimeout(80);
  }
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowLeft');
  const dialog = page.getByRole('dialog', { name: 'You successfully completed the mission!' });
  await expect(dialog).toBeVisible();
  await expect(page.locator('#flyby-ship')).toBeHidden();
  await expect(page.getByRole('progressbar', { name: 'Flyby mission progress' })).toHaveAttribute('aria-valuenow', '100');
  await dialog.getByRole('button', { name: 'Launch the rover mission' }).click();
  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'robots');
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#home')).toBeVisible();
});

test('Flyby resumes the saved flight after reloading', async ({ page }) => {
  await enterDirectory(page);
  await openMission(page, 'flyby');
  const initialPosition = await page.locator('#flyby-position').textContent();
  await page.getByRole('button', { name: /launch the survey rocket/i }).click();
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1400);
  await page.keyboard.up('ArrowUp');
  await expect(page.locator('#flyby-position')).not.toHaveText(initialPosition ?? '');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('region', { name: 'Player 1 save slot' }).getByRole('button', { name: 'Resume' }).click();

  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'flyby');
  await expect(page.locator('[data-mission-panel="flyby"]')).toBeVisible();
  await expect(page.locator('#flyby-position')).not.toHaveText(initialPosition ?? '');
  await expect(page.getByRole('button', { name: 'All missions' })).toBeVisible();
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#home')).toBeVisible();
});


test('touching the visible edge of the Moon causes a crash', async ({ page }) => {
  test.setTimeout(40_000);
  await enterDirectory(page);
  await openMission(page, 'flyby');
  await page.getByRole('button', { name: /launch the survey rocket/i }).click();
  const points = [[250, 300], [540, 340], [700, 330], [790, 330]];
  let waypoint = 0, left = false, right = false, forward = false;
  const setKey = async (key: string, pressed: boolean, previous: boolean) => {
    if (pressed !== previous) {
      if (pressed) await page.keyboard.down(key); else await page.keyboard.up(key);
    }
  };
  for (let i = 0; i < 300 && !(await page.getByRole('dialog').isVisible()); i += 1) {
    const [x, y] = (await page.locator('#flyby-position').innerText()).split(',').map(Number);
    let [targetX, targetY] = points[waypoint];
    if (Math.hypot(targetX - x, targetY - y) < 12 && waypoint < points.length - 1) {
      waypoint += 1;
      [targetX, targetY] = points[waypoint];
    }
    const rotation = Number((await page.locator('#flyby-ship').getAttribute('transform'))?.match(/rotate\(([-.\d]+)\)/)?.[1] ?? 0);
    const heading = (90 - rotation) * Math.PI / 180;
    const target = Math.atan2((targetY - y) * 92 / 600, (targetX - x) * 964 / 1000);
    const turn = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
    const nextLeft = turn > 0.08, nextRight = turn < -0.08, nextForward = Math.abs(turn) < 0.25;
    await setKey('ArrowLeft', nextLeft, left);
    await setKey('ArrowRight', nextRight, right);
    await setKey('ArrowUp', nextForward, forward);
    left = nextLeft; right = nextRight; forward = nextForward;
    await page.waitForTimeout(60);
  }
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowLeft');
  const dialog = page.getByRole('dialog', { name: 'Mission failed' });
  await expect(dialog.getByText('The spacecraft hit the Moon.')).toBeVisible();
  const [x, y] = (await page.locator('#flyby-position').innerText()).split(',').map(Number);
  const visibleDistance = Math.hypot((x - 790) * 964 / 1000, (y - 330) * 92 / 600);
  expect(visibleDistance).toBeGreaterThan(24);
  expect(visibleDistance).toBeLessThanOrEqual(32);
  await dialog.getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#home')).toBeVisible();
});
