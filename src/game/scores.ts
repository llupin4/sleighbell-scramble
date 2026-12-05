// Versioned local score records. One record per human per race: records are
// keyed by race id and player slot, so finishing twice or revisiting results
// never duplicates a row, and valid older entries survive.

import { STORAGE_KEY } from './constants';

export interface ScoreRecord {
  /** Stable key: `${raceId}:${slot}`. */
  id: string;
  raceId: string;
  /** Epoch ms when the race finished. */
  date: number;
  points: number;
  character: string;
  /** 0 or 1. */
  slot: number;
  mode: 'solo' | 'coop';
  laps: number;
  place: number;
  /**
   * Course id from the TRACKS catalogue. Optional because records written
   * before courses existed name no course; the Highscores table shows those
   * as the first course, which was the only one.
   */
  track?: string;
}

/** Minimal persistence surface so tests can inject an in-memory store. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function browserStore(): KeyValueStore {
  return {
    getItem: (k) => window.localStorage.getItem(k),
    setItem: (k, v) => window.localStorage.setItem(k, v),
  };
}

function isValid(r: unknown): r is ScoreRecord {
  if (typeof r !== 'object' || r === null) return false;
  const x = r as Record<string, unknown>;
  return (
    typeof x.id === 'string' &&
    typeof x.raceId === 'string' &&
    typeof x.date === 'number' &&
    typeof x.points === 'number' &&
    typeof x.character === 'string' &&
    (x.slot === 0 || x.slot === 1) &&
    (x.mode === 'solo' || x.mode === 'coop') &&
    typeof x.laps === 'number' &&
    typeof x.place === 'number' &&
    // An unknown course id is still a readable record: the name falls back.
    (x.track === undefined || typeof x.track === 'string')
  );
}

/** Load and validate all stored records; corrupt entries are dropped. */
export function loadScores(store: KeyValueStore): ScoreRecord[] {
  const raw = store.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValid);
  } catch {
    return [];
  }
}

/**
 * Insert or replace a record. Upserting by `id` keeps one row per human per
 * race. Returns false when persistence failed; the caller keeps the score in
 * memory and can show a brief notice.
 */
export function saveScore(store: KeyValueStore, record: ScoreRecord): boolean {
  try {
    const all = loadScores(store).filter((r) => r.id !== record.id);
    all.push(record);
    store.setItem(STORAGE_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

/** Points desc, then better place, then earlier entry. */
export function sortScores(records: ScoreRecord[]): ScoreRecord[] {
  return [...records].sort(
    (a, b) => b.points - a.points || a.place - b.place || a.date - b.date,
  );
}

export function newRaceId(): string {
  const c = globalThis.crypto;
  if (c && 'randomUUID' in c) return c.randomUUID();
  return `race-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}