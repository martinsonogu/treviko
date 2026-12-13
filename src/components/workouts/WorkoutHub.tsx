import type { AuthContext } from "@/lib/auth/session";
import type { CoachingView } from "@/lib/coaching/view";
import { getTrainingState } from "@/lib/workouts/training-read";
import TrainingRefresh from "./TrainingRefresh";
import { NoPlan } from "@/components/coaching/DailyDashboard";
import WorkoutChoices from "./WorkoutChoices";

export default async function WorkoutHub({
  context,
  view,
}: {
  context: AuthContext;
  view: CoachingView;
}) {
  let state, history;
  try {
    [state, history] = await Promise.all([
      getTrainingState(context, view),
      context.db
        .from("workout_sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId)
        .eq("status", "completed"),
    ]);
    if (history.error) throw history.error;
  } catch {
    return (
      <section className="card cardbody">
        <h2>Your workouts</h2>
        <p role="alert">
          Your saved workout progress could not load. Reload to retry before starting another
          workout.
        </p>
      </section>
    );
  }
  return (
    <>
      <TrainingRefresh timeZone={state.timeZone} localDate={state.localDate} />
      <WorkoutChoices
        state={state}
        count={history.count ?? 0}
        stateRevision={crypto.randomUUID()}
      />
      {state.primary.kind === "no_plan" && (
        <NoPlan setupIncomplete={view.trainingSetupIncomplete} />
      )}
    </>
  );
}
