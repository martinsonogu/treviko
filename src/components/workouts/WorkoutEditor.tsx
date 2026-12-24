"use client";
import ExerciseIllustration from "../training/ExerciseIllustration";
import Link from "next/link";
import { workoutMeasurement } from "@/lib/workouts/measurement";
import WorkoutDate from "./WorkoutDate";
import WorkoutCompletion from "./WorkoutCompletion";
import RestTimer from "./RestTimer";
import {
  extendRest,
  parseStoredRest,
  restAfterTick,
  restRemaining,
  restTimerKey,
  type RestTimer as RestState,
} from "@/lib/workouts/rest-timer";
import {
  friendlyWorkoutName,
  isSplitWorkoutName,
  splitWorkoutExplanation,
  countLabel,
} from "@/lib/workouts/presentation";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  completedSets,
  durationMinutes,
  hasRecordedProgress,
  performanceSchema,
  sessionSchema,
  type Performance,
  type WorkoutSession,
} from "@/lib/workouts/schema";
type Packet = {
  version: number;
  operationId: string;
  action: "save" | "finish" | "discard";
  confirm?: boolean;
  performance: Performance;
};
export default function WorkoutEditor({
  initial,
  previous,
  previousUnavailable = false,
  reviewCompleted = false,
}: {
  initial: WorkoutSession;
  previous: WorkoutSession[];
  previousUnavailable?: boolean;
  reviewCompleted?: boolean;
}) {
  const router = useRouter();
  const [showCompletion, setShowCompletion] = useState(false);
  const [saved, setSaved] = useState(initial),
    [draft, setDraft] = useState(initial.performance),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [conflict, setConflict] = useState(false),
    [confirm, setConfirm] = useState<"finish" | "discard" | null>(null);
  const [rest, setRest] = useState<RestState | null>(null),
    [restOver, setRestOver] = useState(false),
    [restAnnouncement, setRestAnnouncement] = useState(""),
    [now, setNow] = useState(0);
  const lock = useRef(false),
    packet = useRef<Packet | null>(null),
    storageKey = `treviko:workout-draft:${initial.id}`,
    restKey = restTimerKey(initial.id);
  const open = saved.status === "in_progress";
  const hasLoad = saved.snapshot.exercises.some(
    (exercise, index) => workoutMeasurement(exercise, draft.exercises[index]).showLoad,
  );
  useEffect(() => {
    queueMicrotask(() => {
      try {
        sessionStorage.removeItem(
          `treviko:workout-start:${initial.plan_id}:${initial.plan_version}:${initial.weekday}`,
        );
        const raw = sessionStorage.getItem(storageKey);
        if (!raw || initial.status !== "in_progress") return;
        const local = JSON.parse(raw),
          parsed = performanceSchema.safeParse(local.performance);
        if (!parsed.success || parsed.data.exercises.length !== initial.snapshot.exercises.length)
          return;
        if (JSON.stringify(parsed.data) === JSON.stringify(initial.performance)) {
          sessionStorage.removeItem(storageKey);
          return;
        }
        setDraft(parsed.data);
        setDirty(true);
        if (local.version !== initial.version) {
          setConflict(true);
          setError(
            "A local draft and the saved workout have different versions. Your draft is shown. Reload saved workout to replace local edits.",
          );
        } else setNotice("Recovered local edits. Save progress to sync them to your account.");
      } catch {
        /* Optional local recovery must not prevent loading saved data. */
      }
    });
  }, [initial, storageKey]);
  // While the save bar is stuck to the bottom, keep scrolled-to content (focus, links) clear of it.
  const measureSaveBar = useCallback((bar: HTMLDivElement | null) => {
    if (!bar) return;
    const root = document.documentElement;
    const update = () => {
      const style = getComputedStyle(bar);
      const clearance =
        style.position === "sticky" ? bar.offsetHeight + (parseFloat(style.bottom) || 0) + 16 : 0;
      root.style.setProperty("--workout-bar-clearance", `${Math.ceil(clearance)}px`);
      root.classList.toggle("workoutBarStuck", clearance > 0);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      root.classList.remove("workoutBarStuck");
      root.style.removeProperty("--workout-bar-clearance");
    };
  }, []);
  function updateRest(next: RestState | null, at: number) {
    setRest(next);
    setRestOver(false);
    setNow(at);
    try {
      if (next) sessionStorage.setItem(restKey, JSON.stringify(next));
      else sessionStorage.removeItem(restKey);
    } catch {
      /* The countdown still runs on this page without local storage. */
    }
  }
  useEffect(() => {
    queueMicrotask(() => {
      try {
        if (initial.status !== "in_progress") {
          sessionStorage.removeItem(restKey);
          return;
        }
        const restored = parseStoredRest(sessionStorage.getItem(restKey), Date.now());
        if (restored) {
          setRest(restored);
          setNow(Date.now());
        } else sessionStorage.removeItem(restKey);
      } catch {
        /* A lost countdown must not prevent loading the workout. */
      }
    });
  }, [initial.status, restKey]);
  useEffect(() => {
    if (!rest) return;
    const tick = () => {
      const current = Date.now();
      if (restRemaining(rest, current) > 0) return setNow(current);
      setRest(null);
      setRestOver(true);
      try {
        sessionStorage.removeItem(restKey);
      } catch {
        /* Nothing to clear without local storage. */
      }
      setRestAnnouncement("Rest over. Ready for your next set.");
      try {
        navigator.vibrate?.(200);
      } catch {
        /* Vibration is optional. */
      }
    };
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [rest, restKey]);
  useEffect(() => {
    if (!restOver) return;
    const timer = window.setTimeout(() => setRestOver(false), 6000);
    return () => window.clearTimeout(timer);
  }, [restOver]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function change(next: Performance) {
    setDraft(next);
    setDirty(true);
    setNotice("Unsaved edits");
    packet.current = null;
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ version: saved.version, performance: next }),
      );
    } catch {
      setNotice(
        "Unsaved edits; local recovery is unavailable. Keep this page open until saving succeeds.",
      );
    }
  }
  function editExercise(index: number, work: (value: Performance["exercises"][number]) => void) {
    const next = structuredClone(draft);
    work(next.exercises[index]);
    change(next);
  }
  async function persist(action: "save" | "finish" | "discard") {
    if (lock.current || !open || conflict) return;
    const parsed = performanceSchema.safeParse(action === "discard" ? saved.performance : draft);
    if (!parsed.success) {
      setError(
        "Check entries: completed sets need a positive whole number of reps or seconds; weight must be 0–1500.",
      );
      return;
    }
    if (action === "finish" && !completedSets(draft)) {
      setError("Complete at least one set before finishing. Partial workouts can be finished.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const body =
      packet.current?.action === action
        ? packet.current
        : {
            version: saved.version,
            operationId: crypto.randomUUID(),
            action,
            confirm: action !== "save",
            performance: parsed.data,
          };
    packet.current = body;
    try {
      const response = await fetch(`/api/v1/workouts/${saved.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) setConflict(true);
        throw new Error(
          result.error?.message || "Saving could not be confirmed. Keep this page open and retry.",
        );
      }
      const session = sessionSchema.parse(result.data);
      if (
        session.id !== saved.id ||
        session.status !==
          (action === "finish"
            ? "completed"
            : action === "discard"
              ? "discarded"
              : "in_progress") ||
        (action === "finish" && !session.finished_at)
      )
        throw new Error("The saved workout could not be verified. Reload before continuing.");
      setSaved(session);
      setDraft(session.performance);
      setDirty(false);
      setConfirm(null);
      packet.current = null;
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      if (action === "finish") {
        setShowCompletion(true);
        router.replace(`/training/workouts/${session.id}/completed`);
      }
      if (action === "discard") router.refresh();
      setNotice(
        session.status === "completed"
          ? "Workout finished and saved to your history."
          : session.status === "discarded"
            ? "Workout discarded. It is excluded from completed history."
            : "Progress saved to your account.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error && cause.name !== "TimeoutError"
          ? cause.message
          : "Save confirmation timed out. Retry uses the same operation; your edits are still here.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function reload() {
    if (lock.current) return;
    if (dirty && !window.confirm("Replace your local edits with the saved workout?")) return;
    lock.current = true;
    setBusy(true);
    try {
      const response = await fetch(`/api/v1/workouts/${saved.id}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error("Saved workout could not load. Your edits are still here.");
      const session = sessionSchema.parse(result.data);
      setSaved(session);
      setDraft(session.performance);
      setDirty(false);
      setConflict(false);
      setError("");
      setNotice("Loaded saved workout.");
      packet.current = null;
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
    } catch {
      setError("Saved workout could not load. Your edits are still here.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if ((showCompletion || !reviewCompleted) && saved.status === "completed")
    return <WorkoutCompletion session={saved} />;
  // One confirmation, shown in the bar for finish and in Workout options for discard.
  const confirmation = confirm && (
    <section className="notice" aria-label={`Confirm ${confirm}`}>
      <p>
        {confirm === "finish"
          ? `Finish with ${countLabel(completedSets(draft), "completed set")}? Unfinished sets remain recorded as incomplete. This locks the workout.`
          : "Discard this unfinished workout? It will not count in completed history. This cannot be undone."}
      </p>
      <div className="chips">
        <button
          type="button"
          className="button"
          disabled={busy || conflict}
          onClick={() => void persist(confirm)}
        >
          {confirm === "finish" ? "Confirm finish" : "Confirm discard"}
        </button>
        <button type="button" className="chip" disabled={busy} onClick={() => setConfirm(null)}>
          Keep training
        </button>
      </div>
    </section>
  );
  return (
    <div className="stack workoutEditor">
      <header>
        <Link className="textbutton" href="/training">
          ← Training
        </Link>
        <p className="eyebrow">
          {open
            ? "WORKOUT IN PROGRESS"
            : saved.status === "completed"
              ? "COMPLETED WORKOUT"
              : "DISCARDED WORKOUT"}
        </p>
        <h1>{friendlyWorkoutName(saved.snapshot.title)}</h1>
        {isSplitWorkoutName(saved.snapshot.title) && (
          <p className="workoutNameHelp">{splitWorkoutExplanation}</p>
        )}
        <p>
          Plan version {saved.plan_version} · started <WorkoutDate value={saved.started_at} />
          {durationMinutes(saved) !== null ? ` · ${durationMinutes(saved)} min elapsed` : ""}
        </p>
        <p>
          {countLabel(completedSets(draft), "completed set")}
          {hasLoad ? ` · load in ${saved.load_unit}` : ""}.{" "}
          {open
            ? hasLoad
              ? "Record reps or seconds. External load is optional where shown."
              : "Record reps or seconds, then mark each completed set."
            : "Saved prescription and actual performance are shown separately."}
        </p>
        {open && (
          <p className="muted">
            Save progress to sync to your account. Unsaved edits stay in this tab when browser
            storage is available. There is no offline sync; reconnect and save. Elapsed time
            includes pauses.
          </p>
        )}
        <details className="workoutRecovery">
          <summary>Workout options · discard &amp; history</summary>
          {open && (
            <button
              type="button"
              className="textbutton"
              disabled={busy || conflict}
              onClick={() => setConfirm("discard")}
            >
              Discard workout
            </button>
          )}
          {(open || error) && (
            <button
              type="button"
              className="textbutton"
              disabled={busy}
              onClick={() => void reload()}
            >
              Reload saved workout{dirty ? " (replace local edits)" : ""}
            </button>
          )}
          {confirm === "discard" && confirmation}
          <Link className="textbutton" href="/training/history">
            Training history →
          </Link>
        </details>
      </header>
      {saved.snapshot.warmup && <p className="notice">Warm-up: {saved.snapshot.warmup}</p>}
      {saved.snapshot.exercises.map((exercise, index) => {
        const priorSession = previous.find((session) =>
            session.snapshot.exercises.some(
              (item, i) =>
                item.exerciseId === exercise.exerciseId &&
                item.unit === exercise.unit &&
                session.performance.exercises[i]?.sets.some((set) => set.done),
            ),
          ),
          priorIndex =
            priorSession?.snapshot.exercises.findIndex(
              (item) => item.exerciseId === exercise.exerciseId && item.unit === exercise.unit,
            ) ?? -1,
          prior = priorSession?.performance.exercises[priorIndex],
          measurement = workoutMeasurement(exercise, draft.exercises[index]);
        return (
          <section className="card cardbody stack" key={index}>
            <h2>
              {index + 1}. {exercise.name}
            </h2>
            <p className="prescribedWorkout">
              Prescribed: {exercise.sets} × {exercise.reps}
              {exercise.unit === "seconds" ? " seconds" : " reps"}
              {exercise.restSeconds ? ` · Rest ${exercise.restSeconds}s` : ""}
              {exercise.bodyweight ? " · Bodyweight" : ""}
            </p>
            {exercise.cue && <p>{exercise.cue}</p>}
            {open && (
              <p className="muted">
                Previous:{" "}
                {prior
                  ? prior.sets
                      .filter((set) => set.done)
                      .map(
                        (set) =>
                          `${set.amount} ${exercise.unit}${set.load !== null ? ` at ${set.load} ${priorSession!.load_unit}` : ""}`,
                      )
                      .join(" · ")
                  : previousUnavailable
                    ? "Previous performance unavailable."
                    : "No matching performance in the latest 30 completed workouts."}
              </p>
            )}
            <p className="actualPerformanceLabel">
              {open ? "Log your actual performance" : "Recorded performance"}{" "}
              <span className="muted">
                ·{" "}
                {countLabel(
                  draft.exercises[index].sets.filter((set) => set.done).length,
                  "completed set",
                )}
              </span>
            </p>
            {measurement.loadReadOnly && measurement.showLoad && (
              <p className="muted">Previously recorded load is retained read-only.</p>
            )}
            <div
              className={`workoutSetHeader ${measurement.showLoad ? "" : "withoutLoad"}`}
              aria-hidden="true"
            >
              <span>Set</span>
              {measurement.showLoad && (
                <span>
                  {measurement.loadReadOnly ? "Recorded load" : "Load"} ({saved.load_unit})
                </span>
              )}
              <span>{exercise.unit === "seconds" ? "Seconds" : "Reps"}</span>
              <span>Done</span>
            </div>
            {draft.exercises[index].sets.map((set, setIndex) => (
              <div
                className={`workoutSet ${measurement.showLoad ? "" : "withoutLoad"} ${set.done ? "setDone" : ""}`}
                key={setIndex}
              >
                <span className="workoutSetIndex">
                  <span className="visuallyHidden">Set </span>
                  {setIndex + 1}
                  {set.done && (
                    <span role="img" aria-label="Completed">
                      ✓
                    </span>
                  )}
                </span>
                {measurement.showLoad && (
                  <input
                    aria-label={`${exercise.name} set ${setIndex + 1} load in ${saved.load_unit} (optional)`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="1500"
                    step="0.01"
                    value={set.load ?? ""}
                    disabled={!open || busy || conflict || measurement.loadReadOnly}
                    onChange={(event) =>
                      editExercise(index, (row) => {
                        row.sets[setIndex].load =
                          event.target.value === "" ? null : Number(event.target.value);
                      })
                    }
                  />
                )}
                <input
                  aria-label={`${exercise.name} set ${setIndex + 1} ${exercise.unit}`}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="86400"
                  step="1"
                  value={set.amount ?? ""}
                  disabled={!open || busy || conflict}
                  onChange={(event) =>
                    editExercise(index, (row) => {
                      row.sets[setIndex].amount =
                        event.target.value === "" ? null : Number(event.target.value);
                    })
                  }
                />
                <label className="setCheckbox">
                  <span className="visuallyHidden">
                    Complete {exercise.name} set {setIndex + 1}
                  </span>
                  <input
                    type="checkbox"
                    checked={set.done}
                    disabled={!open || busy || conflict}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      editExercise(index, (row) => {
                        row.sets[setIndex].done = checked;
                      });
                      const at = Date.now();
                      const next = restAfterTick(
                        draft.exercises,
                        index,
                        setIndex,
                        checked,
                        exercise.restSeconds,
                        at,
                      );
                      if (next) {
                        updateRest(next, at);
                        setRestAnnouncement(`Rest started: ${next.seconds} seconds.`);
                      } else if (
                        checked ||
                        (rest?.exerciseIndex === index && rest.setIndex === setIndex)
                      )
                        updateRest(null, at);
                    }}
                  />
                </label>
              </div>
            ))}
            {open && (
              <div className="chips">
                <button
                  type="button"
                  className="chip"
                  disabled={busy || conflict || draft.exercises[index].sets.length >= 12}
                  onClick={() =>
                    editExercise(index, (row) => {
                      row.sets.push({ load: null, amount: null, done: false });
                    })
                  }
                >
                  Add set
                </button>
                <button
                  type="button"
                  className="textbutton"
                  disabled={busy || conflict || draft.exercises[index].sets.length <= 1}
                  onClick={() => {
                    const last = draft.exercises[index].sets.at(-1)!;
                    if (
                      (last.done || last.amount !== null || last.load !== null) &&
                      !window.confirm("Remove the last set and its recorded values?")
                    )
                      return;
                    editExercise(index, (row) => {
                      row.sets.pop();
                    });
                  }}
                >
                  Remove last set
                </button>
              </div>
            )}
            <ExerciseIllustration exerciseId={exercise.exerciseId} />
            <label className="field">
              Exercise notes (optional)
              <textarea
                maxLength={300}
                value={draft.exercises[index].notes}
                readOnly={!open}
                disabled={busy || conflict}
                onChange={(event) =>
                  editExercise(index, (row) => {
                    row.notes = event.target.value;
                  })
                }
              />
            </label>
            <details>
              <summary>Prescription instructions</summary>
              <ol>
                {exercise.instructions.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ol>
              {exercise.progression && <p>{exercise.progression}</p>}
              <Link className="textbutton" href={`/training/exercises/${exercise.slug}`}>
                Exercise library →
              </Link>
            </details>
          </section>
        );
      })}
      <label className="field">
        Workout notes (optional)
        <textarea
          maxLength={1000}
          readOnly={!open}
          disabled={busy || conflict}
          value={draft.notes}
          onChange={(event) => change({ ...draft, notes: event.target.value })}
        />
      </label>
      {saved.snapshot.recovery && <p>Recovery: {saved.snapshot.recovery}</p>}
      <div
        ref={measureSaveBar}
        className="workoutSaveBar"
        data-save-state={busy ? "saving" : error ? "error" : dirty ? "unsaved" : "saved"}
      >
        {/* One row: rest countdown, short save status, then the save and finish actions. */}
        <div className="workoutBarRow">
          {open && (rest || restOver) && (
            <RestTimer
              remaining={rest ? restRemaining(rest, now) : 0}
              after={
                rest
                  ? `${saved.snapshot.exercises[rest.exerciseIndex]?.name ?? "your set"} set ${rest.setIndex + 1}`
                  : ""
              }
              finished={!rest}
              onSkip={() => {
                updateRest(null, Date.now());
                setRestAnnouncement("Rest skipped.");
              }}
              onExtend={() => {
                if (!rest) return;
                const at = Date.now();
                const next = extendRest(rest, at);
                updateRest(next, at);
                setRestAnnouncement(`Added 15 seconds: ${restRemaining(next, at)} seconds left.`);
              }}
            />
          )}
          <p role="status" aria-live="polite" className="workoutBarStatus">
            {busy
              ? "Saving…"
              : notice ||
                (!open
                  ? "Saved workout record."
                  : dirty
                    ? "Unsaved changes"
                    : hasRecordedProgress(saved.performance)
                      ? "Ready to resume · showing saved progress."
                      : "Workout started · log your first set when you’re ready.")}
          </p>
          {open && (
            <div className="chips workoutPrimaryActions">
              <button
                type="button"
                className="button"
                disabled={busy || conflict}
                onClick={() => void persist("save")}
              >
                Save progress
              </button>
              <button
                type="button"
                className="chip"
                disabled={busy || conflict}
                onClick={() => setConfirm("finish")}
              >
                Finish workout
              </button>
            </div>
          )}
        </div>
        <p className="visuallyHidden" aria-live="polite">
          {restAnnouncement}
        </p>
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {open && confirm === "finish" && confirmation}
      </div>
    </div>
  );
}
