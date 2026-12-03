import { expect, it } from 'vitest';
import { allFacts, getSource } from './index';
import { food } from './food';

it('resolves every fact source reference', () => {
  const missing = [...allFacts, ...Object.values(food)]
    .flatMap(fact => fact.sources
      .filter(key => !getSource(key))
      .map(key => `${fact.id}: ${key}`))
    .sort();

  expect(missing).toEqual([]);
});

it('attributes the distant cliff to the LROC observation without placing it on the massif', () => {
  const fact = allFacts.find(item => item.id === 'moonPlaces.malpertCliff');
  expect(fact?.sources).toContain('SRC-R18-1-18');
  expect(getSource('SRC-R18-1-18')?.url).toBe('https://lroc.im-ldi.com/images/1294');
  expect(fact?.young).toContain('in the distance');
  expect(fact?.older).toContain('in the distance');
});


it('links the winter planning and Artemis II sensor facts to their NASA sources', () => {
  const winter = allFacts.find(fact => fact.id === 'power.winterWarning');
  const sensors = allFacts.find(fact => fact.id === 'radiation.artemisSensors');
  expect(getSource(winter!.sources[0])?.url).toContain('20205002224');
  expect(getSource(sensors!.sources[0])?.url).toContain('to-protect-artemis-ii-astronauts');
  expect(sensors!.older).not.toMatch(/10 mSv|75 mSv/);
});
