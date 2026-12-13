import { openMission } from './helpers/onboarding';
import { expect, test } from '@playwright/test';
import { enterDirectory } from './helpers/onboarding';
import { power } from '../src/facts/power';
import { regions } from '../src/data/chapter5/regions';
import { chapter5Facts } from '../src/data/chapter5/facts';
import { LABEL_WORDS } from '../src/facts/types';
import { getSource } from '../src/facts/sources';

test('the same choices produce the same saved game state in both age modes', async ({ browser }) => {
  test.setTimeout(90_000);
  const results: unknown[] = [];
  for (const age of ['7-9', '10-12'] as const) {
    const page = await browser.newPage();
    await enterDirectory(page, age);
    await openMission(page, 'survival');
    await page.getByRole('button', { name: 'Near the south pole' }).click();
    await page.getByRole('button', { name: 'Choose Haworth' }).click();
    await page.getByRole('button', { name: 'Begin Into the dark' }).click();
    for (let day = 1; day <= 5; day++) {
      await page.locator(`[data-action="${day === 1 ? 'lab' : 'rest'}"]`).click();
      if (day < 5) await page.getByRole('button', { name: `Continue to day ${day + 1}` }).click();
    }
    await page.getByRole('button', { name: 'Go on to the next challenge anyway' }).click();
    results.push(await page.evaluate(() => {
      const slots = JSON.parse(localStorage.getItem('junior-astronaut-game-slots-v1')!);
      return slots.slots['player-1'].checkpoints.survival.data;
    }));
    await page.close();
  }
  expect(results[0]).toEqual(results[1]);
});

test('Survival resumes the selected region and current challenge day after reloading', async ({ page }) => {
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Into the dark' }).click();
  await page.locator('[data-action="lab"]').click();
  await expect(page.getByRole('heading', { name: 'Day 1 results' })).toBeVisible();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('region', { name: 'Player 1 save slot' }).getByRole('button', { name: 'Resume' }).click();

  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'survival');
  await expect(page.getByRole('heading', { name: 'Into the dark' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Day 2 of 6' })).toBeVisible();
  await expect(page.locator('.survival-progress-strip')).toContainText('Into the dark');
});

test('younger Mons Mouton planning avoids percentages', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '7-9');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Mons Mouton' }).click();
  await page.getByRole('button', { name: 'Begin Storm alert' }).click();
  await expect(page.getByText('Mons Mouton has rough ground. The longer walk back adds more radiation.')).toBeVisible();
  await expect(page.locator('#survival-site')).not.toContainText(/\d\s*%/);
});

test('younger what-if results use bars and no percentages', async ({ page }) => {
  await enterDirectory(page, '7-9');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Into the dark' }).click();
  for (let day = 1; day <= 5; day++) {
    await page.locator('[data-action="rest"]').click();
    if (day < 5) await page.getByRole('button', { name: `Continue to day ${day + 1}` }).click();
  }
  const comparison = page.getByRole('region', { name: /What if day/ });
  await comparison.getByRole('button', { name: 'Compare choices' }).click();
  await expect(comparison.locator('.survival-what-if-columns progress')).toHaveCount(8);
  await expect(comparison).not.toContainText(/\d\s*%/);
  await expect(comparison.getByRole('combobox')).toHaveCount(0);
});

test('what-if compares the same challenge and branches from the chosen morning', async ({ page }) => {
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Into the dark' }).click();
  for (let day = 1; day <= 5; day++) {
    await page.locator('[data-action="rest"]').click();
    if (day < 5) await page.getByRole('button', { name: `Continue to day ${day + 1}` }).click();
  }
  await page.locator('.survival-day-cards button').nth(2).click();
  const detail = page.getByRole('region', { name: 'Day details' });
  await detail.getByRole('button', { name: 'What if?' }).click();
  const comparison = page.getByRole('region', { name: 'What if day 3' });
  await comparison.getByRole('button', { name: 'Compare choices' }).click();
  await expect(comparison.getByRole('heading', { name: 'What you did' })).toBeVisible();
  await expect(comparison).toContainText('Same light pattern. Only the Day 3 choice changed.');
  await expect(comparison.locator('.survival-what-if-columns section')).toHaveCount(2);
  await comparison.getByRole('button', { name: 'Try it for real from Day 3' }).click();
  await expect(page.getByRole('heading', { name: 'Into the dark' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Day 3 of 6' })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('junior-astronaut-chapter5-progress-v1')!));
  expect(saved).toBeNull();
});

test('source catalog resolves a source displayed in the equator briefing', async ({ page }) => {
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the equator', exact: true }).click();
  const item = page.locator('[data-fact-id="power.equatorNight"]');
  const sourceKey = power.equatorNight.sources[0];
  await expect(item.locator('small a')).toHaveCount(power.equatorNight.sources.length);
  const source = await page.evaluate(async (key) => {
    const path = '/src/facts/sources.ts';
    const registry = await import(path);
    return registry.getSource(key);
  }, sourceKey);
  expect(source.key).toBe(sourceKey);
  expect(source.title).toBeTruthy();
  await expect(item.locator('small a').first()).toHaveAttribute('href', source.url);
  await expect(item).not.toContainText(sourceKey);
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'menu');
});

test('Survival plays landing audio and short radio tones and lets players mute them', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete');
    const target = window as Window & {
      survivalTestAudioEvents: string[];
      survivalTestToneEvents: number[];
      survivalTestLandingAudio: HTMLMediaElement | null;
    };
    target.survivalTestAudioEvents = [];
    target.survivalTestToneEvents = [];
    target.survivalTestLandingAudio = null;
    HTMLMediaElement.prototype.play = function () {
      target.survivalTestAudioEvents.push(this.src);
      if (this.src.includes('eagle-has-landed')) target.survivalTestLandingAudio = this;
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      target.survivalTestAudioEvents.push(`paused:${this.src}`);
    };
    const createOscillator = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      target.survivalTestToneEvents.push(performance.now());
      return createOscillator.call(this);
    };
  });
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await expect(page.locator('.survival-landing-lander')).toHaveCSS('animation-duration', '1.96s');

  const soundToggle = page.getByRole('button', { name: 'Sound effects: On' });
  await expect(soundToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'NASA historical recordings' })).toHaveAttribute('href', 'https://www.nasa.gov/historical-sounds/');
  await expect.poll(() => page.evaluate(() => (window as Window & { survivalTestAudioEvents: string[] }).survivalTestAudioEvents
    .some(url => url.includes('eagle-has-landed')))).toBe(true);

  await soundToggle.click();
  await expect(page.getByRole('button', { name: 'Sound effects: Off' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('status')).toHaveText('Sound effects are muted.');
  await expect.poll(() => page.evaluate(() => (window as Window & { survivalTestAudioEvents: string[] }).survivalTestAudioEvents
    .some(url => url.startsWith('paused:')))).toBe(true);
  await expect(page.getByRole('button', { name: 'Skip landing animation' })).toBeEnabled();

  await page.getByRole('button', { name: 'Skip landing animation' }).click();
  await page.getByRole('button', { name: 'Begin Can you hear us?' }).click();
  await expect(page.getByRole('heading', { name: 'Can you hear us?' })).toBeVisible();
  let played = await page.evaluate(() => (window as Window & { survivalTestAudioEvents: string[] }).survivalTestAudioEvents);
  expect(played.some(url => url.includes('radio-message-in-'))).toBe(false);
  await page.getByRole('button', { name: 'Sound effects: Off' }).click();
  await expect(page.getByRole('button', { name: 'Sound effects: On' })).toHaveAttribute('aria-pressed', 'true');
  const tonesBeforeSend = await page.evaluate(() => (window as Window & { survivalTestToneEvents: number[] }).survivalTestToneEvents.length);
  await page.getByRole('button', { name: /Rock science/ }).click();
  played = await page.evaluate(() => (window as Window & { survivalTestAudioEvents: string[] }).survivalTestAudioEvents);
  expect(played.some(url => url.includes('radio-message-in-'))).toBe(false);
  const tonesAfterSend = await page.evaluate(() => (window as Window & { survivalTestToneEvents: number[] }).survivalTestToneEvents.length);
  expect(tonesAfterSend - tonesBeforeSend).toBe(3);
});

test('landing cannot be skipped until the NASA audio ends', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete');
    const target = window as Window & { survivalTestLandingAudio: HTMLMediaElement | null };
    target.survivalTestLandingAudio = null;
    HTMLMediaElement.prototype.play = function () {
      target.survivalTestLandingAudio = this;
      return Promise.resolve();
    };
  });
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();

  await expect(page.getByRole('button', { name: 'Wait for landing audio' })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => Boolean(
    (window as Window & { survivalTestLandingAudio: HTMLMediaElement | null }).survivalTestLandingAudio,
  ))).toBe(true);
  await page.evaluate(() => {
    const audio = (window as Window & { survivalTestLandingAudio: HTMLMediaElement | null }).survivalTestLandingAudio;
    audio?.dispatchEvent(new Event('ended'));
  });
  await expect(page.getByRole('button', { name: 'Skip landing animation' })).toBeEnabled();
});

test('standardized Survival Back follows one previous screen at a time', async ({ page }) => {
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await expect(page.locator('#survival-back-button')).toBeHidden();

  await page.getByRole('button', { name: 'Near the equator', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Why look beyond the equator?' })).toBeVisible();
  await expect(page.locator('#survival-back-button')).toBeVisible();
  const back = await page.locator('#survival-back-button').boundingBox();
  const allMissions = await page.locator('#back-button').boundingBox();
  expect(back).not.toBeNull();
  expect(allMissions).not.toBeNull();
  expect(allMissions!.x).toBeGreaterThanOrEqual(back!.x + back!.width);
  await page.locator('#survival-back-button').click();
  await expect(page.getByRole('heading', { name: 'Where will you train?' })).toBeVisible();

  await page.getByRole('button', { name: 'Near the south pole', exact: true }).click();
  await page.getByRole('button', { name: 'Choose Haworth', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Choose a training challenge' })).toBeVisible();
  await page.locator('#survival-back-button').click();
  await expect(page.getByRole('heading', { name: 'Choose a south pole region' })).toBeVisible();
  await page.locator('#survival-back-button').click();
  await expect(page.getByRole('heading', { name: 'Where will you train?' })).toBeVisible();
});

test('Survival challenges switch between stacked mobile and side-by-side laptop layouts', async ({ page }) => {
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole', exact: true }).click();
  await page.getByRole('button', { name: 'Choose Haworth', exact: true }).click();
  await page.getByRole('button', { name: 'Begin Into the dark' }).click();
  const astronaut = () => page.getByRole('region', { name: 'Crew and day status' }).getByRole('img', { name: /astronaut/i });
  let astronautBox = await astronaut().boundingBox();
  expect(astronautBox).not.toBeNull();
  expect(astronautBox!.width).toBeGreaterThanOrEqual(140);
  expect(astronautBox!.height).toBeGreaterThanOrEqual(190);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole', exact: true }).click();
  await page.getByRole('button', { name: 'Choose Haworth', exact: true }).click();
  await page.getByRole('button', { name: 'Begin Into the dark' }).click();
  astronautBox = await astronaut().boundingBox();
  expect(astronautBox).not.toBeNull();
  expect(astronautBox!.width).toBeGreaterThanOrEqual(115);
  expect(astronautBox!.height).toBeGreaterThanOrEqual(165);
  const mobileLayout = page.locator('.survival-challenge-layout');
  const mobileSidebar = mobileLayout.locator(':scope > :first-child');
  const mobileMain = page.locator('.survival-challenge-main');
  await expect(mobileLayout).toBeVisible();
  await expect(mobileSidebar.locator('.survival-sidebar')).toBeVisible();
  await expect(mobileMain).toBeVisible();
  expect(await mobileLayout.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(1);
  await expect(mobileSidebar).toHaveCSS('position', 'static');

  await page.setViewportSize({ width: 1024, height: 768 });
  astronautBox = await astronaut().boundingBox();
  expect(astronautBox).not.toBeNull();
  expect(astronautBox!.width).toBeGreaterThanOrEqual(140);
  expect(astronautBox!.height).toBeGreaterThanOrEqual(190);
  await expect(mobileLayout).toBeVisible();
  await expect(mobileSidebar.locator('.survival-sidebar')).toBeVisible();
  await expect(mobileMain).toBeVisible();
  expect(await mobileLayout.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
  await expect(mobileSidebar).toHaveCSS('position', 'sticky');
  const sidebarBox = await mobileSidebar.boundingBox();
  const mainBox = await mobileMain.boundingBox();
  expect(sidebarBox).not.toBeNull();
  expect(mainBox).not.toBeNull();
  expect(mainBox!.x).toBeGreaterThan(sidebarBox!.x);
});

for (const age of ['7-9', '10-12'] as const) {
  test(`Storm Alert keeps its sourced facts visible during play for age ${age}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
    await enterDirectory(page, age);
    await openMission(page, 'survival');
    await page.getByRole('button', { name: 'Near the south pole' }).click();
    await page.getByRole('button', { name: 'Choose Haworth' }).click();
    await page.getByRole('button', { name: 'Begin Storm alert' }).click();
    await page.getByRole('button', { name: 'Quiet Sun' }).click();
    await page.getByRole('button', { name: 'Start Storm alert' }).click();

    const ids = ['radiation.watershield', 'radiation.doseQuietSun', 'radiation.stormLimit'] as const;
    await expect(page.locator('#survival-site [data-fact-id]')).toHaveCount(ids.length);
    for (const id of ids) {
      const fact = chapter5Facts[id];
      const item = page.locator(`#survival-site [data-fact-id="${id}"]`);
      await expect(item).toBeVisible();
      await expect(item.locator('p')).toHaveText(age === '7-9' ? fact.young : fact.older);
      const links = item.locator('small a');
      await expect(links).toHaveCount(fact.sources.length);
      for (const [index, sourceKey] of fact.sources.entries()) {
        const source = getSource(sourceKey);
        if (!source) throw new Error(`Missing source: ${sourceKey}`);
        await expect(links.nth(index)).toHaveAttribute('href', source.url);
      }
    }

    await page.getByRole('button', { name: 'All missions' }).click();
    await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'menu');
  });
}

for (const age of ['7-9', '10-12'] as const) {
  test(`first training follows all five challenges and reaches the final debrief for ${age}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const longText = new Set<string>();
    const audit = async () => {
      const facts = await page.evaluate(async () => {
        const path = '/src/data/chapter5/site.ts';
        const { factText } = await import(path);
        const profilePath = '/src/playerProfile.ts';
        const { getPlayerProfile } = await import(profilePath);
        return [...document.querySelectorAll<HTMLElement>('#survival-site [data-fact-id]')].map(element => ({ actual: element.querySelector('p')?.textContent, expected: factText(element.dataset.factId, getPlayerProfile().ageRange) }));
      });
      for (const fact of facts) expect(fact.actual).toBe(fact.expected);
      if (age === '7-9') {
        await expect(page.locator('#survival-site')).not.toContainText(/\d\s*%/);
        const long = await page.locator('#survival-site p').allTextContents();
        for (const text of long) if (text.split(/(?<!\d)[.!?](?!\d)/).filter(part => part.trim()).length > 2) longText.add(text);
      } else await expect(page.locator('[data-age-tip]')).toHaveCount(0);
    };
    const expectChallengeScene = async (id: string, label: string, animation: string) => {
      const scene = page.locator(`[data-survival-vignette="${id}"]`);
      await expect(scene).toHaveCount(1);
      await expect(scene).toHaveAttribute('aria-label', label);
      await expect(scene.locator('.survival-vignette-object')).toHaveCSS('animation-name', animation);
    };
    const expectCrewDisplay = async (dayLabel: RegExp) => {
      const status = page.getByRole('region', { name: 'Crew and day status' });
      await expect(status).toBeVisible();
      await expect(status.locator('h2')).toContainText(dayLabel);
      await expect(status.getByRole('img', { name: /astronaut/i })).toBeVisible();
      await expect(status.locator('.survival-astronaut-hand')).toHaveCount(2);
      const gauges = page.getByRole('complementary', { name: 'Challenge resources' });
      await expect(gauges.locator('.survival-resource-robot-face')).toBeVisible();
      await expect(gauges.locator('.survival-robot')).toHaveCount(0);
      expect(await gauges.locator('.survival-gauge').count()).toBeGreaterThan(0);
      const statusBox = await status.boundingBox();
      const gaugeBox = await gauges.boundingBox();
      expect(statusBox).not.toBeNull();
      expect(gaugeBox).not.toBeNull();
      expect(statusBox!.x).toBeGreaterThan(gaugeBox!.x);
    };
    await enterDirectory(page, age);
    await openMission(page, 'survival');
    if (age === '7-9') {
      await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('Storage disabled'); }; });
    }
    await audit();
    await page.getByRole('button', { name: 'Near the equator' }).click();
    await audit();
    await page.locator('#survival-back-button').click();
    await page.getByRole('button', { name: 'Near the south pole' }).click();
    await audit();
    await page.getByRole('button', { name: 'Choose Haworth' }).click();
    await expect(page.getByRole('button', { name: 'Begin Storm alert' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Begin Into the dark' }).click();
    await expectChallengeScene('dark', 'Into the dark animated scene', 'survival-moon-drift');
    await expectCrewDisplay(/^Day 1 of 6$/);
    await audit();
    await expect(page.locator('#survival-site [data-fact-id]')).toHaveCount(5);
    const darkMoonwalk = page.getByRole('button', { name: /Moonwalk for science/ });
    await expect(darkMoonwalk.locator('.survival-action-gain')).toContainText('+2 science');
    await expect(darkMoonwalk).toContainText('−10 kWh');
    await expect(darkMoonwalk).toContainText('−1.5 kg oxygen');
    expect(await darkMoonwalk.locator('.survival-action-gain').first().evaluate(el => getComputedStyle(el).color)).toBe('rgb(134, 239, 172)');
    expect(await darkMoonwalk.locator('.survival-action-cost').first().evaluate(el => getComputedStyle(el).color)).toBe('rgb(252, 165, 165)');
    await expect(page.locator('[data-age-tip]')).toHaveCount(age === '7-9' ? 1 : 0);
    await expect(page.getByRole('navigation', { name: 'Training progress' })).toContainText('Ice to air');
    for (let day = 1; day <= 6; day++) {
      await page.getByRole('combobox', { name: 'Make oxygen today (kg)' }).selectOption(day === 1 ? '1' : day >= 5 ? '2' : '0');
      await page.locator(`[data-action="${day === 1 ? 'lab' : day >= 5 ? 'moonwalk' : 'rest'}"]`).click();
      await audit();
      if (day < 6) await page.getByRole('button', { name: `Continue to day ${day + 1}` }).click();
    }
    await page.getByRole('button', { name: 'Next challenge' }).click();
    await expect(page.getByRole('heading', { name: 'Plan Storm alert' })).toBeVisible();
    await expectChallengeScene('storm', 'Storm alert animated scene', 'survival-sun-pulse');
    await page.getByRole('button', { name: 'Quiet Sun' }).click();
    await audit();
    await expect(page.locator('#survival-site [data-fact-id]')).toHaveCount(3);
    await page.getByRole('button', { name: 'Start Storm alert' }).click();
    await expectChallengeScene('storm', 'Storm alert animated scene', 'survival-sun-pulse');
    await expectCrewDisplay(/^Day 1 of 6$/);
    await expect(page.locator('#survival-site [data-fact-id]')).toHaveCount(3);
    await expect(page.locator('[data-fact-id="radiation.watershield"]')).toBeVisible();
    await expect(page.locator('[data-fact-id="radiation.doseQuietSun"]')).toBeVisible();
    await expect(page.locator('[data-fact-id="radiation.stormLimit"]')).toBeVisible();
    await expect(page.locator('#survival-site [data-fact-id] small a').first()).toHaveAttribute('href', /^https:\/\//);
    await audit();
    const stormMoonwalk = page.getByRole('button', { name: /Moonwalk for science/ });
    await expect(stormMoonwalk.locator('.survival-action-gain')).toContainText('+2 science');
    await expect(stormMoonwalk).toContainText('−10 kWh');
    await expect(stormMoonwalk).toContainText('−1.5 kg oxygen');
    await page.locator('.survival-log-button').click();
    await expect(page.getByRole('region', { name: 'Decision log' }).locator('li')).toHaveCount(0);
    await page.locator('.survival-log-button').click();
    for (let day = 1; day <= 6; day++) {
      await page.getByRole('combobox', { name: 'Oxygen to make today (kg)' }).selectOption(day >= 5 ? '1' : '0');
      const stormToday = await page.getByText('A space weather storm is happening today.', { exact: true }).count();
      await page.getByRole('button', { name: stormToday ? /^Take shelter/ : /^Rest/ }).click();
      await audit();
    }
    await page.getByRole('button', { name: 'Next challenge' }).click();
    await expectChallengeScene('contact', 'Can you hear us? animated scene', 'survival-radio-bob');
    await expectCrewDisplay(/^Day 1 of 6:/);
    await expect(page.locator('#survival-site [data-fact-id]')).toHaveCount(3);
    const contactLab = page.getByRole('button', { name: /Lab science/ });
    await expect(contactLab.locator('.survival-action-gain')).toContainText('+2 data points');
    await expect(contactLab.locator('.survival-action-cost')).toContainText('−50 kWh');
    const send = page.getByRole('button', { name: /Send data/ });
    await expect(send.locator('.survival-action-cost')).toContainText('−15 kWh');
    const rock = page.getByRole('button', { name: /Rock science/ });
    await expect(rock.locator('.survival-action-gain').first()).toContainText('+1 data point');
    await expect(rock.locator('.survival-action-gain').nth(1)).toContainText('data points sent');
    await expect(rock.locator('.survival-action-cost')).toContainText('−40 kWh');
    const power = page.getByRole('button', { name: /Make power/ });
    await expect(power.locator('.survival-action-gain')).toContainText('+30 kWh');
    const rest = page.getByRole('button', { name: /^Rest/ });
    await expect(rest.locator('.survival-action-gain')).toHaveCount(0);
    await expect(rest.locator('.survival-action-cost')).toHaveCount(0);
    const contactGainColor = await contactLab.locator('.survival-action-gain').evaluate(el => getComputedStyle(el).color);
    const contactCostColor = await contactLab.locator('.survival-action-cost').evaluate(el => getComputedStyle(el).color);
    expect(contactGainColor).toBe('rgb(134, 239, 172)');
    expect(contactCostColor).toBe('rgb(252, 165, 165)');
    for (let day = 1; day <= 5; day++) {
      await page.getByRole('button', { name: day % 2 === 1 ? /Lab science/ : /Make power/ }).click();
      await audit();
    }
    await page.getByRole('button', { name: /Send data/ }).click();
    await audit();
    await page.getByRole('button', { name: 'Next challenge' }).click();
    await expectChallengeScene('fresh-food', 'Fresh food animated scene', 'survival-pot-bob');
    await expectCrewDisplay(/^Day 1 of 6$/);
    await expect(page.locator('#survival-site [data-fact-id]')).toHaveCount(7);
    const lamps = page.getByRole('button', { name: /Run the grow lamps/ });
    await expect(lamps.locator('.survival-action-gain').first()).toContainText('+31.2 g fresh food');
    await expect(lamps.locator('.survival-action-cost').first()).toContainText('−15.6 kWh');
    await expect(lamps.locator('.survival-action-gain').nth(1)).toContainText('+0 science');
    const freshGainColor = await lamps.locator('.survival-action-gain').first().evaluate(el => getComputedStyle(el).color);
    expect(freshGainColor).toBe('rgb(134, 239, 172)');
    for (let day = 1; day <= 6; day++) { await page.getByRole('button', { name: day <= 3 ? /^Run the grow lamps/ : /^Rest/ }).click(); await audit(); }
    await page.getByRole('button', { name: 'Next challenge' }).click();
    await expectChallengeScene('ice-to-air', 'Ice to air animated scene', 'survival-ice-shimmer');
    await expectCrewDisplay(/^Day 1 of 6$/);
    await expect(page.locator('#survival-site [data-fact-id]')).toHaveCount(5);
    const dig = page.getByRole('button', { name: /^Dig ice/ });
    await expect(dig.locator('.survival-action-gain')).toContainText('+9.9 kg ice');
    await expect(dig.locator('.survival-action-cost').first()).toContainText('−10 kWh');
    for (const action of ['Dig ice', 'Melt and split', 'Rest', 'Rest', 'Melt and split', 'Rest']) { await page.getByRole('button', { name: new RegExp(`^${action}`) }).click(); await audit(); }
    await page.getByRole('button', { name: 'Next challenge' }).click();
    await expect(page.getByRole('heading', { name: 'Training debrief' })).toBeVisible();
    const impactComparison = page.getByRole('region', { name: 'Mission impact comparison' });
    for (const label of [/Into the Dark: What if/, /Storm Alert: What if/, /Can You Hear Us\?: What if/, /Fresh Food: What if/, /Ice to Air: What if/]) {
      await page.getByRole('button', { name: label }).click();
      const compare = impactComparison.getByRole('button', { name: 'Compare choices' });
      if (await compare.count()) {
        await compare.click();
        await expect(impactComparison.locator('.survival-what-if-columns section')).toHaveCount(2);
        if (age === '7-9') await expect(impactComparison).not.toContainText(/\d\s*%/);
      } else {
        await expect(impactComparison).toContainText('Your recorded choices did not include a different action that improved this resource.');
      }
    }
    await audit();
    await page.getByRole('button', { name: 'Where our data comes from' }).click();
    await expect(page.getByRole('heading', { name: 'Where our data comes from' })).toBeVisible();
    await expect(page.getByText('This game was made by students, not by NASA.')).toBeVisible();
    await expect(page.locator('[data-source-key="SRC-006"] a')).toHaveAttribute('href', /DONKI/);
    await expect(page.locator('[data-source-key="SRC-R17B-04"] a')).toHaveAttribute('href', /^https:\/\//);
    await expect(page.locator('#survival-site')).not.toContainText(/SRC-[A-Z0-9-]+/);
    await expect(page.locator('[data-fact-id="moonPlaces.malpertCliff"]')).toHaveCount(1);
    await expect(page.locator('[data-setting="baseUsePerDay"]')).toContainText('made up to make it playable');
    await expect(page.getByText(/Archived, not live:/)).toContainText('2024-05');
    await page.locator('#survival-back-button').click();
    await expect(page.getByText('Science used energy.')).toBeVisible();
    if (age === '10-12') await expect(page.getByText('Energy makes oxygen.')).toBeVisible();
    await page.getByRole('button', { name: /Into the Dark: What if/ }).click();
    await expect(page.getByRole('region', { name: 'Mission impact comparison' }).getByRole('button', { name: 'Compare choices' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Mission impact comparison' })).toBeVisible();
    await page.getByRole('button', { name: 'Choose a challenge to replay' }).click();
    await expect(page.getByRole('button', { name: 'Begin Fresh food' })).toBeVisible();
    if (age === '10-12') {
      await page.reload();
      await page.getByRole('button', { name: 'Skip' }).click();
      await page.getByRole('region', { name: 'Player 1 save slot' }).getByRole('button', { name: 'Resume' }).click();
      await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'survival');
      await expect(page.getByRole('heading', { name: 'Choose a training challenge' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Begin Ice to air' })).toBeVisible();
      await page.getByRole('button', { name: 'Begin Ice to air' }).click();
      await page.locator('.survival-log-button').click();
      await expect(page.getByRole('region', { name: 'Decision log' }).locator('li')).toHaveCount(0);
    }
    await page.getByRole('button', { name: 'All missions' }).click();
    await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'menu');
    await expect(page.locator('[data-chapter="survival"]')).toBeVisible();
    expect(errors).toEqual([]);
    if (age === '7-9') {
      await test.info().attach('young-text-over-two-sentences', { body: JSON.stringify([...longText], null, 2), contentType: 'application/json' });
    }
  });
}

test('Ice to air digs and splits oxygen through a six-day challenge', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Ice to air' }).click();
  await expect(page.locator('.survival-action-card')).toHaveCount(3);
  const split = page.getByRole('button', { name: /Melt and split/ });
  await expect(split).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Dig ice/ })).toContainText('+9.9 kg ice');
  await expect(page.getByRole('button', { name: /Dig ice/ })).toContainText('−10 kWh');
  await expect(page.getByRole('button', { name: /^Dig ice/ }).locator('.survival-action-gain')).toHaveCSS('color', 'rgb(134, 239, 172)');
  await expect(page.getByRole('button', { name: /^Dig ice/ }).locator('.survival-action-cost').first()).toHaveCSS('color', 'rgb(252, 165, 165)');
  await expect(page.getByRole('button', { name: /Lab science/ })).toContainText('+1 science');
  await expect(page.locator('.survival-action-consequence')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Example light pattern' })).toContainText('Day 3: dark');
  await expect(page.getByText(/Haworth had the most ice-friendly ground/)).toBeVisible();
  for (const action of ['Dig ice', 'Melt and split', 'Lab science', 'Lab science', 'Melt and split', 'Lab science']) {
    await page.getByRole('button', { name: new RegExp(`^${action}`) }).click();
    if (action === 'Dig ice') {
      await expect(split).toHaveCount(1);
      await expect(split).toContainText('+3 kg oxygen');
      await expect(split).toContainText('−47 kWh');
    }
  }
  await expect(page.getByText('Challenge complete!')).toBeVisible();
  await page.locator('#survival-back-button').click();
});

test('Ice to Air shows the ice gauge and only offers splitting when a batch is available', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Nobile Rim 2' }).click();
  await page.getByRole('button', { name: 'Begin Ice to air' }).click();

  const sidebar = page.getByRole('complementary', { name: 'Challenge resources' });
  const ice = sidebar.locator('[data-resource="ice"]');
  await expect(ice.getByRole('progressbar', { name: 'Ice for next split' })).toHaveAttribute('value', '0');
  await expect(ice.locator('p')).toHaveText('0 kg · Empty');
  await expect(page.getByRole('button', { name: /Melt and split/ })).toHaveCount(0);

  await page.getByRole('button', { name: /^Dig ice/ }).click();
  await expect(ice.locator('p')).toHaveText('6.6 kg · Available');
  await expect(page.getByRole('button', { name: /Melt and split/ })).toHaveCount(1);
  await page.getByRole('button', { name: /Melt and split/ }).click();
  await expect(ice.locator('p')).toHaveText('3.6 kg · Available');
  await expect(page.getByRole('button', { name: /Melt and split/ })).toHaveCount(1);
  await page.getByRole('button', { name: /Melt and split/ }).click();
  await expect(ice.locator('p')).toHaveText('0.6 kg · Low');
  await expect(page.getByRole('button', { name: /Melt and split/ })).toHaveCount(0);
});

test('Fresh food compares the plant harvest with the crew food use', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Fresh food' }).click();
  const grow = page.getByRole('button', { name: /Run the grow lamps/ });
  await expect(grow).toContainText('+31.2 g fresh food');
  await expect(grow).toContainText('−15.6 kWh');
  await expect(grow.locator('.survival-action-gain').first()).toHaveCSS('color', 'rgb(134, 239, 172)');
  await expect(grow.locator('.survival-action-cost').first()).toHaveCSS('color', 'rgb(252, 165, 165)');
  for (let day = 1; day <= 6; day++) {
    await page.getByRole('button', { name: day <= 3 ? /^Run the grow lamps/ : /^Rest/ }).click();
  }
  await expect(page.getByText('Challenge complete!')).toBeVisible();
  await expect(page.getByText(/plants grew 93.6 g/)).toBeVisible();
  await expect(page.locator('[data-fact-id="food.cropAreaFullDiet"]')).toBeVisible();
  await page.locator('#survival-back-button').click();
});

test('Can you hear us sends science on a contact day', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Can you hear us?' }).click();
  const lab = page.getByRole('button', { name: /Lab science/ });
  await expect(lab).toContainText('+2 data points');
  await expect(lab).toContainText('−50 kWh');
  await expect(lab.locator('.survival-action-gain')).toHaveCSS('color', 'rgb(134, 239, 172)');
  await expect(lab.locator('.survival-action-cost')).toHaveCSS('color', 'rgb(252, 165, 165)');
  await expect(page.getByRole('list', { name: 'Earth contact timeline' })).toContainText('Day 6: Earth in view');
  for (let day = 1; day <= 5; day++) {
    await page.getByRole('button', { name: day % 2 === 1 ? /Lab science/ : /Make power/ }).click();
  }
  await page.getByRole('button', { name: /Send data/ }).click();
  await expect(page.getByText(/Data sent to Earth: 6/)).toBeVisible();
  await expect(page.getByText(/Science goal reached/)).toBeVisible();
  await page.locator('#survival-back-button').click();
});

test('shows Mission Failed but keeps the debrief when no science reaches Earth', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Can you hear us?' }).click();

  for (let day = 0; day < 6; day++) {
    const power = page.getByRole('button', { name: /^Make power/ });
    if (!await power.count()) break;
    await power.click();
  }

  const failed = page.getByRole('heading', { name: 'MISSION FAILED' });
  await expect(failed).toBeVisible();
  await expect(failed).toHaveCSS('color', 'rgb(255, 135, 145)');
  await expect(page.locator('.survival-failure-animation')).toHaveCount(0);
  await expect(page.locator('.survival-failure-caption')).toHaveCount(0);
  await expect(page.getByText(/Data sent to Earth: 0/)).toBeVisible();
  await expect(page.locator('#survival-back-button')).toBeVisible();
});

test('Storm alert applies the unshielded full hit and keeps dose after the storm day', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Storm alert' }).click();
  const sunChoices = page.getByRole('region', { name: 'Choose the Sun' });
  const cargoChoices = page.getByRole('region', { name: 'Choose your cargo' });
  await expect(sunChoices.getByRole('button', { name: 'Busy Sun' })).toHaveAttribute('aria-pressed', 'true');
  await expect(cargoChoices.getByRole('button', { name: 'Shelter supplies' })).toHaveAttribute('aria-pressed', 'true');
  const sunBox = await sunChoices.boundingBox();
  const cargoBox = await cargoChoices.boundingBox();
  expect(sunBox).not.toBeNull(); expect(cargoBox).not.toBeNull();
  expect(cargoBox!.x).toBeGreaterThan(sunBox!.x);
  await page.getByRole('button', { name: 'Quiet Sun' }).click();
  await expect(sunChoices.getByRole('button', { name: 'Quiet Sun' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sunChoices.getByRole('button', { name: 'Busy Sun' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Extra science kit' }).click();
  await expect(cargoChoices.getByRole('button', { name: 'Shelter supplies' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Extra science kit' }).click();
  await expect(cargoChoices.getByRole('button', { name: 'Extra science kit' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Predicted cosmic rays: 5.4 mSv/)).toBeVisible();
  await page.getByRole('button', { name: 'Start Storm alert' }).click();
  await expect(page.getByRole('button', { name: /Lab science/ })).toContainText('+2 science');
  await expect(page.getByRole('button', { name: /Lab science/ })).toContainText('−15 kWh');
  await expect(page.getByRole('button', { name: /Moonwalk for science/ })).toContainText('+2 science');
  await expect(page.getByRole('button', { name: /Moonwalk for science/ })).toContainText('−10 kWh');
  await expect(page.getByRole('button', { name: /Moonwalk for science/ })).toContainText('−1.5 kg oxygen');
  await expect(page.getByRole('button', { name: /^Rest/ })).toContainText('−1.6 kg oxygen');
  await expect(page.locator('.survival-action-consequence')).toHaveCount(0);
  await expect(page.getByText('Space weather alert: an event may arrive today or tomorrow.', { exact: true })).toHaveCount(0);
  let previousForecastHasRealStorm: boolean | null = null;
  let forecastCount = 0;
  let stormOnFirstDay = 0;
  let stormHit = false;
  for (let day = 1; day <= 6; day++) {
    await expect(page.getByText(`Day ${day} of 6. Shelter not built.`)).toBeVisible();
    const forecastTexts = await page.getByText(/^Space weather alert: .* storm expected tomorrow/).allTextContents();
    expect(forecastTexts.length).toBeLessThanOrEqual(1);
    forecastCount += forecastTexts.length;
    for (const forecast of forecastTexts) expect(forecast).toMatch(/S[34] storm expected tomorrow/);
    const stormTodayCount = await page.getByText('A space weather storm is happening today.', { exact: true }).count();
    if (day === 1) stormOnFirstDay = stormTodayCount;
    if (previousForecastHasRealStorm !== null) expect(stormTodayCount > 0).toBe(previousForecastHasRealStorm);
    await expect(page.getByText('How many kilograms of oxygen should we make today?')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Oxygen to make today (kg)' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Oxygen to make today (kg)' }).selectOption(day >= 5 ? '1' : '0');
    if (stormTodayCount) {
      await page.getByRole('button', { name: /^Rest/ }).click();
      await expect(page.getByText(/S[34] storm: (80|300) mSv/)).toBeVisible();
      stormHit = true;
    } else {
      await page.getByRole('button', { name: /^Rest/ }).click();
    }
    if (stormHit) await expect(page.getByText(/Storm gauge: (80|160|300|380|600) mSv cumulative/)).toBeVisible();
    previousForecastHasRealStorm = forecastTexts.length ? true : null;
    if (await page.getByText('Mission ended early, crew safe.', { exact: true }).count()) break;
  }
  expect(stormHit).toBe(true);
  expect([1, 2]).toContain(forecastCount + stormOnFirstDay);
  const safelyEnded = await page.getByText('Mission ended early, crew safe.', { exact: true }).count();
  if (!safelyEnded) {
    await expect(page.getByText('Challenge complete!')).toBeVisible();
    await expect(page.getByText(/Debrief: planned cosmic dose/)).toBeVisible();
  }
  await page.locator('#survival-back-button').click();
});

test('Storm Alert briefing animates a sourced historical highlight and continues into the challenge', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Storm alert' }).click();

  const highlight = page.getByRole('region', { name: 'Historical storm archive highlight' });
  await expect(highlight.getByRole('heading', { name: 'Storm archive highlight' })).toBeVisible();
  await expect(highlight).toContainText('March 23, 1991 · S4 · 43,500 pfu peak particle flux');
  await expect(highlight).toContainText('not an astronaut\'s dose');
  await expect(highlight.locator('.survival-storm-archive-pulse')).toHaveCSS('animation-name', 'survival-storm-core');
  await expect(page.getByRole('link', { name: 'Solar Proton Events affecting the Earth environment, 1976–present' })).toHaveAttribute('href', 'https://umbra.nascom.nasa.gov/SEP/');
  await expect(page.getByRole('button', { name: 'Busy Sun' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Shelter supplies' })).toBeVisible();
  await page.getByRole('button', { name: 'Start Storm alert' }).click();
  await expect(page.getByRole('region', { name: 'Crew and day status' }).getByRole('heading', { name: 'Day 1 of 6' })).toBeVisible();
  await expect(page.getByText('Shelter built.')).toBeVisible();
});

test('Storm Alert shelter halves the recorded hit and keeps the cumulative dose', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
  await enterDirectory(page, '10-12');
  await openMission(page, 'survival');
  await page.getByRole('button', { name: 'Near the south pole' }).click();
  await page.getByRole('button', { name: 'Choose Haworth' }).click();
  await page.getByRole('button', { name: 'Begin Storm alert' }).click();
  await page.getByRole('button', { name: 'Start Storm alert' }).click();

  let stormHit = false;
  for (let day = 1; day <= 6; day++) {
    await expect(page.getByRole('region', { name: 'Crew and day status' }).getByRole('heading', { name: `Day ${day} of 6` })).toBeVisible();
    await expect(page.getByText('Shelter built.')).toBeVisible();
    const stormToday = await page.getByText('A space weather storm is happening today.', { exact: true }).count();
    await page.getByRole('combobox', { name: 'Oxygen to make today (kg)' }).selectOption(day >= 5 ? '1' : '0');
    if (stormToday) {
      await page.getByRole('button', { name: /^Take shelter/ }).click();
      await expect(page.getByText(/S[34] storm: (40|150) mSv/)).toBeVisible();
      await expect(page.getByText(/took shelter/)).toBeVisible();
      stormHit = true;
    } else {
      await page.getByRole('button', { name: /^Rest/ }).click();
    }
    if (stormHit) await expect(page.getByText(/Storm gauge: (40|80|150|190|300) mSv cumulative/)).toBeVisible();
    if (await page.getByRole('heading', { name: 'MISSION FAILED' }).count()
      || await page.getByText('Mission ended early, crew safe.', { exact: true }).count()) break;
  }
  expect(stormHit).toBe(true);
  await expect(
    page.getByText('Challenge complete!', { exact: true })
      .or(page.getByRole('heading', { name: 'MISSION FAILED' }))
      .or(page.getByText('Mission ended early, crew safe.', { exact: true })),
  ).toBeVisible();
  await page.locator('#survival-back-button').click();
});

test('P8 archived storm rules load in the game without changing Survival navigation', async ({ page }) => {
  await enterDirectory(page);
  await openMission(page, 'survival');
  const data = await page.evaluate(async () => {
    const dataPath = '/src/data/chapter5/storms.ts';
    const rulesPath = '/src/rules/chapter5/storms.ts';
    const { stormArchive } = await import(dataPath);
    const { scheduleAlerts, stormImpact } = await import(rulesPath);
    const { scheduleStormAlert } = await import('/src/rules/chapter5/storm-alert.ts');
    const schedule = scheduleAlerts(stormArchive.months[0], 6, 42);
    const strongSchedule = scheduleStormAlert(6, 42);
    return {
      months: stormArchive.months.length,
      historicalStorms: stormArchive.historicalSeps.length,
      strongestFlux: Math.max(...stormArchive.historicalSeps.map((event: { peakFluxPfu: number }) => event.peakFluxPfu)),
      scheduledLevels: strongSchedule.map((entry: { level: string | null }) => entry.level),
      hasUnknown: schedule.some((entry: { kind: string }) => entry.kind === 'unknown'),
      dose: stormImpact('S4', true, false).dose,
    };
  });
  expect(data.months).toBe(2);
  expect(data.historicalStorms).toBe(7);
  expect(data.strongestFlux).toBe(43500);
  expect(data.scheduledLevels.every((level: string) => level === 'S3' || level === 'S4')).toBe(true);
  expect(data.hasUnknown).toBe(true);
  expect(data.dose).toBe(150);
  await expect(page.getByRole('heading', { name: 'Where will you train?' })).toBeVisible();
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'menu');
});

test('Survival loads its fact adapter and returns to the directory', async ({ page }) => {
  await enterDirectory(page);
  await openMission(page, 'survival');
  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'survival');
  await expect(page.locator('#chapter-label')).toHaveText('Survival');
  // Keep P1's browser import and attribution checks alongside the P2 screen.
  const facts = await page.evaluate(async () => {
    const modulePath = '/src/data/chapter5/facts.ts';
    const { chapter5Facts } = await import(modulePath);
    return {
      oxygen: chapter5Facts['lifeSupport.oxygenPerDay'],
      food: chapter5Facts['food.plantPower'],
      unresolved: chapter5Facts['food.gramsPerWh'],
    };
  });
  expect(facts.oxygen.unit).toBe('kg per astronaut per day');
  expect(facts.oxygen.young).toBeTruthy();
  expect(facts.oxygen.older).toBeTruthy();
  expect(facts.oxygen.sources).not.toEqual([]);
  expect(facts.food.unit).toBe('kW per m²');
  expect(facts.unresolved).toBeUndefined();
  await expect(page.locator('#game-container canvas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Where will you train?' })).toBeVisible();
  await expect(page.getByRole('button', { name: /scientific research|make oxygen|save water/i })).toHaveCount(0);
  await page.getByRole('button', { name: 'All missions' }).click();
  await expect(page.locator('#app')).toHaveAttribute('data-active-scene', 'menu');
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#survival-site')).toHaveCount(0);
});

for (const age of ['7-9', '10-12'] as const) {
  test(`decision log opens and closes without changing the challenge for ${age}`, async ({ page }) => {
    await enterDirectory(page, age);
    await openMission(page, 'survival');
    await page.getByRole('button', { name: 'Near the south pole', exact: true }).click();
    await page.getByRole('button', { name: 'Choose Haworth', exact: true }).click();
    await page.getByRole('button', { name: 'Begin Into the dark' }).click();
    await page.locator('[data-action="lab"]').click();
    const sidebar = page.getByRole('complementary', { name: 'Challenge resources' });
    const before = await sidebar.innerText();
    const button = page.getByRole('button', { name: '💡 Log' });
    await button.click();
    const log = page.getByRole('region', { name: 'Decision log' });
    await expect(log).toContainText('Day 1');
    await expect(log).toContainText('Lab science');
    if (age === '10-12') await expect(log).toContainText('15 kWh');
    await button.click();
    await expect(log).toBeHidden();
    expect(await sidebar.innerText()).toBe(before);
    await expect(page.getByRole('heading', { name: 'Day 1 results' })).toBeVisible();
  });
  test(`Into the dark plays six days and reaches the debrief for age ${age}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('junior-astronaut-chapter5-progress-v1', 'complete'));
    await enterDirectory(page, age);
    await openMission(page, 'survival');
    await page.getByRole('button', { name: 'Near the south pole', exact: true }).click();
    await page.getByRole('button', { name: 'Choose Haworth', exact: true }).click();
    await page.getByRole('button', { name: 'Begin Into the dark' }).click();
    await expect(page.getByRole('heading', { name: 'Into the dark' })).toBeVisible();
    const moonwalk = page.locator('[data-action="moonwalk"]');
    await expect(moonwalk).toContainText('+2 science');
    await expect(moonwalk).toContainText('−10 kWh');
    await expect(moonwalk).toContainText('−1.5 kg oxygen');
    await expect(moonwalk.locator('.survival-action-gain')).toHaveCSS('color', 'rgb(134, 239, 172)');
    await expect(moonwalk.locator('.survival-action-cost').first()).toHaveCSS('color', 'rgb(252, 165, 165)');
    await expect(page.getByText('An example, not a forecast.', { exact: false })).toBeVisible();
    const sidebar = page.getByRole('complementary', { name: 'Challenge resources' });
    await expect(sidebar.locator('.survival-gauge')).toHaveCount(3);
    const companion = page.getByRole('region', { name: 'Crew and day status' });
    await expect(companion).toHaveAttribute('data-air-level', 'full');
    await expect(companion).toHaveAttribute('data-energy-level', 'full');
    await expect(companion).toHaveAttribute('data-mood', 'happy');
    await expect(companion.getByText('Air is full; the crew is comfortable.')).toBeVisible();
    await expect(companion.getByText('Energy is full; the crew has plenty to work with.')).toBeVisible();
    for (const day of [1, 2, 3, 4, 5, 6]) {
      await expect(page.getByRole('heading', { name: `Day ${day} of 6` })).toBeVisible();
      await page.getByRole('combobox', { name: 'Make oxygen today (kg)' }).selectOption(day === 1 ? '1' : day >= 5 ? '2' : '0');
      await page.locator(`[data-action="${day === 1 ? 'lab' : day >= 5 ? 'moonwalk' : 'rest'}"]`).click();
      await expect(page.getByRole('heading', { name: `Day ${day} results` })).toBeVisible();
      await expect(page.locator('[data-gauge="energy"]')).toContainText('because');
      await expect(page.locator('[data-gauge="air"]')).toContainText('because');
      await expect(page.locator('[data-gauge="dose"]')).toContainText('training example');
      if (day < 6) await page.getByRole('button', { name: `Continue to day ${day + 1}` }).click();
    }
    await expect(page.getByRole('heading', { name: 'Challenge complete!' })).toBeVisible();
    await expect(companion).toHaveAttribute('data-mood', 'celebrating');
    await expect(companion).toHaveAttribute('data-completed', 'true');
    await expect(companion.getByText('Mission complete! The astronaut celebrates the challenge.')).toBeVisible();
    await expect(companion.locator('.survival-astronaut-hand')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Challenge debrief' })).toBeVisible();
    await expect(page.getByText(/★/)).toBeVisible();
    const cards = page.locator('.survival-day-cards button');
    if (age === '10-12') {
      await expect(cards).toHaveCount(6);
      await cards.first().click();
      await expect(page.getByRole('heading', { name: 'What did I do?' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'What could I try?' })).toBeVisible();
    } else await expect(cards).toHaveCount(0);
    await expect(page.getByText('Science reached: 5 of 5 points.')).toBeVisible();
    await page.locator('#survival-back-button').click();
    await expect(page.getByRole('heading', { name: 'Choose a training challenge' })).toBeVisible();
    await page.getByRole('button', { name: 'All missions' }).click();
    await expect(page.locator('#survival-site')).toHaveCount(0);
  });

  test(`Into the dark safely ends and retries from day 5 for age ${age}`, async ({ page }) => {
    await enterDirectory(page, age);
    await openMission(page, 'survival');
    await page.getByRole('button', { name: 'Near the south pole', exact: true }).click();
    await page.getByRole('button', { name: 'Choose Haworth', exact: true }).click();
    await page.getByRole('button', { name: 'Begin Into the dark' }).click();
    for (const day of [1, 2, 3, 4, 5]) {
      await page.locator('[data-action="rest"]').click();
      if (day < 5) await page.getByRole('button', { name: `Continue to day ${day + 1}` }).click();
    }
    await expect(page.getByRole('heading', { name: 'Mission ended early: the crew flew home before the air ran out.' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'MISSION FAILED' })).toBeVisible();
    await expect(page.getByText(/because the crew needed .* kg of oxygen today/)).toBeVisible();
    const crewStatus = page.getByRole('region', { name: 'Crew and day status' });
    await expect(crewStatus).toHaveAttribute('data-support-level', 'red');
    await expect(crewStatus.locator('.survival-astronaut')).toHaveAttribute('aria-label', 'Concerned astronaut');
    await expect(crewStatus.locator('[data-failed]')).toHaveCount(0);
    await expect(page.locator('.survival-failure-animation')).toHaveCount(0);
    await page.getByRole('button', { name: 'Try again from day 5' }).click();
    await expect(page.getByRole('heading', { name: 'Day 5 of 6' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Make oxygen today (kg)' }).selectOption('1');
    await page.locator('[data-action="rest"]').click();
    await expect(page.getByRole('heading', { name: 'Day 5 results' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue to day 6' }).click();
    await expect(page.getByRole('heading', { name: 'Day 6 of 6' })).toBeVisible();
  });

  test(`Survival robot panel preserves gauges and shows crew status for ${age}`, async ({ page }) => {
    await enterDirectory(page, age);
    const mount = async (alternate: boolean, status: 'initial' | 'low' | 'half' | 'radiation' | 'complete' = 'initial') => page.evaluate(async ({ alternate, status }) => {
      const sidebarPath = '/src/game/chapters/survival/sidebar.ts';
      const crewPath = '/src/game/chapters/survival/crewCompanion.ts';
      const profilePath = '/src/playerProfile.ts';
      const { renderSidebar } = await import(sidebarPath);
      const { renderCrewDayStatus } = await import(crewPath);
      const { getPlayerProfile } = await import(profilePath);
      document.querySelector<HTMLElement>('#app')!.hidden = true;
      let host = document.querySelector<HTMLElement>('#sidebar-fixture');
      if (!host) { host = document.createElement('main'); host.id = 'sidebar-fixture'; document.body.append(host); }
      const challenge = alternate
        ? { main: ['food', 'water'], extra: 'data', scienceGoal: 5 }
        : { main: ['energy', 'air'], extra: 'dose', scienceGoal: 5 };
      const readings = {
        initial: { energy: { value: 120, capacity: 200 }, air: { value: 8, capacity: 10 }, dose: { value: 1, capacity: 600 } },
        low: { energy: { value: 40, capacity: 200 }, air: { value: 2, capacity: 10 }, dose: { value: 150, capacity: 600 } },
        half: { energy: { value: 100, capacity: 200 }, air: { value: 5, capacity: 10 }, dose: { value: 150, capacity: 600 } },
        radiation: { energy: { value: 200, capacity: 200 }, air: { value: 10, capacity: 10 }, dose: { value: 151, capacity: 600 } },
        complete: { energy: { value: 200, capacity: 200 }, air: { value: 10, capacity: 10 }, dose: { value: 151, capacity: 600 } },
      }[status];
      const allReadings = {
        ...readings,
        food: { value: 18, capacity: 20 }, water: { value: 25, capacity: 30 }, data: { value: 3, capacity: 10 },
      };
      renderSidebar(host, challenge, allReadings, status === 'complete' || alternate ? 5 : 2, getPlayerProfile().ageRange, 2, status === 'complete');
      host.append(renderCrewDayStatus(
        status === 'complete' ? 'Challenge complete' : 'Day 1 of 6',
        allReadings,
        status === 'complete',
      ));
    }, { alternate, status });
    await mount(false);
    const sidebar = page.getByRole('complementary', { name: 'Challenge resources' });
    await expect(sidebar).toBeVisible();
    await expect(sidebar.locator('.survival-gauge')).toHaveCount(3);
    await expect(sidebar.locator('.survival-resource-robot-face')).toBeVisible();
    await expect(sidebar.locator('.survival-robot')).toHaveCount(0);
    await expect(sidebar.locator('.survival-crew-day-status')).toHaveCount(0);
    const companion = page.getByRole('region', { name: 'Crew and day status' });
    await expect(companion).toHaveAttribute('data-air-level', 'full');
    await expect(companion).toHaveAttribute('data-energy-level', 'half');
    await expect(companion).toHaveAttribute('data-mood', 'steady');
    await expect(companion).toHaveAttribute('data-support-level', 'amber');
    await expect(companion).toHaveCSS('border-top-color', 'rgb(255, 200, 87)');
    await expect(sidebar.locator('.main')).toHaveCount(2);
    await expect(sidebar.locator('.extra')).toHaveCount(1);
    await expect(sidebar.locator('[data-resource="food"]')).toHaveCount(0);
    await expect(sidebar.locator('[data-resource="air"] p')).toHaveText(age === '7-9' ? '5 days left' : '8 kg of oxygen · 5 days left');
    await expect(sidebar.locator('[data-resource="energy"] p')).toHaveText(age === '7-9' ? 'Available' : '120 kWh · Available');
    await expect(sidebar.getByRole('progressbar', { name: 'Science goal', exact: true })).toHaveAttribute('value', '2');
    expect(await sidebar.locator('.main progress').first().evaluate((bar) => bar.getBoundingClientRect().height)).toBeGreaterThan(await sidebar.locator('.extra progress').evaluate((bar) => bar.getBoundingClientRect().height));
    await mount(true);
    await expect(page.locator('.survival-sidebar')).toHaveCount(1);
    await expect(sidebar.locator('.survival-gauge')).toHaveCount(3);
    await expect(sidebar.locator('[data-resource="energy"]')).toHaveCount(0);
    await expect(sidebar.locator('[data-resource="food"] p')).toHaveText(age === '7-9' ? '5 days left' : '18 kg · 5 days left');
    await expect(sidebar.getByRole('progressbar', { name: 'Science goal', exact: true })).toHaveAttribute('value', '5');
    await expect(sidebar.locator('.survival-science-goal p')).toHaveText(age === '7-9' ? 'Goal reached!' : '5 / 5 science points');
    await expect(sidebar.locator('.survival-science-goal')).not.toHaveClass(/survival-gauge/);

    await mount(false, 'low');
    await expect(companion).toHaveAttribute('data-air-level', 'low');
    await expect(companion).toHaveAttribute('data-energy-level', 'low');
    await expect(companion).toHaveAttribute('data-mood', 'concerned');
    await expect(companion).toHaveAttribute('data-support-level', 'red');
    await expect(companion).toHaveCSS('border-top-color', 'rgb(255, 89, 100)');
    await expect(companion.getByText('Air is low; the astronaut is breathing carefully.')).toBeVisible();
    await expect(companion.getByText('Energy is low; the astronaut looks tired.')).toBeVisible();

    await mount(false, 'half');
    await expect(companion).toHaveAttribute('data-air-level', 'half');
    await expect(companion).toHaveAttribute('data-energy-level', 'half');
    await expect(companion).toHaveAttribute('data-radiation-warning', 'false');
    await expect(companion).toHaveAttribute('data-support-level', 'amber');

    await mount(false, 'radiation');
    await expect(companion).toHaveAttribute('data-radiation-warning', 'true');
    await expect(companion).toHaveAttribute('data-mood', 'alert');
    await expect(companion.getByText(/Training radiation alert: 151 mSv cumulative/)).toBeVisible();
    await expect(companion).toContainText('not an instant visible injury');

    await mount(false, 'complete');
    await expect(companion).toHaveAttribute('data-mood', 'celebrating');
    await expect(companion).toHaveAttribute('data-completed', 'true');
    await expect(companion).toHaveAttribute('data-support-level', 'green');
    await expect(companion).toHaveCSS('border-top-color', 'rgb(60, 229, 139)');
    await expect(companion.getByText(/astronaut celebrates the challenge/)).toBeVisible();
    await expect(companion.locator('.survival-astronaut-hand')).toHaveCount(2);
  });

  test(`site choice and both routes work for age ${age}`, async ({ page }) => {
    await enterDirectory(page, age);
    await openMission(page, 'survival');
    await page.getByRole('button', { name: 'Near the equator', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Why look beyond the equator?' })).toBeVisible();
    await expect(page.locator('.survival-equator-backdrop figcaption')).toHaveText(/Apollo 11.*NASA \/ Neil Armstrong/);
    for (const fact of [power.equatorNight, power.nightCold, power.batteriesForNight]) {
      const item = page.locator(`[data-fact-id="${fact.id}"]`);
      await expect(item.locator('p')).toHaveText(age === '7-9' ? fact.young : fact.older);
      const links = item.locator('small a');
      await expect(links).toHaveCount(fact.sources.length);
      for (const [index, sourceKey] of fact.sources.entries()) {
        await expect(links.nth(index)).toHaveAttribute('href', getSource(sourceKey)!.url!);
      }
    }
    await expect(page.getByText("NASA is looking at the south pole instead. Let's go there!", { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Choose a south pole region' })).toHaveCount(0);
    await expect(page.locator('#survival-site button:not(.survival-sound-toggle)')).toHaveCount(0);
    await expect(page.locator('#survival-back-button')).toBeVisible();
    await page.locator('#survival-back-button').click();
    const south = page.getByRole('button', { name: 'Near the south pole', exact: true });
    await expect(south).toHaveAttribute('data-recommended', 'true');
    await expect(south).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Choose a south pole region' })).toBeVisible();
    await expect(page.locator('.survival-region-card')).toHaveCount(4);
    const imageSources = await page.locator('.survival-region-card figure img').evaluateAll(images => images.map(image => (image as HTMLImageElement).src));
    expect(new Set(imageSources).size).toBe(4);

    await page.getByRole('button', { name: 'All missions' }).click();
    await expect(page.locator('#survival-site')).toHaveCount(0);
    await openMission(page, 'survival');
    await expect(page.getByRole('heading', { name: 'Choose a south pole region' })).toBeVisible();
    await expect(page.locator('.survival-region-card')).toHaveCount(4);
    await expect(page.locator('.survival-region-card button[aria-pressed="true"]')).toHaveCount(0);
  });

  test(`each south pole region reaches challenge selection for age ${age}`, async ({ page }) => {
    await enterDirectory(page, age);
    await openMission(page, 'survival');
    await page.getByRole('button', { name: 'Near the south pole', exact: true }).click();
    await expect(page.getByText('Check before using: no final landing site has been chosen.')).toBeVisible();
    await expect(page.locator('.survival-light-note')).toContainText('Every region uses the same light pattern');
    for (const region of regions) {
      const card = page.getByRole('article', { name: region.name, exact: true });
      const image = card.locator('figure img');
      await expect(image).toBeVisible();
      await expect(image).toHaveAttribute('alt', /.+/);
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
      await expect(card.locator('figcaption a')).toHaveAttribute('href', /^https:\/\/(data\.)?lroc\.im-ldi\.com\//);
      await expect(card.locator('.survival-region-summary')).toHaveText(region.summary);
      const details = card.locator('.survival-region-details');
      const detailsButton = card.getByRole('button', { name: 'More details', exact: true });
      await expect(details).toBeHidden();
      await expect(detailsButton).toHaveAttribute('aria-expanded', 'false');
      await detailsButton.click();
      await expect(details).toBeVisible();
      await expect(card.getByRole('button', { name: 'Show less', exact: true })).toHaveAttribute('aria-expanded', 'true');
      for (const id of region.factIds) {
        const fact = chapter5Facts[id];
        const displayed = details.locator(`[data-fact-id="${id}"]`);
        const expected = age === '7-9' && id === 'moonPlaces.iceFriendlyGround'
          ? '🔭 One study found Haworth had the most ice-friendly ground of the regions it compared.'
          : age === '7-9' ? fact.young : fact.older;
        await expect(displayed.locator('p')).toHaveText(expected);
        await expect(displayed.locator('strong')).toHaveText(LABEL_WORDS[fact.label]);
        await expect(displayed.locator('a')).toHaveCount(fact.sources.length);
      }
      if (region.id === 'nobile-rim-2') {
        await expect(details.getByText('This study describes one spot, not the whole region.')).toBeVisible();
      }
      await card.getByRole('button', { name: 'Show less', exact: true }).click();
      await expect(details).toBeHidden();
      await card.getByRole('button', { name: 'More details', exact: true }).click();
      await expect(details).toBeVisible();
      const selectedImageUrl = await image.getAttribute('src');
      const selectedImageSource = await card.locator('figcaption a').getAttribute('href');
      const selectedImageAlt = await image.getAttribute('alt');
      expect(selectedImageUrl).toBeTruthy();
      expect(selectedImageSource).toBeTruthy();
      expect(selectedImageAlt).toBeTruthy();
      await card.getByRole('button', { name: `Choose ${region.name}`, exact: true }).click();
      const landing = page.getByRole('figure', { name: `Illustrated landing at ${region.name}` });
      await expect(landing).toBeVisible();
      await expect(landing.locator('img')).toHaveAttribute('src', selectedImageUrl!);
      await expect(landing.locator('img')).toHaveAttribute('alt', selectedImageAlt!);
      await expect(landing.locator('.survival-landing-lander')).toHaveCSS('animation-name', 'survival-lander-descent');
      await expect(landing.locator('figcaption a')).toHaveAttribute('href', selectedImageSource!);
      await expect(landing).toContainText('Spacecraft descent is an illustration.');
      if (region.id === 'haworth') {
        await page.locator('#survival-site').getByRole('button', { name: 'Skip landing animation' }).click();
      }
      await expect(page.getByRole('heading', { name: 'Choose a training challenge' })).toBeVisible();
      await expect(page.getByText(`Chosen region: ${region.name}`, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Begin Into the dark' })).toBeVisible();
      await page.locator('#survival-back-button').click();
      await expect(card.getByRole('button', { name: `Choose ${region.name}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    await page.getByRole('button', { name: 'All missions' }).click();
    await openMission(page, 'survival');
    await expect(page.getByRole('heading', { name: 'Choose a south pole region' })).toBeVisible();
    await expect(page.getByRole('article', { name: regions[regions.length - 1].name, exact: true })
      .getByRole('button', { name: `Choose ${regions[regions.length - 1].name}` })).toHaveAttribute('aria-pressed', 'true');
  });
}

