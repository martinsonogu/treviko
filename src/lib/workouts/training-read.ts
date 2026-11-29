import 'server-only';
import type { AuthContext } from '../auth/session';
import type { CoachingView } from '../coaching/view';
import { getActiveWorkout, trainingCompletions } from './service';
import { resolveTrainingState } from './training-state';

export async function getTrainingState(
  context: AuthContext,
  { plan, timeZone, blocks }: Pick<CoachingView, 'plan' | 'timeZone' | 'blocks'>,
  now = new Date(),
) {
  const [active, previous] = await Promise.all([
    getActiveWorkout(context),
    trainingCompletions(context, plan?.status === 'active' ? plan : null),
  ]);
  return resolveTrainingState(plan, timeZone, active, previous, blocks, now);
}
