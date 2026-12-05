import { expect, test } from '@playwright/test';

async function createPlayer(page: import('@playwright/test').Page, slotNumber: 1 | 2, name: string, age: '7-9' | '10-12'): Promise<void> {
  const slot = page.getByRole('region', { name: `Player ${slotNumber} save slot` });
  await slot.getByRole('button', { name: 'Create player' }).click();
  await page.locator('#player-name').fill(name);
  await page.locator(`input[name="ageRange"][value="${age}"]`).check();
  await page.getByRole('button', { name: 'Start new game', exact: true }).click();
}

test('two player slots keep separate names, ages, and new-game resets', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Choose a player' })).toBeVisible();
  await createPlayer(page, 1, 'Ari', '7-9');

  await page.getByRole('button', { name: 'Switch player' }).click();
  await createPlayer(page, 2, 'Kai', '10-12');
  await page.getByRole('button', { name: 'Switch player' }).click();

  const firstSlot = page.getByRole('region', { name: 'Player 1 save slot' });
  const secondSlot = page.getByRole('region', { name: 'Player 2 save slot' });
  await expect(firstSlot.getByRole('heading', { name: 'Ari' })).toBeVisible();
  await expect(secondSlot.getByRole('heading', { name: 'Kai' })).toBeVisible();

  page.once('dialog', (dialog) => dialog.accept());
  await firstSlot.getByRole('button', { name: 'Start new game' }).click();
  await page.locator('#player-name').fill('Ari again');
  await page.locator('input[name="ageRange"][value="10-12"]').check();
  await page.getByRole('button', { name: 'Start new game', exact: true }).click();
  await page.getByRole('button', { name: 'Switch player' }).click();

  await expect(page.getByRole('region', { name: 'Player 1 save slot' }).getByRole('heading', { name: 'Ari again' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Player 2 save slot' }).getByRole('heading', { name: 'Kai' })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('junior-astronaut-game-slots-v1')!));
  expect(stored.slots['player-1'].ageRange).toBe('10-12');
  expect(stored.slots['player-2'].ageRange).toBe('10-12');
});
