// The racer roster. Characters handle alike; each is recognizable by
// silhouette as well as color.

export interface Character {
  id: string;
  name: string;
  /** Primary suit color. */
  color: string;
  /** Accent/trim color. */
  accent: string;
  /** Silhouette hint used by the renderer and card art. */
  kind: 'santa' | 'elf' | 'reindeer' | 'mrsclaus' | 'snowperson' | 'gingerbread' | 'axolotl';
}

export const ROSTER: Character[] = [
  { id: 'santa', name: 'Santa', color: '#d63c3c', accent: '#ffffff', kind: 'santa' },
  { id: 'pip', name: 'Pip the Elf', color: '#3aa655', accent: '#ffd23f', kind: 'elf' },
  { id: 'juniper', name: 'Juniper the Reindeer', color: '#8a5a33', accent: '#e8d5b5', kind: 'reindeer' },
  { id: 'mrsclaus', name: 'Mrs. Claus', color: '#c25a8a', accent: '#f5e6ee', kind: 'mrsclaus' },
  { id: 'snowperson', name: 'Snowperson', color: '#eef3fb', accent: '#4a7fd6', kind: 'snowperson' },
  { id: 'baker', name: 'Gingerbread Baker', color: '#b5722d', accent: '#fff4e0', kind: 'gingerbread' },
  { id: 'axl', name: 'Axl the Axolotl', color: '#f29fb7', accent: '#e0517a', kind: 'axolotl' },
];

export function characterById(id: string): Character {
  return ROSTER.find((c) => c.id === id) ?? ROSTER[0];
}

/** Fisher-Yates with an injectable rng so deals can be tested. */
export function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Deal four distinct character cards. The deal is fixed when returned, so it
 * stays stable during selection.
 */
export function dealCards(rng: () => number = Math.random): Character[] {
  return shuffle(ROSTER, rng).slice(0, 4);
}