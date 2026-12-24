import Link from "next/link";
import { exercises } from "@/lib/exercises";
import { friendlyWorkoutName } from "@/lib/workouts/presentation";
import { weekdays } from "@/lib/coaching/today";
import type { PlanPayload } from "@/lib/coaching/schema";
import { equipmentLabel } from "@/lib/training/types";
export default function PlanPreview({
  payload,
  section = "all",
}: {
  payload: PlanPayload;
  section?: "all" | "training" | "nutrition";
}) {
  const training = section !== "nutrition" && payload.days.length > 0,
    nutrition = section !== "training" && payload.meals.length > 0;
  const goal =
    section === "nutrition"
      ? (payload.nutritionGoal ?? payload.primaryGoal)
      : section === "training"
        ? (payload.trainingGoal ?? payload.primaryGoal)
        : payload.primaryGoal;
  const rationale =
    section === "training"
      ? (payload.trainingRationale ?? payload.rationale)
      : section === "nutrition"
        ? (payload.nutritionRationale ?? payload.rationale)
        : payload.rationale;
  return (
    <div className="stack planPreview">
      <div>
        <p className="muted">Created with Kivo · AI coaching</p>
        <p className="eyebrow">YOUR GOAL · {goal.replaceAll("_", " ")}</p>
        <h3>Why this fits you</h3>
        <p>{rationale}</p>
      </div>
      {payload.conversationPreferences &&
        Object.keys(payload.conversationPreferences).length > 0 && (
          <p className="muted">
            This plan uses details you confirmed in this conversation. Your saved profile is
            unchanged.
          </p>
        )}
      {payload.savedProfileGoal !== undefined && (
        <p className="muted">
          Saved profile goal: {payload.savedProfileGoal?.replaceAll("_", " ") ?? "Not selected"}.
          Goal for this plan: {goal.replaceAll("_", " ")}.
        </p>
      )}
      {payload.savedProfileGoal && payload.savedProfileGoal !== goal && (
        <p className="notice">
          {payload.goalSource === "request"
            ? "This plan follows the goal you requested."
            : "This plan supports your current coaching goal."}{" "}
          Your saved profile goal stays {payload.savedProfileGoal.replaceAll("_", " ")}.{" "}
          <Link className="textbutton" href="/profile">
            Edit your saved goal separately →
          </Link>
        </p>
      )}
      {training && (
        <>
          <div className="planMeta">
            <span className="pill">{payload.days.length} training days</span>
            <span>{payload.experience}</span>
            <span>Available time: up to {payload.sessionMinutes} minutes</span>
          </div>
          <p className="muted">
            Confirmed equipment: {payload.equipment.map(equipmentLabel).join(", ") || "Bodyweight"}
          </p>
        </>
      )}
      {payload.assumptions.length > 0 && (
        <div className="notice">
          <strong>Starting assumptions</strong>
          <ul>
            {payload.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {payload.qualityWarnings?.length ? (
        <div className="notice">
          <strong>Keep in mind</strong>
          <ul>
            {payload.qualityWarnings.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className={training && nutrition ? "coachingColumns" : "stack"}>
        {training && (
          <section className="stack">
            <h3>Your training week</h3>
            {[...payload.days]
              .sort((a, b) => a.weekday - b.weekday)
              .map((day) => (
                <article className="planDay" key={day.weekday}>
                  <p className="eyebrow">{weekdays[day.weekday - 1]}</p>
                  <h4>{friendlyWorkoutName(day.name)}</h4>
                  <p className="muted">
                    {day.estimatedMinutes
                      ? `About ${day.estimatedMinutes} minutes · calculated estimate`
                      : "Timing has not been estimated for this earlier plan."}
                  </p>
                  {day.warmup && (
                    <p>
                      <strong>Warm-up · {day.warmupMinutes} minutes:</strong> {day.warmup}
                    </p>
                  )}
                  <ol className="workoutPrescription">
                    {day.exercises.map((item) => {
                      const exercise = exercises.find((e) => e.id === item.exerciseId),
                        alternative = exercises.find((e) => e.id === item.substitutionId);
                      return (
                        <li key={item.exerciseId}>
                          <p>
                            {exercise ? (
                              <Link href={`/training/exercises/${exercise.slug}`}>
                                {exercise.name}
                              </Link>
                            ) : (
                              "Exercise unavailable"
                            )}{" "}
                            <strong>
                              · {item.sets} × {item.reps}
                              {item.unit === "seconds" ? " seconds" : ""}
                            </strong>
                          </p>
                          {item.restSeconds && (
                            <p className="muted">
                              Rest {item.restSeconds} seconds between sets.{" "}
                              {item.unit === "seconds"
                                ? "Keep the hold controlled and stop before your position breaks down."
                                : `Leave about ${item.repetitionsInReserve} repetitions in reserve: stop when you could still do around ${item.repetitionsInReserve} more good repetitions.`}
                            </p>
                          )}
                          {item.cue && (
                            <p>
                              <strong>Focus:</strong> {item.cue}
                            </p>
                          )}
                          {item.reason && <p className="muted">{item.reason}</p>}
                          {item.progression && (
                            <details>
                              <summary>How to progress</summary>
                              <p>{item.progression}</p>
                            </details>
                          )}
                          {alternative && (
                            <p className="muted">
                              Compatible alternative:{" "}
                              <Link href={`/training/exercises/${alternative.slug}`}>
                                {alternative.name}
                              </Link>
                              . Ask Kivo to preview a substitution before saving it.
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                  {day.recovery && <p className="notice">{day.recovery}</p>}
                </article>
              ))}
            <article className="notice">
              <h3>Progress over the coming weeks</h3>
              <p>
                {payload.progression ??
                  "Ask Kivo to refresh this earlier plan with complete progression, rest and timing guidance."}
              </p>
            </article>
          </section>
        )}
        {nutrition && (
          <section className="stack">
            <h3>Your daily meals</h3>
            <p className="muted">
              Meals supporting {(payload.nutritionGoal ?? payload.primaryGoal).replaceAll("_", " ")}{" "}
              and recovery. This daily template repeats each day; request alternatives to add
              variety.
            </p>
            {payload.meals.map((meal) => (
              <article className="planDay" key={meal.slot}>
                <p className="eyebrow">MEAL {meal.slot}</p>
                <h4>{meal.name}</h4>
                <p>{meal.guidance}</p>
                {!meal.recipeId && (
                  <small className="muted">
                    Nutritional values unavailable · review individual ingredients.
                  </small>
                )}
              </article>
            ))}
            <p className="notice">
              Check ingredient labels and cross-contact risks. No meal is guaranteed allergen-free.
              Grocery prices and budget fit are unverified.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
