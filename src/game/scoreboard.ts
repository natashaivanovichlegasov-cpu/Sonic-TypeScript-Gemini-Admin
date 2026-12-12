/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CharacterId, GameDifficulty } from './types.ts';

export interface ScoreEntry {
  id: string;
  name: string;
  score: number;
  rings: number;
  zone: string;
  date: string;
  character: CharacterId;
  difficulty: GameDifficulty;
}

const STORAGE_KEY = 'sonic_ts_high_scores_v1';
const TOP_SCORE_KEY = 'sonic_ts_top_score_v1';
const LAST_NAME_KEY = 'sonic_ts_last_name_v1';
const MAX_ENTRIES = 15;

export function getTopScore(): number {
  try {
    const raw = window.localStorage.getItem(TOP_SCORE_KEY);
    const parsed = raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    const list = getHighScores();
    return Math.max(parsed, list[0]?.score ?? 0);
  } catch {
    return 0;
  }
}

export function updateTopScore(score: number): boolean {
  const clean = Math.max(0, Math.floor(score));
  if (clean <= 0) return false;
  try {
    const cur = getTopScore();
    if (clean > cur) {
      window.localStorage.setItem(TOP_SCORE_KEY, String(clean));
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

export function getHighScores(): ScoreEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ScoreEntry => Boolean(item && typeof item.score === 'number'))
      .sort((a, b) => b.score - a.score || b.rings - a.rings)
      .slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function getLastPlayerName(): string {
  try {
    return window.localStorage.getItem(LAST_NAME_KEY) || 'SONIC';
  } catch {
    return 'SONIC';
  }
}

export function saveNewScore(
  score: number,
  rings: number,
  zone: string,
  playerName: string,
  character: CharacterId,
  difficulty: GameDifficulty
): { scores: ScoreEntry[]; isNewRecord: boolean } {
  const cleanScore = Math.max(0, Math.floor(score));
  const cleanName = (playerName || 'SONIC').trim().toUpperCase().slice(0, 12) || 'SONIC';
  const prevTop = getTopScore();
  const isNewRecord = cleanScore > prevTop;

  try {
    window.localStorage.setItem(LAST_NAME_KEY, cleanName);
    if (isNewRecord) {
      window.localStorage.setItem(TOP_SCORE_KEY, String(cleanScore));
    }
    const existing = getHighScores();
    const entry: ScoreEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      score: cleanScore,
      rings: Math.max(0, Math.floor(rings)),
      zone,
      date: new Date().toISOString().split('T')[0],
      character,
      difficulty,
    };
    const next = [...existing, entry]
      .sort((a, b) => b.score - a.score || b.rings - a.rings)
      .slice(0, MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return { scores: next, isNewRecord };
  } catch {
    return { scores: [], isNewRecord: false };
  }
}

export function clearHighScores(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(TOP_SCORE_KEY);
  } catch {
    // ignore
  }
}
