import { allImages, allSounds } from '../../media-ts';
import { regionImages } from '../game/chapters/survival/regionImages';
import { chapter5Data } from '../data/chapter5/data-screen';
import { chapters } from '../game/chapters/catalog';
import { GROUP_WORDS, getSource, mediaSourceKey, sources, textSources } from '../facts/sources';
import { NASA_WHY_USED_BY_SOURCE } from './whyUsedBySource';
import type { DataSourcesInput, LocalMediaKind } from './model';

const imageFiles = Object.keys(import.meta.glob(['../../assets/images/**/*', '../../assets/chapters/**/*.{png,jpg,jpeg,webp,gif,svg}']));
const audioFiles = Object.keys(import.meta.glob('../../assets/audio/**/*'));

function localFiles(paths: readonly string[], kind: LocalMediaKind) {
  return paths.map((path) => {
    const pathParts = path.split('/');
    const fileName = pathParts[pathParts.length - 1] ?? path;
    return { id: fileName.replace(/\.[^.]+$/, ''), kind, fileName };
  });
}

const mediaCredits = [...allImages, ...allSounds].map((media) => {
  const sourceKey = mediaSourceKey[media.id];
  return {
    id: media.id,
    credit: media.credit,
    collectionTitle: sourceKey ? getSource(sourceKey)?.title : undefined,
  };
});
mediaCredits.push(...Object.values(regionImages).map(image => ({
  id: image.fileName.replace(/\.[^.]+$/, ''),
  credit: `${image.caption}: NASA/GSFC/Arizona State University`,
  collectionTitle: 'Lunar Reconnaissance Orbiter Camera',
})));

export function createDataSourcesInput(): DataSourcesInput {
  return {
    sources,
    chapters,
    textSources,
    chapter5SourceKeys: chapter5Data().sources.map((source) => source.key),
    groupWords: GROUP_WORDS,
    mediaFiles: [...localFiles(imageFiles, 'image'), ...localFiles(audioFiles, 'audio')],
    mediaCredits,
    whyUsedBySource: NASA_WHY_USED_BY_SOURCE,
  };
}
