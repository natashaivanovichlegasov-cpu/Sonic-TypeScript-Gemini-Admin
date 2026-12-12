/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  target: number;
}

export interface AchievementView extends AchievementDef {
  progress: number;
  unlocked: boolean;
  unlockedAt?: string;
}

const STORAGE_KEY = 'sonic_ts_achievements_v1';

export const SONIC_ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'first_ring',
    title: 'Anel Dourado',
    description: 'Colete seu primeiro Anel na Green Hill Zone.',
    target: 1,
  },
  {
    id: 'ring_hoarder',
    title: 'Caçador de Anéis',
    description: 'Acumule 100 Anéis de uma vez para ganhar uma vida extra.',
    target: 100,
  },
  {
    id: 'badnik_buster',
    title: 'Destruidor de Badniks',
    description: 'Destrua 15 robôs do Dr. Eggman e liberte os animais.',
    target: 15,
  },
  {
    id: 'loop_master',
    title: 'Mestre do Loop 360°',
    description: 'Complete uma volta inteira em um loop vertical de alta velocidade.',
    target: 1,
  },
  {
    id: 'spindash_pro',
    title: 'Turbo Spin Dash',
    description: 'Execute 10 Spin Dashes em alta velocidade.',
    target: 10,
  },
  {
    id: 'chaos_emerald',
    title: 'Esmeralda do Caos',
    description: 'Encontre um Anel Gigante secreto ou vença com 50+ Anéis.',
    target: 1,
  },
  {
    id: 'super_sonic',
    title: 'Super Transformação',
    description: 'Ative o modo Super Sonic com as Esmeraldas do Caos.',
    target: 1,
  },
  {
    id: 'eggman_defeated',
    title: 'Fim do Eggmobile',
    description: 'Derrote o Dr. Eggman em uma batalha de chefe.',
    target: 1,
  },
];

interface StoredState {
  progress: Record<string, number>;
  unlocked: Record<string, string>;
}

export class AchievementManager {
  private state: StoredState = { progress: {}, unlocked: {} };
  private onUnlockListeners: Array<(def: AchievementDef) => void> = [];

  constructor() {
    this.load();
  }

  private load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredState>;
        this.state = {
          progress: parsed.progress ?? {},
          unlocked: parsed.unlocked ?? {},
        };
      }
    } catch {
      this.state = { progress: {}, unlocked: {} };
    }
  }

  private save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore
    }
  }

  public subscribe(fn: (def: AchievementDef) => void): () => void {
    this.onUnlockListeners.push(fn);
    return () => {
      this.onUnlockListeners = this.onUnlockListeners.filter(l => l !== fn);
    };
  }

  public recordProgress(id: string, value: number, mode: 'add' | 'max' = 'add') {
    const def = SONIC_ACHIEVEMENTS.find(a => a.id === id);
    if (!def) return;
    const prev = this.state.progress[id] ?? 0;
    const next = mode === 'max' ? Math.max(prev, value) : prev + value;
    this.state.progress[id] = next;

    if (!this.state.unlocked[id] && next >= def.target) {
      this.state.unlocked[id] = new Date().toISOString().split('T')[0];
      this.onUnlockListeners.forEach(fn => fn(def));
    }
    this.save();
  }

  public getViews(): AchievementView[] {
    return SONIC_ACHIEVEMENTS.map(def => ({
      ...def,
      progress: Math.min(def.target, this.state.progress[def.id] ?? 0),
      unlocked: Boolean(this.state.unlocked[def.id]),
      unlockedAt: this.state.unlocked[def.id],
    }));
  }

  public reset() {
    this.state = { progress: {}, unlocked: {} };
    this.save();
  }
}
