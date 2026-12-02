import Link from "next/link";
import type { WorkoutSession } from "@/lib/workouts/schema";
import {
  completionSummary,
  completionLabel,
  displayedLoad,
  elapsedExplanation,
} from "@/lib/workouts/completion";
import { friendlyWorkoutName, countLabel } from "@/lib/workouts/presentation";
import WorkoutDate from "./WorkoutDate";
import EffortCheckIn from "./EffortCheckIn";
export default function WorkoutCompletion({ session }: { session: WorkoutSession }) {
  if (session.status !== "completed" || !session.finished_at) return null;
  const summary = completionSummary(session);
  return (
    <div className="stack workoutCompletion">
      <header>
        <p className="eyebrow">WORKOUT SAVED</p>
        <h1>{friendlyWorkoutName(session.snapshot.title)}</h1>
        <span className="pill">{completionLabel(session)}</span>
        <p role="status">Your workout is finished and saved to your history.</p>
        <p className="muted">
          <WorkoutDate value={session.finished_at} />
        </p>
      </header>
      <section className="card cardbody stack">
        <h2>Recorded performance</h2>
        <div className="completionStats">
          <p>
            <strong>{summary.exercises.length}</strong>{" "}
            {summary.exercises.length === 1 ? "exercise performed" : "exercises performed"}
          </p>
          <p>
            <strong>{summary.complete}</strong>{" "}
            {summary.complete === 1 ? "completed set" : "completed sets"}
          </p>
          {summary.minutes !== null && (
            <p>
              <strong>{summary.minutes}</strong> min elapsed
            </p>
          )}
        </div>
        {summary.minutes !== null && <p className="muted">{elapsedExplanation}</p>}
        <p>
          {summary.partial
            ? `Partial workout · ${countLabel(summary.unfinishedPrescription, "prescribed set")} not completed. Your actual work is saved.`
            : "Prescribed set counts reached. Review your recorded reps and loads below."}
        </p>
        <ul className="completionExercises">
          {summary.exercises.map((exercise, index) => (
            <li key={index}>
              <h3>{exercise.name}</h3>
              <ol className="completionSets">
                {exercise.recordedSets.map((set) => {
                  const load = displayedLoad(exercise, set);
                  return (
                    <li key={set.setNumber}>
                      <span>Set {set.setNumber}</span>
                      <span>
                        {set.amount} {exercise.unit}
                        {load.value !== null ? ` at ${load.value} ${session.load_unit}` : ""}
                        {load.historical ? " · recorded load" : ""}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ul>
      </section>
      <div className="chips completionLinks">
        <Link className="button" href={`/training/workouts/${session.id}?view=details`}>
          Review full workout →
        </Link>
        <Link className="textbutton" href="/progress">
          View Progress →
        </Link>
        <Link className="textbutton" href="/training/history">
          View training history →
        </Link>
        <Link className="textbutton" href="/training#workout-choices">
          Back to Training →
        </Link>
      </div>
      <EffortCheckIn key={session.id} id={session.id} />
    </div>
  );
}
