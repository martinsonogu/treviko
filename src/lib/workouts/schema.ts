import { z } from "zod";
export const setSchema = z
  .object({
    load: z.number().finite().min(0).max(1500).nullable(),
    amount: z.number().int().min(1).max(86400).nullable(),
    done: z.boolean(),
  })
  .strict()
  .refine(
    (row) => !row.done || row.amount !== null,
    "Enter repetitions or seconds for completed sets.",
  );
export const performanceSchema = z
  .object({
    exercises: z
      .array(
        z.object({ sets: z.array(setSchema).min(1).max(12), notes: z.string().max(300) }).strict(),
      )
      .min(1)
      .max(6),
    notes: z.string().max(1000),
  })
  .strict();
export const snapshotSchema = z
  .object({
    title: z.string().min(1).max(100),
    weekday: z.number().int().min(1).max(7),
    warmup: z.string().optional(),
    recovery: z.string().optional(),
    exercises: z
      .array(
        z
          .object({
            exerciseId: z.string().default(""),
            name: z.string(),
            slug: z.string(),
            sets: z.number().int().min(1).max(4),
            reps: z.string(),
            unit: z.enum(["reps", "seconds"]),
            restSeconds: z.number().optional(),
            cue: z.string().optional(),
            reason: z.string().optional(),
            repetitionsInReserve: z.number().optional(),
            progression: z.string().optional(),
            instructions: z.array(z.string()),
            bodyweight: z.boolean(),
            loadApplicable: z.boolean().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(6),
  })
  .strict();
export const sessionSchema = z.object({
  id: z.string().uuid(),
  plan_id: z.string().uuid(),
  plan_version: z.number().int().positive(),
  weekday: z.number().int().min(1).max(7),
  status: z.enum(["in_progress", "completed", "discarded"]),
  snapshot: snapshotSchema,
  performance: performanceSchema,
  load_unit: z.enum(["kg", "lb"]),
  version: z.number().int().positive(),
  started_at: z.string(),
  updated_at: z.string(),
  finished_at: z.string().nullable(),
});
export const startSchema = z
  .object({
    planId: z.string().uuid(),
    planVersion: z.number().int().positive(),
    weekday: z.number().int().min(1).max(7),
    startKey: z.string().uuid(),
  })
  .strict();
export const updateSchema = z
  .object({
    version: z.number().int().positive(),
    operationId: z.string().uuid(),
    action: z.enum(["save", "finish", "discard"]),
    confirm: z.boolean().optional(),
    performance: performanceSchema,
  })
  .strict()
  .refine(
    (row) => row.action === "save" || row.confirm === true,
    "Confirm finishing or discarding.",
  )
  .refine(
    (row) =>
      row.action !== "finish" ||
      row.performance.exercises.some((exercise) => exercise.sets.some((set) => set.done)),
    "Complete at least one set before finishing.",
  );
export type WorkoutSession = z.infer<typeof sessionSchema>;
export type Performance = z.infer<typeof performanceSchema>;
export type WorkoutSnapshot = z.infer<typeof snapshotSchema>;
export function emptyPerformance(snapshot: WorkoutSnapshot): Performance {
  return {
    exercises: snapshot.exercises.map((exercise) => ({
      sets: Array.from({ length: exercise.sets }, () => ({
        load: null,
        amount: null,
        done: false,
      })),
      notes: "",
    })),
    notes: "",
  };
}
export function completedSets(performance: Performance) {
  return performance.exercises.reduce(
    (sum, exercise) => sum + exercise.sets.filter((set) => set.done).length,
    0,
  );
}
export function durationMinutes(session: WorkoutSession) {
  const start = Date.parse(session.started_at),
    finish = Date.parse(session.finished_at ?? "");
  return Number.isFinite(start) && Number.isFinite(finish) && finish >= start
    ? Math.round((finish - start) / 60000)
    : null;
}
/** True once anything has been recorded: a load, reps or seconds, a ticked set or a note. */
export function hasRecordedProgress(performance: Performance) {
  return (
    performance.notes.trim() !== "" ||
    performance.exercises.some(
      (exercise) =>
        exercise.notes.trim() !== "" ||
        exercise.sets.some((set) => set.done || set.amount !== null || set.load !== null),
    )
  );
}
