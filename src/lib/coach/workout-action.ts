import type { TrainingState } from "../workouts/training-state";
import { z } from "zod";

export const workoutActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.enum(["start", "training", "incompatible", "profile", "programme", "recovery"]),
  }),
  z.object({ kind: z.enum(["resume", "review"]), sessionId: z.string().uuid() }),
]);

export type WorkoutAction = z.infer<typeof workoutActionSchema>;

export function workoutActionForState({ primary }: TrainingState): WorkoutAction {
  switch (primary.kind) {
    case "start":
      return { kind: "start" };
    case "resume":
    case "review":
      return { kind: primary.kind, sessionId: primary.session.id };
    case "blocked":
      return { kind: "incompatible" };
    default:
      return { kind: "training" };
  }
}

export function workoutActionLink(value: unknown) {
  const parsed = workoutActionSchema.safeParse(value);
  if (!parsed.success) return null;
  const action = parsed.data;
  switch (action.kind) {
    case "start":
      return { href: "/training#workout-choices", label: "Start today’s workout" };
    case "resume":
      return { href: `/training/workouts/${action.sessionId}`, label: "Resume workout" };
    case "review":
      return {
        href: `/training/workouts/${action.sessionId}/completed`,
        label: "Review saved workout",
      };
    case "incompatible":
      return { href: "/training#workout-choices", label: "Review equipment compatibility" };
    case "recovery":
    case "programme":
      return { href: "/training?view=programme#training-programme", label: "View programme" };
    case "training":
      return { href: "/training", label: "Open Training" };
    case "profile":
      return { href: "/profile", label: "Open saved preferences" };
  }
}
