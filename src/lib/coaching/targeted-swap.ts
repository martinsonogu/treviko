import { ApiError } from "../api/http";
import { exercises } from "../exercises";
import type { UserProfile } from "../profile/schema";
import { broadPattern, programmingMetadata } from "../training/programming";
import { prescribe } from "../training/service";
import type { Exercise } from "../training/types";
import {
  estimateWorkoutDuration,
  programmePrescription,
  type ProgrammeExercise,
} from "./programme";
import type { PlanPayload } from "./schema";
import { weekdays } from "./today";
import { planCandidates, validatePlanPayload, PlanValidationError } from "./validation";

const normalise = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const swapCommand = /\b(?:swap|replace|substitute)\b([^.!?]*)/i;
const exerciseNames = exercises
  .flatMap((exercise) =>
    [exercise.name, exercise.slug].map((name) => ({ exercise, label: normalise(name) })),
  )
  .sort((a, b) => b.label.length - a.label.length);

function namedExercises(text: string) {
  const matches = new Set<Exercise>();
  for (const { exercise, label } of exerciseNames) {
    text = text.replace(new RegExp(`\\b${label}s?\\b`, "g"), () => {
      matches.add(exercise);
      return " ";
    });
  }
  return [...matches];
}
const overheadAnchor =
  /\b(?:no(?:where)?|without|can(?:not|'t)|don['’]t have|unable to)\b[^.!?]{0,70}\b(?:overhead anchor|anchor[^.!?]{0,45}\b(?:overhead|above))\b/i;
const overheadExercises = exercises.filter((exercise) =>
  exercise.instructions.some((instruction) =>
    /overhead-anchored band|anchor the band above/i.test(instruction),
  ),
);

export function hasTargetedSwap(message: string) {
  const command = message.match(swapCommand);
  return Boolean(
    command && (overheadAnchor.test(message) || namedExercises(normalise(command[1])).length),
  );
}

function replacementScore(original: Exercise, candidate: Exercise) {
  const from = programmingMetadata(original);
  const to = programmingMetadata(candidate);
  const pattern = broadPattern(from.pattern);
  const samePattern = broadPattern(to.pattern) === pattern;
  const direct = candidate.primaryMuscles.some((muscle) =>
    original.primaryMuscles.includes(muscle),
  );
  const indirect = candidate.secondaryMuscles.some((muscle) =>
    original.primaryMuscles.includes(muscle),
  );
  if (pattern === "pull" ? !samePattern : !direct && !indirect) return 0;
  // Exact compound matches come first, then a compound movement in the same
  // family of patterns. Accessories are fallbacks for primary movements.
  const movement = from.compound
    ? to.compound && samePattern
      ? from.pattern === to.pattern
        ? 4
        : 3
      : samePattern
        ? 2
        : 1
    : from.pattern === to.pattern
      ? 2
      : 1;
  return (
    movement * 100 +
    Number(direct) * 10 +
    Number(indirect) * 4 +
    Number(candidate.requiredEquipment.some((item) => item === "dumbbells" || item === "barbell")) *
      2 +
    Number(candidate.requiredEquipment.some((item) => original.requiredEquipment.includes(item)))
  );
}

export function targetedSwap(
  message: string,
  source: PlanPayload,
  profile: UserProfile,
): PlanPayload {
  const command = normalise(message.match(swapCommand)?.[1] ?? "");
  const [target, requested = ""] = command.split(/\s+(?:with|for)\s+/, 2);
  const anchorRequired = overheadAnchor.test(message);
  const excluded = new Set(source.excludedExerciseIds);
  const constrained = new Set(
    anchorRequired ? overheadExercises.map((exercise) => exercise.id) : [],
  );
  constrained.forEach((id) => excluded.add(id));
  const names = namedExercises(target);
  const sourceIds = new Set(
    source.days.flatMap((day) => day.exercises.map((item) => item.exerciseId)),
  );
  const named = names.filter((exercise) => sourceIds.has(exercise.id));
  if (
    named.length !== names.length ||
    (!named.length &&
      !source.days.some((day) => day.exercises.some((item) => constrained.has(item.exerciseId))))
  ) {
    throw new ApiError(
      422,
      "SWAP_EXERCISE_NOT_FOUND",
      "Name an exercise in your current programme or selected proposal to swap.",
    );
  }
  const selectedDays = weekdays.flatMap((day, index) =>
    new RegExp(`\\b(?:${day.toLowerCase()}|${day.slice(0, 3).toLowerCase()})\\b`).test(command)
      ? [index + 1]
      : [],
  );
  const explicit = namedExercises(requested)[0];
  const equipment = profile.equipment ?? [];
  const goal = source.trainingGoal ?? source.primaryGoal;
  const experience = source.experience;
  const candidates = planCandidates({ ...profile, experience }).filter(
    (exercise) => !excluded.has(exercise.id),
  );
  const changes = new Map<string, { from: string; to: string; weekdays: number[] }>();
  const positions = source.days.flatMap((day, dayIndex) =>
    day.exercises.flatMap((item, itemIndex) => {
      const requestedHere =
        named.some((exercise) => exercise.id === item.exerciseId) &&
        (!selectedDays.length || selectedDays.includes(day.weekday));
      return requestedHere || constrained.has(item.exerciseId)
        ? [{ dayIndex, itemIndex, requestedHere }]
        : [];
    }),
  );
  if (!positions.length)
    throw new ApiError(
      422,
      "SWAP_EXERCISE_NOT_FOUND",
      "That exercise is not scheduled on the requested day.",
    );
  const days = source.days.map((day) => ({ ...day, exercises: [...day.exercises] }));
  const preferences = { ...source.conversationPreferences };
  delete preferences.equipment;
  const base: PlanPayload = {
    ...source,
    scope: "training_only",
    primaryGoal: goal,
    trainingGoal: goal,
    meals: [],
    equipment,
    conversationPreferences: Object.keys(preferences).length ? preferences : undefined,
    excludedExerciseIds: [...excluded],
  };

  // Recompute alternative links when the available equipment or constraints change.
  function finish() {
    const proposedDays = days.map((day, index) => {
      if (source.schemaVersion === 1) return day;
      const items = day.exercises.map((item) => {
        const exercise = exercises.find((candidate) => candidate.id === item.exerciseId)!;
        const substitutionId = programmePrescription(exercise, experience, goal, equipment, [
          ...excluded,
        ]).substitutionId;
        return item.substitutionId === substitutionId ? item : { ...item, substitutionId };
      });
      return {
        ...day,
        exercises: items,
        ...(positions.some((position) => position.dayIndex === index)
          ? estimateWorkoutDuration(items as ProgrammeExercise[], day.warmupMinutes!)
          : {}),
      };
    });
    const swaps = [...changes.values()];
    const detail = swaps.map(
      (swap) =>
        `${swap.from} → ${swap.to} on ${swap.weekdays.map((day) => weekdays[day - 1].slice(0, 3)).join(" & ")}`,
    );
    const rationale = anchorRequired
      ? "Replace movements that need an overhead band anchor."
      : "Keep the current programme and swap the requested movements.";
    return validatePlanPayload(
      {
        ...base,
        days: proposedDays,
        rationale,
        trainingRationale: rationale,
        exerciseSwaps: swaps.map((swap, index) => ({ ...swap, detail: detail[index] })),
      },
      profile,
      [],
      [],
    );
  }

  let attempts = 0;
  function fill(index: number): PlanPayload | undefined {
    if (attempts++ >= 512) return;
    if (index === positions.length) {
      try {
        return finish();
      } catch (error) {
        if (!(error instanceof PlanValidationError)) throw error;
        return;
      }
    }
    const { dayIndex, itemIndex, requestedHere } = positions[index];
    const day = days[dayIndex];
    const item = day.exercises[itemIndex];
    const original = exercises.find((exercise) => exercise.id === item.exerciseId)!;
    const occupied = new Set(day.exercises.map((exercise) => exercise.exerciseId));
    const choices = candidates
      .filter(
        (exercise) =>
          !occupied.has(exercise.id) &&
          (requestedHere && explicit
            ? exercise.id === explicit.id
            : replacementScore(original, exercise) > 0),
      )
      .sort((a, b) => replacementScore(original, b) - replacementScore(original, a));
    for (const choice of choices) {
      const key = `${original.id}:${choice.id}`;
      const prior = changes.get(key);
      changes.set(key, {
        from: original.name,
        to: choice.name,
        weekdays: [...(prior?.weekdays ?? []), day.weekday],
      });
      day.exercises[itemIndex] =
        source.schemaVersion === 2
          ? programmePrescription(choice, experience, goal, equipment, [...excluded])
          : { exerciseId: choice.id, ...prescribe(choice, experience) };
      const proposal = fill(index + 1);
      if (proposal) return proposal;
      if (prior) changes.set(key, prior);
      else changes.delete(key);
      day.exercises[itemIndex] = item;
    }
  }

  const proposal = fill(0);
  if (!proposal)
    throw new ApiError(
      422,
      "SWAP_UNAVAILABLE",
      "There is no compatible replacement that fits every affected workout with your confirmed equipment and current programme. Your saved plan is unchanged.",
    );
  return proposal;
}
