import { describe, expect, it } from 'vitest';
import { chooseBotShot } from './bot.js';
import { generateHole } from './generator.js';
import { simulateShot } from './simulate.js';

describe('chooseBotShot', () => {
  it('emboca um putt curto em linha reta', () => {
    const { hole } = generateHole('putt-test', 1);
    const nearCup = { x: hole.cup.pos.x - 1.5, z: hole.cup.pos.z };
    const shot = chooseBotShot(hole, nearCup, 'bot-seed-1');
    const res = simulateShot(hole, nearCup, shot.angleRad, shot.power);
    expect(res.outcome).toBe('holed');
  });

  it('produz tacadas válidas e determinísticas nos 6 arquétipos sem cair na água à toa', () => {
    for (let holeIndex = 1; holeIndex <= 6; holeIndex++) {
      const { hole } = generateHole('archetype-suite', holeIndex);
      const a = chooseBotShot(hole, hole.tee, `s-${holeIndex}`);
      const b = chooseBotShot(hole, hole.tee, `s-${holeIndex}`);
      expect(a).toEqual(b);
      expect(Number.isFinite(a.angleRad)).toBe(true);
      expect(a.power).toBeGreaterThan(0);
      expect(a.power).toBeLessThanOrEqual(1);
      const res = simulateShot(hole, hole.tee, a.angleRad, a.power);
      expect(res.outcome).not.toBe('water');
    }
  });

  it('4 bots diferentes têm personalidades distintas e não jogam sempre no mesmo lugar', () => {
    const { hole } = generateHole('personality-check', 1);
    const shots = ['bot-1:Sniper', 'bot-2:Tabelinha', 'bot-3:Canhão', 'bot-4:Trombadinha'].map(
      (id) => chooseBotShot(hole, hole.tee, `h1:${id}:1`),
    );
    const unique = new Set(shots.map((s) => `${s.angleRad.toFixed(2)},${s.power.toFixed(2)}`));
    expect(unique.size).toBeGreaterThanOrEqual(3);
  });
});
