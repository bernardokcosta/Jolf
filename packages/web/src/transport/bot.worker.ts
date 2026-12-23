import type { JolfSnapshot } from '@jolf/engine';
import { planBotShot } from './botPlan';

self.onmessage = (e: MessageEvent<JolfSnapshot>) => {
  self.postMessage(planBotShot(e.data));
};
