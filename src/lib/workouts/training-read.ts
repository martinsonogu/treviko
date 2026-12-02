import "server-only";
import type { AuthContext } from "../auth/session";
import type { CoachingView } from "../coaching/view";
import { getActiveWorkout, trainingCompletions } from "./service";
import { dailyTraining } from "../coaching/today";
import { resolveTrainingState } from "./training-state";

export async function getTrainingState(
  context: AuthContext,
  { plan, timeZone, blocks }: Pick<CoachingView, "plan" | "timeZone" | "blocks">,
  { now = new Date(), todayOnly = false }: { now?: Date; todayOnly?: boolean } = {},
) {
  const completionPlan = plan?.status === "active" ? plan : null;
  const scheduled = todayOnly ? dailyTraining(completionPlan, timeZone, now).workout : null;
  const completionSlots = todayOnly
    ? completionPlan && scheduled
      ? { id: completionPlan.id, payload: { days: [scheduled] } }
      : null
    : completionPlan;
  const [active, previous] = await Promise.all([
    getActiveWorkout(context),
    trainingCompletions(context, completionSlots),
  ]);
  return resolveTrainingState(plan, timeZone, active, previous, blocks, now);
}
