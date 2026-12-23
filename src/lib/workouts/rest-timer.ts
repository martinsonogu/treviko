// Rest countdown between sets. Times are absolute (endsAt) so a reload or a background tab
// doesn't drift the countdown.

export type RestTimer = {
  exerciseIndex: number;
  setIndex: number;
  seconds: number;
  endsAt: number;
};

export const restExtensionSeconds = 15;
const maxRestSeconds = 600;

export const restTimerKey = (sessionId: string) => `treviko:rest-timer:${sessionId}`;

export function startRest(
  exerciseIndex: number,
  setIndex: number,
  seconds: number,
  now: number,
): RestTimer | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const length = Math.min(Math.round(seconds), maxRestSeconds);
  return { exerciseIndex, setIndex, seconds: length, endsAt: now + length * 1000 };
}

/** The rest to start when a set is ticked: none when unticking, or after the workout's final set. */
export function restAfterTick(
  exercises: { sets: { done: boolean }[] }[],
  exerciseIndex: number,
  setIndex: number,
  checked: boolean,
  restSeconds: number | undefined,
  now: number,
): RestTimer | null {
  if (!checked || !restSeconds) return null;
  const finalSet = exercises.every((exercise, i) =>
    exercise.sets.every((set, j) => set.done || (i === exerciseIndex && j === setIndex)),
  );
  return finalSet ? null : startRest(exerciseIndex, setIndex, restSeconds, now);
}

export function extendRest(timer: RestTimer, now: number): RestTimer {
  const endsAt = Math.min(
    Math.max(timer.endsAt, now) + restExtensionSeconds * 1000,
    now + maxRestSeconds * 1000,
  );
  return { ...timer, seconds: timer.seconds + restExtensionSeconds, endsAt };
}

export const restRemaining = (timer: RestTimer, now: number) =>
  Math.max(0, Math.ceil((timer.endsAt - now) / 1000));

export function formatRest(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Restores a saved timer only if it is well-formed, still running and plausible. */
export function parseStoredRest(raw: string | null, now: number): RestTimer | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    const whole = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
    if (
      !value ||
      !whole(value.exerciseIndex) ||
      !whole(value.setIndex) ||
      !whole(value.seconds) ||
      typeof value.endsAt !== "number" ||
      value.endsAt <= now ||
      value.endsAt - now > maxRestSeconds * 1000
    )
      return null;
    return {
      exerciseIndex: value.exerciseIndex,
      setIndex: value.setIndex,
      seconds: value.seconds,
      endsAt: value.endsAt,
    };
  } catch {
    return null;
  }
}
