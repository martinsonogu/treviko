"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { exercises } from "@/lib/exercises";
import { weekdays } from "@/lib/coaching/today";
import type { PlanProposal } from "@/lib/coaching/schema";
import { equipmentLabel } from "@/lib/training/types";
const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));
export function proposalExpired(expiresAt: string, now: number) {
  return new Date(expiresAt).getTime() <= now;
}
export default function InlineProposal({
  proposal,
  busy = false,
  stale = false,
  onConfirm,
  onReject,
  onChange,
}: {
  proposal: PlanProposal;
  busy?: boolean;
  stale?: boolean;
  onConfirm: () => void;
  onReject: () => void;
  onChange: (message: string) => void;
}) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (proposal.status !== "pending") return;
    const update = () => setNow(Date.now());
    queueMicrotask(update);
    const remaining = new Date(proposal.expires_at).getTime() - Date.now();
    const timer =
      remaining > 0 ? setTimeout(update, Math.min(remaining + 1, 2147483647)) : undefined;
    document.addEventListener("visibilitychange", update);
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [proposal.status, proposal.expires_at]);
  const { payload } = proposal;
  const durations = payload.days.map((day) => day.estimatedMinutes);
  const durationLabel =
    durations.length && durations.every((value): value is number => typeof value === "number")
      ? (Math.min(...durations) === Math.max(...durations)
          ? String(durations[0])
          : `${Math.min(...durations)}–${Math.max(...durations)}`) + " min estimated/session"
      : "Timing unavailable";
  const expired = now > 0 && proposalExpired(proposal.expires_at, now),
    pending = proposal.status === "pending",
    available = pending && !expired && !stale;
  return (
    <section
      className="inlineProposal"
      data-proposal-id={proposal.id}
      aria-label="Kivo plan proposal"
    >
      <header>
        <p className="eyebrow">
          {proposal.status === "confirmed"
            ? "SAVED PLAN"
            : proposal.status === "cancelled"
              ? "REJECTED PROPOSAL"
              : stale
                ? "EARLIER PROPOSAL"
                : expired
                  ? "EXPIRED PROPOSAL"
                  : "PROPOSAL · NOT SAVED"}
        </p>
        <h3>
          {payload.scope === "nutrition_only"
            ? "Meal plan"
            : payload.scope === "training_and_nutrition"
              ? "Training & meals"
              : "Workout plan"}{" "}
          · {payload.primaryGoal.replaceAll("_", " ")}
        </h3>
        <p className="muted">
          {payload.days.length
            ? `${payload.days.length} training days · ${payload.experience}`
            : `${payload.meals.length} meal suggestions · daily template`}
          {payload.days.length
            ? ` · Up to ${payload.sessionMinutes} min/session · ${durationLabel}`
            : ""}
        </p>
        <p className="proposalRationale">{payload.rationale}</p>
        {payload.savedProfileGoal && payload.savedProfileGoal !== payload.primaryGoal && (
          <p className="notice">
            This proposal follows your requested goal. Your saved profile goal remains{" "}
            {payload.savedProfileGoal.replaceAll("_", " ")}.
          </p>
        )}
      </header>
      {payload.exerciseSwaps?.length ? (
        <ul aria-label="Proposed exercise changes">
          {payload.exerciseSwaps.map((swap) => (
            <li key={swap.detail}>{swap.detail}</li>
          ))}
        </ul>
      ) : null}
      {available ? (
        <div className="proposalActions">
          <button type="button" className="button" disabled={busy} onClick={onConfirm}>
            Confirm &amp; save
          </button>
          <button
            type="button"
            className="chip"
            disabled={busy}
            onClick={() => onChange("Please change this proposal: ")}
          >
            Request changes
          </button>
          <button type="button" className="textbutton" disabled={busy} onClick={onReject}>
            Reject proposal
          </button>
        </div>
      ) : (
        <p role="status" className="muted">
          {proposal.status === "confirmed"
            ? "Explicitly confirmed and saved."
            : proposal.status === "cancelled"
              ? "Rejected. Your saved plan was kept."
              : stale
                ? "Your saved plan changed. Request a fresh preview before saving."
                : "This preview expired. Request a fresh proposal before saving."}
        </p>
      )}
      {pending && (expired || stale) && (
        <button
          type="button"
          className="chip"
          disabled={busy}
          onClick={() =>
            onChange(
              `Create a fresh ${payload.scope === "nutrition_only" ? "meal" : payload.scope === "training_and_nutrition" ? "training and meal" : "workout"} plan for ${payload.primaryGoal.replaceAll("_", " ")} using my confirmed preferences.`,
            )
          }
        >
          Request a fresh preview
        </button>
      )}
      {payload.conversationPreferences &&
        Object.keys(payload.conversationPreferences).length > 0 && (
          <p className="muted">
            This plan uses details you confirmed in this conversation. Your saved profile is
            unchanged.
          </p>
        )}
      {payload.days.length > 0 ? (
        <p className="muted">
          {payload.exerciseSwaps?.length ? "Confirmed equipment" : "Equipment used"}:{" "}
          {payload.equipment.map(equipmentLabel).join(", ") || "Bodyweight"}.{" "}
          {available
            ? "Checked against your confirmed equipment; preferences and plan version are checked again when saving."
            : ""}
        </p>
      ) : (
        // Meal plans have no workouts, so training equipment doesn't apply to them.
        available && (
          <p className="muted">Preferences and plan version are checked again when saving.</p>
        )
      )}
      {payload.days.map((day) => (
        <details className="inlineWorkout" key={day.weekday}>
          <summary>
            {weekdays[day.weekday - 1]} · {day.name}
            {day.estimatedMinutes ? ` · ${day.estimatedMinutes} min` : ""}
          </summary>
          <ol>
            {day.exercises.map((item) => {
              const exercise = exerciseById.get(item.exerciseId),
                alternative = item.substitutionId
                  ? exerciseById.get(item.substitutionId)
                  : undefined;
              return (
                <li key={item.exerciseId}>
                  {exercise ? (
                    <Link href={`/training/exercises/${exercise.slug}`}>{exercise.name}</Link>
                  ) : (
                    item.exerciseId
                  )}
                  <p>
                    {item.sets} × {item.reps}
                    {item.unit === "seconds" ? " seconds" : ""}
                    {item.restSeconds ? ` · Rest ${item.restSeconds} seconds` : ""}
                  </p>
                  {alternative && (
                    <p className="muted">
                      Compatible alternative: {alternative.name}.{" "}
                      {available && (
                        <button
                          type="button"
                          className="textbutton"
                          disabled={busy}
                          onClick={() =>
                            onChange(
                              `In this proposal, replace ${exercise?.name ?? item.exerciseId} with ${alternative.name}.`,
                            )
                          }
                        >
                          Preview substitution
                        </button>
                      )}
                    </p>
                  )}
                  <details>
                    <summary>Technique &amp; progression</summary>
                    {item.cue && <p>{item.cue}</p>}
                    {item.reason && <p>{item.reason}</p>}
                    {item.progression && <p>{item.progression}</p>}
                    {exercise && (
                      <Link className="textbutton" href={`/training/exercises/${exercise.slug}`}>
                        Exercise instructions →
                      </Link>
                    )}
                  </details>
                </li>
              );
            })}
          </ol>
        </details>
      ))}
      {payload.meals.length > 0 && (
        <details className="inlineWorkout">
          <summary>Meal suggestions · {payload.meals.length} daily slots</summary>
          {payload.meals.map((meal) => (
            <div key={meal.slot}>
              <h4>{meal.name}</h4>
              <p>{meal.guidance}</p>
            </div>
          ))}
          <p className="muted">
            Qualitative guidance. Source-backed calculations, when available, are shown in Nutrition
            after confirmation.
          </p>
        </details>
      )}
      <details className="inlineWorkout">
        <summary>Why this fits &amp; things to know</summary>
        <p>{payload.rationale}</p>
        {payload.assumptions.map((value) => (
          <p key={value}>{value}</p>
        ))}
        {payload.qualityWarnings?.map((value) => (
          <p key={value}>{value}</p>
        ))}
        {payload.progression && <p>{payload.progression}</p>}
        <p className="muted">
          Preview expires {new Date(proposal.expires_at).toLocaleString("en-GB")}. Nothing is saved
          as an active plan without explicit confirmation.
        </p>
      </details>
    </section>
  );
}
