import type { Page } from '@playwright/test';

export async function enterDirectory(page: Page, age: '7-9' | '10-12' = '7-9'): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('heading', { name: 'Choose a player' }).waitFor();
  const playerOne = page.getByRole('region', { name: 'Player 1 save slot' });
  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem('junior-astronaut-game-slots-v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed.slots['player-1']?.ageRange === null;
  });
  if (saved) {
    await playerOne.getByRole('button', { name: 'Resume' }).click();
    await page.locator('#player-name').fill('Test astronaut');
    await page.locator(`input[name="ageRange"][value="${age}"]`).check();
    await page.getByRole('button', { name: 'Continue saved game' }).click();
    if (await page.locator('#chapter-view').isVisible()) {
      await page.getByRole('button', { name: 'All missions' }).click();
    }
    return;
  }
  const start = playerOne.getByRole('button', { name: /Create player|Start new game/ });
  if (await start.textContent() === 'Start new game') {
    page.once('dialog', (dialog) => dialog.accept());
  }
  await start.click();
  await page.locator('#player-name').fill('Test astronaut');
  await page.locator(`input[name="ageRange"][value="${age}"]`).check();
  await page.getByRole('button', { name: 'Start new game', exact: true }).click();
}

export async function openMission(page: Page, id: string): Promise<void> {
  await page.locator(`[data-chapter="${id}"]`).click();
  await page.getByRole('button', { name: /continue to mission/i }).click();
}
