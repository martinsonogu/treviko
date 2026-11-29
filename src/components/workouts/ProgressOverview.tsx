import { resolveActiveWorkout } from "@/lib/workouts/training-state";
import Link from "next/link";
import { coachDraftLink, recordedProgressPrompt } from "@/lib/coach/journey";
import type { WorkoutSession } from "@/lib/workouts/schema";
import { countLabel, friendlyWorkoutName } from "@/lib/workouts/presentation";
import { WorkoutHistoryCard } from "./WorkoutHistory";
export default function ProgressOverview({
  count,
  recent,
  active: suppliedActive,
}: {
  count: number;
  recent: WorkoutSession | null;
  active: WorkoutSession | null;
}) {
  const active = resolveActiveWorkout(suppliedActive, recent ? [recent] : []);
  return (
    <div className="stack progressOverview">
      <header>
        <p className="eyebrow">YOUR TRAINING</p>
        <h1>Progress</h1>
        <p className="muted">See what you’ve logged and what you can compare.</p>
      </header>
      <section className="card cardbody progressCount" aria-label="Completed workouts">
        <p className="progressCountValue">{countLabel(count, "completed workout")}</p>
        <p className="muted">Only finished, saved sessions count.</p>
      </section>
      {count > 0 && (
        <section className="card cardbody">
          <h2>Review your progress with Kivo</h2>
          <p>
            {count === 1
              ? "This workout gives you a baseline. Log another comparable session to see what changed."
              : "Kivo compares compatible workout logs and explains where the evidence is limited."}
          </p>
          <Link className="button" href={coachDraftLink(recordedProgressPrompt)}>
            Ask Kivo about my progress →
          </Link>
        </section>
      )}
      {active && (
        <section className="card cardbody">
          <h2>
            {recent &&
            recent.id !== active.id &&
            recent.plan_id === active.plan_id &&
            recent.weekday === active.weekday
              ? "Repeat workout in progress"
              : "Workout in progress"}
          </h2>
          <p>{friendlyWorkoutName(active.snapshot.title)} · current session.</p>
          <Link
            className={count ? "textbutton" : "button"}
            href={`/training/workouts/${active.id}`}
          >
            Resume workout →
          </Link>
        </section>
      )}
      {recent?.status === "completed" && recent.finished_at ? (
        <section className="stack progressRecent">
          <h2>Latest completed workout</h2>
          <WorkoutHistoryCard session={recent} compact />
        </section>
      ) : count === 0 ? (
        <section className="card cardbody">
          <h2>No completed workouts yet</h2>
          <p>
            {active
              ? "Finish your current workout to see it here."
              : "Finish a workout to see your recorded activity here. Comparable workouts give Kivo more to work with."}
          </p>
          {!active && (
            <Link className="button" href="/training">
              Choose a workout →
            </Link>
          )}
        </section>
      ) : (
        <p className="muted">Open training history to review your completed workouts.</p>
      )}
      <Link className="textbutton progressHistoryLink" href="/training/history">
        View full training history →
      </Link>
    </div>
  );
}
