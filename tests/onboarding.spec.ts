import { expect, test } from '@playwright/test';

test('splash leads to a named player profile and the mission directory', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#splash-screen h1')).toHaveText('Junior Astronaut Mission Trainer');
  await expect(page.locator('#splash-skip')).toBeVisible();
  await expect(page.locator('#home')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Choose a player' })).toBeVisible();
  const playerOne = page.getByRole('region', { name: 'Player 1 save slot' });
  await expect(playerOne.getByText('No saved game yet')).toBeVisible();
  await playerOne.getByRole('button', { name: 'Create player' }).click();
  await expect(page.getByRole('heading', { name: 'Start a new game' })).toBeVisible();
  await page.locator('#player-name').fill('Mae');
  await page.getByLabel('10 to 12 years old').check();
  await page.getByRole('button', { name: 'Start new game', exact: true }).click();
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('.chapter-card')).toHaveCount(6);
  await expect(page.locator('#active-player-label')).toHaveText('Playing as Mae');
  await expect(page.locator('#app')).toHaveAttribute('data-screen', 'home');
});

test('resuming a migrated Survival save closes player setup and opens the mission', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('region', { name: 'Player 1 save slot' }).getByRole('button', { name: 'Resume' }).click();
  await page.locator('#player-name').fill('Mae');
  await page.getByLabel('10 to 12 years old').check();
  await page.getByRole('button', { name: 'Continue saved game' }).click();

  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'survival');
  await expect(page.locator('#player-screen')).toBeHidden();
  await expect(page.locator('#player-form-screen')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Where will you train?' })).toBeVisible();
});

test('splash advances to player selection after three seconds', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#app')).toHaveAttribute('data-screen', 'splash');
  await expect(page.locator('#app')).toHaveAttribute('data-splash-ready', 'true');
  await expect(page.locator('#game-container canvas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose a player' })).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('#splash-screen')).toBeHidden();
  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'menu');
});

test('Skip works before image loading finishes and leaves only the menu scene', async ({ page }) => {
  await page.route('**/earthset-artemis2.jpg*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.locator('#app')).toHaveAttribute('data-screen', 'players');
  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'menu');
  await page.waitForTimeout(3200);
  await expect(page.locator('#app')).toHaveAttribute('data-screen', 'players');
});

test('splash Skip stays tappable on a narrow portrait screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#app')).toHaveAttribute('data-splash-ready', 'true');
  const canvas = await page.locator('#game-container canvas').boundingBox();
  expect(canvas?.height).toBeGreaterThanOrEqual(667);
  expect(canvas?.x).toBeLessThan(0);
  expect((canvas?.x ?? 0) + (canvas?.width ?? 0)).toBeGreaterThan(375);
  const skip = page.getByRole('button', { name: 'Skip' });
  await expect(skip).toBeInViewport();
  await skip.click();
  await expect(page.getByRole('heading', { name: 'Choose a player' })).toBeVisible();
});

