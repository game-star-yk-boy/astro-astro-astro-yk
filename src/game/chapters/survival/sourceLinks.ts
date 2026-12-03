import { getSource } from '../../../facts/sources';

export interface Chapter5SourceLink {
  readonly title: string;
  readonly url: string;
}

export function chapter5SourceLinks(keys: readonly string[]): Chapter5SourceLink[] {
  return keys.map((key) => {
    const source = getSource(key);
    if (!source?.url) throw new Error(`Missing linked source for Survival citation: ${key}`);
    return { title: source.title, url: source.url };
  });
}
