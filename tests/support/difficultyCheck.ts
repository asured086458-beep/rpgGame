import { describe, expect, it } from 'vitest';
import { HERO_ORDER } from '../../src/config/heroes';
import { playMatch } from './referencePlayer';

/** Share of matches the reference player should win on a new account, by difficulty (percent). */
const TARGET_WIN_RATE = [95, 85, 65, 40, 20];
const TOLERANCE = 10;
/** With 100 matches the rate of a hero still swings by 10 points through luck alone. */
const MATCHES = 300;

/**
 * Plays 300 fixed matches per hero. The result only changes when the rules or numbers change, so a
 * failure here means that a change made this difficulty easier, harder or unfair to one hero.
 * Each difficulty has its own test file because Vitest runs files side by side.
 */
export function checkDifficulty(difficulty: number): void {
  describe(`难度 ${difficulty} 通关率`, () => {
    it(
      `三位英雄都在目标 ${TARGET_WIN_RATE[difficulty - 1]}% ±${TOLERANCE} 内，且彼此相差不超过 ${TOLERANCE}`,
      () => {
        const target = TARGET_WIN_RATE[difficulty - 1];
        const rates = HERO_ORDER.map((hero) => {
          let wins = 0;
          for (let seed = 1; seed <= MATCHES; seed++) {
            const result = playMatch({ hero, difficulty, seed });
            expect(result.unfinished).toBe(false);
            if (result.won) wins++;
          }
          return (wins * 100) / MATCHES;
        });
        const summary = `难${difficulty}：${HERO_ORDER.map((id, i) => `${id} ${rates[i]}%`).join('，')}`;
        for (const rate of rates) expect(Math.abs(rate - target), summary).toBeLessThanOrEqual(TOLERANCE);
        expect(Math.max(...rates) - Math.min(...rates), summary).toBeLessThanOrEqual(TOLERANCE);
      },
      180_000,
    );
  });
}
