import "server-only";
import type { AuthContext } from "../auth/session";
import type { ActivePlan } from "../coaching/schema";
import type { UserProfile } from "../profile/schema";
import { estimateWorkoutDuration } from "../coaching/programme";
import { inheritPlanPreferences, profileForPlan } from "../coaching/conversation-preferences";
import { containsSecret } from "../persistence/conversations";
import { exercises } from "../exercises";
import { isEquipmentCompatible } from "../training/service";
import { completionSummary } from "../workouts/completion";
import { friendlyWorkoutName } from "../workouts/presentation";
import { getTrainingState } from "../workouts/training-read";
import { workoutBlocks } from "../workouts/eligibility";
import type { WorkoutAction } from "./workout-action";
import type { workoutRequest } from "./context";

type Request = ReturnType<typeof workoutRequest>;
const safeName = (name: string) =>
  containsSecret(name) ? "Saved workout" : friendlyWorkoutName(name);

export async function currentWorkout(
  context: AuthContext,
  plan: ActivePlan | null,
  profile: UserProfile,
  request: Request,
) {
  const state = await getTrainingState(
    context,
    {
      plan,
      timeZone: profile.timeZone,
      blocks: workoutBlocks(plan, profile),
    },
    { todayOnly: true },
  );
  const primary = state.primary;
  const active = primary.kind === "resume" ? primary.session : null;
  const scheduled = state.today?.day;
  const prescription = active?.snapshot.exercises ?? scheduled?.exercises;
  const effective = profileForPlan(
    profile,
    inheritPlanPreferences(profile, state.plan?.payload.conversationPreferences),
  );
  const equipment = request.temporary
    ? (request.facts.equipment ?? effective.equipment)?.filter(
        (item) => !request.facts.excludedEquipment?.includes(item),
      )
    : effective.equipment;
  const items = prescription?.map((item, index) => {
    const exercise = exercises.find((row) => row.id === item.exerciseId);
    return {
      exerciseId: item.exerciseId,
      name: exercise?.name ?? "Unavailable exercise",
      sets: item.sets,
      reps: item.reps,
      unit: item.unit,
      restSeconds: item.restSeconds,
      repetitionsInReserve: item.repetitionsInReserve,
      eligible: Boolean(
        exercise && isEquipmentCompatible(exercise.requiredEquipment, equipment ?? []),
      ),
      completedSets: active?.performance.exercises[index]?.sets
        .slice(0, item.sets)
        .filter((set) => set.done).length,
    };
  });
  const action: WorkoutAction =
    primary.kind === "resume" || primary.kind === "review"
      ? { kind: primary.kind, sessionId: primary.session.id }
      : primary.kind === "start"
        ? { kind: "start" }
        : primary.kind === "blocked"
          ? { kind: "incompatible" }
          : { kind: "training" };
  const completion = state.today?.status === "completed_today" ? state.today.completed : undefined;
  const contextForCoach = {
    status: primary.kind,
    localDate: state.localDate,
    weekday: state.schedule.weekday,
    timeZone: state.timeZone,
    plan: state.plan
      ? {
          goal: state.plan.payload.trainingGoal ?? state.plan.payload.primaryGoal,
          trainingDays: state.slots.length,
          sessionMinutes: state.plan.payload.sessionMinutes,
        }
      : null,
    preferences: {
      equipment: effective.equipment,
      experience: effective.experience,
      profileSessionMinutes: profile.sessionMinutes,
    },
    scheduledWorkout: scheduled
      ? { name: safeName(scheduled.name), estimatedMinutes: scheduled.estimatedMinutes }
      : null,
    workout: items
      ? {
          name: safeName(active?.snapshot.title ?? scheduled!.name),
          source: active ? ("unfinished_snapshot" as const) : ("scheduled_prescription" as const),
          exercises: items,
          warmupMinutes: active ? undefined : scheduled?.warmupMinutes,
        }
      : null,
    blockedReason: state.today?.blocked,
    completedToday: completion
      ? {
          name: safeName(completion.snapshot.title),
          localDate: state.localDate,
          partial: completionSummary(completion).partial,
        }
      : null,
    temporary: request.temporary ? { minutes: request.minutes, equipment } : undefined,
  };
  return { context: contextForCoach, action };
}

export type CurrentWorkoutContext =
  Awaited<ReturnType<typeof currentWorkout>>["context"] | { status: "unavailable" };

export function temporaryWorkoutAdvice(current: CurrentWorkoutContext) {
  if (current.status === "unavailable")
    return "I couldn’t verify your current workout. Which workout were you planning to do?";
  if (current.status === "review")
    return "Today’s scheduled workout is already saved as completed. Were you asking about another session?";
  if (current.status === "blocked")
    return `${current.blockedReason} Open Training to review the workout before starting it.`;
  if (!current.workout)
    return current.status === "recovery"
      ? "Today is a recovery day on your plan. Which workout did you want to adapt?"
      : "I couldn’t identify a workout to adapt. Which workout were you planning to do?";
  const { workout, temporary, plan, preferences } = current;
  const choices = workout.exercises.filter(
    (item) => item.eligible && item.sets > (item.completedSets ?? 0),
  );
  if (!choices.length)
    return `I couldn’t find any remaining prescribed sets for ${workout.name} that fit the equipment available. Review the workout before continuing. Your saved workout and plan haven’t changed.`;
  const limit = Math.min(
    temporary?.minutes ?? Infinity,
    plan?.sessionMinutes ?? Infinity,
    preferences.profileSessionMinutes ?? Infinity,
  );
  const warmup =
    workout.source === "unfinished_snapshot" && workout.exercises.some((item) => item.completedSets)
      ? 0
      : (workout.warmupMinutes ?? 5);
  const available = choices.map((item) => ({
    ...item,
    sets: item.sets - (item.completedSets ?? 0),
    restSeconds: item.restSeconds ?? 90,
  }));
  const shortened: typeof available = [];
  const estimateMinutes = (items: typeof available) =>
    estimateWorkoutDuration(items, warmup).estimatedMinutes;
  const fits = (items: typeof available) => {
    try {
      return estimateMinutes(items) <= limit;
    } catch {
      return false;
    }
  };
  for (const item of available) {
    const firstSet = { ...item, sets: 1 };
    if (fits([...shortened, firstSet])) shortened.push(firstSet);
  }
  for (const item of shortened) {
    const maximum = available.find((prescribed) => prescribed.exerciseId === item.exerciseId)!.sets;
    while (item.sets < maximum) {
      item.sets++;
      if (!fits(shortened)) {
        item.sets--;
        break;
      }
    }
  }
  if (!shortened.length)
    return `I couldn’t verify a shorter version of ${workout.name} that preserves preparation and rest. Which workout or time window would you like to use instead?`;
  const items = shortened.map(
    (item) =>
      `${item.name}: ${item.sets} × ${item.reps} ${item.unit}, with ${item.restSeconds} seconds between sets.`,
  );
  const estimate = estimateMinutes(shortened);
  return [
    `For ${workout.name}, keep the first compatible work from your prescription and leave the remaining sets for another session.`,
    ...items,
    `Allow about ${estimate} minutes, including ${warmup ? `${warmup} minutes to warm up, ` : ""}rest and transitions. This is advice for this session. Your saved workout and plan haven’t changed.`,
  ].join("\n");
}
