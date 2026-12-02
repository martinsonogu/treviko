import Link from "next/link";
import { completedSets } from "@/lib/workouts/schema";
import type { TrainingState } from "@/lib/workouts/training-state";
import { countLabel, friendlyWorkoutName } from "@/lib/workouts/presentation";
import WorkoutSessionActions from "./WorkoutSessionActions";

export default function CurrentWorkout({
  state,
  stateRevision,
  training = false,
}: {
  state: TrainingState;
  stateRevision?: string;
  training?: boolean;
}) {
  const { primary, today, slots } = state;
  const Heading = training ? "h3" : "h2";
  if (primary.kind === "no_plan") return null;
  if (primary.kind === "resume") {
    const { session } = primary;
    const previous = slots.find((slot) => slot.day.weekday === session.weekday)?.completed;
    return (
      <div className="resumeWorkout" data-workout-state="in_progress">
        <Heading>{friendlyWorkoutName(session.snapshot.title)}</Heading>
        <p>
          {countLabel(completedSets(session.performance), "completed set")} saved. Resume this
          unfinished workout before starting another.
        </p>
        <Link className="button" href={`/training/workouts/${session.id}`}>
          Resume workout →
        </Link>
        {training && previous && previous.plan_id === session.plan_id && (
          <p>
            This repeat is a separate session.{" "}
            <Link className="textbutton" href={`/training/workouts/${previous.id}/completed`}>
              Review previous workout →
            </Link>
          </p>
        )}
      </div>
    );
  }
  if (!today)
    return (
      <>
        <Heading>Recovery day</Heading>
        <p className="muted">No workout is scheduled today.</p>
        {!training && (
          <Link className="textbutton" href="/training#workout-choices">
            View training options →
          </Link>
        )}
      </>
    );
  const { day } = today;
  const prescription = (
    <>
      <Heading>{friendlyWorkoutName(day.name)}</Heading>
      <p className="muted">
        {countLabel(day.exercises.length, "exercise")}
        {day.estimatedMinutes ? ` · About ${day.estimatedMinutes} min (plan estimate)` : ""}
      </p>
      <WorkoutSessionActions
        state={state}
        slot={today}
        stateRevision={stateRevision}
        allowRepeat={training}
      />
    </>
  );
  return training ? (
    <div className="workoutStarts">
      <article className="scheduledToday">{prescription}</article>
    </div>
  ) : (
    <div>{prescription}</div>
  );
}
