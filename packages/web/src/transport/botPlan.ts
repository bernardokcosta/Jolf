import { chooseBotShot, collidableBalls, generateHole, type JolfSnapshot } from '@jolf/engine';

export interface BotShot {
  angleRad: number;
  power: number;
}

/** Tacada do bot da vez, ou null se a vez não é de ninguém. Dezenas de ms de CPU. */
export function planBotShot(snap: JolfSnapshot): BotShot | null {
  const bot = snap.players.find((p) => p.userId === snap.currentPlayerId);
  if (!bot || !snap.holeSeed) return null;
  const hole = generateHole(snap.holeSeed, snap.holeIndex).hole;
  const { angleRad, power } = chooseBotShot(
    hole,
    bot.ball,
    `${snap.holeSeed}:${bot.userId}:${bot.name}:${snap.revision}`,
    collidableBalls(snap.players, bot.userId, hole.tee),
  );
  return { angleRad, power };
}
