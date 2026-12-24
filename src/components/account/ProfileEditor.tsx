"use client";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { firstIncompleteTrainingStep, onboardingResumeStep } from "@/lib/profile/training-setup";
import { goals, allergens, type UserProfile } from "@/lib/profile/schema";
import {
  persistProfileAndNavigate,
  profileSaveDestination,
  programmeReviewDestination,
} from "./profile-save";
import {
  equipmentLabel,
  equipmentOptions,
  experienceLevels,
  muscleGroups,
} from "@/lib/training/types";
function CsvField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [text, setText] = useState(value.join(", "));
  return (
    <label className="field">
      {label}
      <input
        maxLength={1600}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() =>
          onChange(
            text
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean),
          )
        }
      />
    </label>
  );
}
const stages = [
  "Welcome & goals",
  "Experience",
  "Your training space",
  "Your schedule",
  "Food preferences",
  "Optional measurements",
  "Review & save",
];
type ProfileEditorProps = {
  initial: UserProfile;
  onboarding?: boolean;
  hasTrainingProgramme?: boolean;
};

export default function ProfileEditor(props: ProfileEditorProps) {
  return <Editor key={JSON.stringify(props.initial)} {...props} />;
}

function Editor({ initial, onboarding = false, hasTrainingProgramme = false }: ProfileEditorProps) {
  const [profile, setProfile] = useState(initial);
  const [step, setStep] = useState(initial.onboardingStep);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [continueTo, setContinueTo] = useState<string>();
  const [startingProfile] = useState(initial);
  const reviewDestination =
    !onboarding && hasTrainingProgramme
      ? programmeReviewDestination(startingProfile, profile)
      : null;
  const [savedReview, setSavedReview] = useState<string | null>(null);
  const router = useRouter();
  const saving = useRef({ inFlight: false });
  useLayoutEffect(() => {
    // Cache Components hide the editor and preserve its state.
    return () => {
      setContinueTo(undefined);
      setStatus("");
      setError("");
    };
  }, []);
  function set<K extends keyof UserProfile>(key: K, value: UserProfile[K]) {
    setProfile((p) => ({ ...p, [key]: value }));
    setStatus("Unsaved changes");
    setSavedReview(null);
    setContinueTo(undefined);
  }
  function toggle<K extends "goals" | "allergies" | "targetMuscles">(
    key: K,
    value: UserProfile[K][number],
  ) {
    set(
      key,
      (profile[key].includes(value as never)
        ? profile[key].filter((v) => v !== value)
        : [...profile[key], value]) as UserProfile[K],
    );
  }
  async function save(next = step, complete = false, keepEditing = false, defer = false) {
    const missingStep = firstIncompleteTrainingStep(profile);
    if (onboarding && complete && missingStep !== null) {
      setStep(missingStep);
      setError("Complete the required training preferences before creating a plan.");
      return;
    }
    return persistProfileAndNavigate(
      profile,
      {
        nextStep: next,
        finish: complete,
        defer,
        destination: defer
          ? "/"
          : complete && !keepEditing
            ? (reviewDestination ?? profileSaveDestination(onboarding))
            : undefined,
        refresh: keepEditing,
      },
      {
        lock: saving.current,
        request: fetch,
        router,
        onStart: () => {
          setBusy(true);
          setError("");
          setStatus("Saving…");
          setContinueTo(undefined);
        },
        onSaved: (saved, destination) => {
          setProfile(saved);
          setStep(onboarding && defer ? onboardingResumeStep(saved) : saved.onboardingStep);
          if (!destination) setSavedReview(reviewDestination);
          setContinueTo(destination);
          setStatus("Saved to your account.");
        },
        onError: (message) => {
          setError(message);
          setStatus("");
        },
        onFinish: () => setBusy(false),
      },
    );
  }
  const nullableNumber = (
    key: "trainingDays" | "sessionMinutes" | "weeklyBudget" | "mealsPerDay" | "age",
    value: string,
  ) => set(key, value === "" ? null : Number(value));
  return (
    <div className="stack">
      <nav aria-label="Profile steps" className="profileSteps">
        {stages.map((name, i) => (
          <button
            type="button"
            key={name}
            className={step === i ? "chip selected" : "chip"}
            aria-current={step === i ? "step" : undefined}
            disabled={busy}
            onClick={() => {
              void save(i);
            }}
          >
            {i + 1}. {name}
          </button>
        ))}
      </nav>
      <form
        aria-busy={busy}
        className="card cardbody stack accountForm"
        onSubmit={(event) => {
          event.preventDefault();
          void save(step === 6 ? 6 : step + 1, step === 6);
        }}
      >
        <fieldset className="profileFormFields" disabled={busy}>
          <div>
            <p className="eyebrow">
              STEP {step + 1} OF {stages.length}
            </p>
            <h2>{stages[step]}</h2>
            <p className="muted">
              Next saves this step. Optional details can be left blank and edited later.
            </p>
          </div>
          {step === 0 && (
            <>
              <label className="field">
                Display name (optional)
                <input
                  maxLength={80}
                  value={profile.displayName}
                  onChange={(e) => set("displayName", e.target.value)}
                />
              </label>
              <fieldset>
                <legend>What brings you here?</legend>
                <div className="chips">
                  {goals.map((goal) => (
                    <button
                      type="button"
                      key={goal}
                      className={profile.goals.includes(goal) ? "chip selected" : "chip"}
                      aria-pressed={profile.goals.includes(goal)}
                      onClick={() => toggle("goals", goal)}
                    >
                      {goal.replaceAll("_", " ")}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="filterGrid">
                <label className="field">
                  Preferred units
                  <select
                    value={profile.units}
                    onChange={(e) => set("units", e.target.value as UserProfile["units"])}
                  >
                    <option value="metric">Metric</option>
                    <option value="imperial">Imperial</option>
                  </select>
                </label>
                <label className="field">
                  Time zone
                  <input
                    value={profile.timeZone}
                    maxLength={80}
                    onChange={(e) => set("timeZone", e.target.value)}
                    placeholder="Europe/London"
                  />
                </label>
              </div>
              <p className="muted">
                Language: English. No food preferences are inferred from your name or background.
              </p>
            </>
          )}
          {step === 1 && (
            <label className="field">
              Fitness experience
              <select
                value={profile.experience ?? ""}
                onChange={(e) =>
                  set("experience", (e.target.value || null) as UserProfile["experience"])
                }
              >
                <option value="">Not provided</option>
                {experienceLevels.map((level) => (
                  <option key={level}>{level}</option>
                ))}
              </select>
            </label>
          )}
          {step === 2 && (
            <>
              <label className="field">
                Training environment
                <select
                  value={profile.environment ?? ""}
                  onChange={(e) =>
                    set("environment", (e.target.value || null) as UserProfile["environment"])
                  }
                >
                  <option value="">Not provided</option>
                  <option value="gym">Gym</option>
                  <option value="home">Home</option>
                  <option value="mixed">Both</option>
                </select>
              </label>
              <fieldset>
                <legend>Equipment you have</legend>
                <div className="equipmentGrid">
                  {equipmentOptions.map((item) => (
                    <label key={item}>
                      <input
                        type="checkbox"
                        checked={profile.equipment?.includes(item) ?? false}
                        onChange={(e) =>
                          set(
                            "equipment",
                            e.target.checked
                              ? [...(profile.equipment ?? []), item]
                              : (profile.equipment ?? []).filter((v) => v !== item),
                          )
                        }
                      />
                      {equipmentLabel(item)}
                    </label>
                  ))}
                </div>
                <label className="equipmentConfirmation">
                  <input
                    type="checkbox"
                    checked={profile.equipment !== null}
                    onChange={(e) =>
                      set("equipment", e.target.checked ? (profile.equipment ?? []) : null)
                    }
                  />
                  Confirm selections; none means bodyweight only. Unconfirmed means unknown.
                </label>
              </fieldset>
            </>
          )}
          {step === 3 && (
            <>
              <div className="filterGrid">
                <label className="field">
                  Training days per week
                  <input
                    type="number"
                    min={1}
                    max={7}
                    required={onboarding}
                    value={profile.trainingDays ?? ""}
                    onChange={(e) => nullableNumber("trainingDays", e.target.value)}
                  />
                </label>
                <label className="field">
                  Session duration in minutes
                  <input
                    type="number"
                    min={10}
                    max={240}
                    required={onboarding}
                    value={profile.sessionMinutes ?? ""}
                    onChange={(e) => nullableNumber("sessionMinutes", e.target.value)}
                  />
                </label>
              </div>
              <fieldset>
                <legend>Target muscles (optional)</legend>
                <div className="chips">
                  {muscleGroups.map((m) => (
                    <button
                      type="button"
                      key={m}
                      className={profile.targetMuscles.includes(m) ? "chip selected" : "chip"}
                      aria-pressed={profile.targetMuscles.includes(m)}
                      onClick={() => toggle("targetMuscles", m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          {step === 4 && (
            <>
              <label className="field">
                Dietary pattern
                <select
                  value={profile.dietaryPattern}
                  onChange={(e) =>
                    set("dietaryPattern", e.target.value as UserProfile["dietaryPattern"])
                  }
                >
                  {[
                    "unspecified",
                    "omnivore",
                    "vegetarian",
                    "vegan",
                    "pescatarian",
                    "halal",
                    "kosher",
                    "other",
                  ].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              {(["cuisines", "dislikes"] as const).map((key) => (
                <CsvField
                  key={key}
                  label={`${key === "cuisines" ? "Preferred cuisines" : "Food dislikes"} (comma separated, optional)`}
                  value={profile[key]}
                  onChange={(value) => set(key, value)}
                />
              ))}
              <fieldset>
                <legend>Allergies (optional)</legend>
                <div className="equipmentGrid">
                  {allergens.map((allergen) => (
                    <label key={allergen}>
                      <input
                        type="checkbox"
                        checked={profile.allergies.includes(allergen)}
                        onChange={() => toggle("allergies", allergen)}
                      />
                      {allergen.replaceAll("_", " ")}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="field">
                Other allergies or notes (optional)
                <input
                  maxLength={300}
                  value={profile.allergyNotes}
                  onChange={(e) => set("allergyNotes", e.target.value)}
                />
                <small className="muted">
                  Unreviewed allergen records are excluded when allergies are declared. Always check
                  labels and cross-contact.
                </small>
              </label>
              <div className="filterGrid">
                <label className="field">
                  Weekly food budget (optional)
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    step="0.01"
                    value={profile.weeklyBudget ?? ""}
                    onChange={(e) => nullableNumber("weeklyBudget", e.target.value)}
                  />
                </label>
                <label className="field">
                  Currency (3-letter code)
                  <input
                    maxLength={3}
                    pattern="[A-Z]{3}"
                    value={profile.budgetCurrency}
                    onChange={(e) => set("budgetCurrency", e.target.value.toUpperCase())}
                  />
                </label>
                <label className="field">
                  Meals per day (optional)
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={profile.mealsPerDay ?? ""}
                    onChange={(e) => nullableNumber("mealsPerDay", e.target.value)}
                  />
                </label>
              </div>
            </>
          )}
          {step === 5 && (
            <>
              <p className="notice">
                All measurements are optional. Basic training, nutrition browsing and coaching do
                not require weight or height. These measurements are not sent to the AI coach.
              </p>
              <div className="filterGrid">
                <label className="field">
                  Height ({profile.units === "imperial" ? "inches" : "cm"}, optional)
                  <input
                    type="number"
                    step="0.1"
                    min={profile.units === "imperial" ? 31.5 : 80}
                    max={profile.units === "imperial" ? 98.5 : 250}
                    value={
                      profile.heightCm === null
                        ? ""
                        : Math.round(
                            (profile.units === "imperial"
                              ? profile.heightCm / 2.54
                              : profile.heightCm) * 10,
                          ) / 10
                    }
                    onChange={(e) =>
                      set(
                        "heightCm",
                        e.target.value === ""
                          ? null
                          : Number(e.target.value) * (profile.units === "imperial" ? 2.54 : 1),
                      )
                    }
                  />
                </label>
                <label className="field">
                  Weight ({profile.units === "imperial" ? "lb" : "kg"}, optional)
                  <input
                    type="number"
                    step="0.1"
                    min={profile.units === "imperial" ? 44.1 : 20}
                    max={profile.units === "imperial" ? 1102 : 500}
                    value={
                      profile.weightKg === null
                        ? ""
                        : Math.round(
                            (profile.units === "imperial"
                              ? profile.weightKg / 0.45359237
                              : profile.weightKg) * 10,
                          ) / 10
                    }
                    onChange={(e) =>
                      set(
                        "weightKg",
                        e.target.value === ""
                          ? null
                          : Number(e.target.value) *
                              (profile.units === "imperial" ? 0.45359237 : 1),
                      )
                    }
                  />
                </label>
                <label className="field">
                  Age (18–120, optional)
                  <input
                    type="number"
                    min={18}
                    max={120}
                    value={profile.age ?? ""}
                    onChange={(e) => nullableNumber("age", e.target.value)}
                  />
                </label>
              </div>
            </>
          )}
          {step === 6 && (
            <dl className="reviewList">
              <dt>Goals</dt>
              <dd>{profile.goals.join(", ").replaceAll("_", " ") || "Not provided"}</dd>
              <dt>Experience</dt>
              <dd>{profile.experience ?? "Not provided"}</dd>
              <dt>Equipment</dt>
              <dd>
                {profile.equipment === null
                  ? "Not confirmed"
                  : profile.equipment.map(equipmentLabel).join(", ") || "Bodyweight only"}
              </dd>
              <dt>Training days</dt>
              <dd>{profile.trainingDays ?? "Not provided"}</dd>
              <dt>Session length</dt>
              <dd>
                {profile.sessionMinutes === null
                  ? "Not provided"
                  : `${profile.sessionMinutes} minutes`}
              </dd>
              <dt>Food preferences</dt>
              <dd>
                {profile.dietaryPattern} · {profile.cuisines.join(", ") || "No cuisines selected"}
              </dd>
              <dt>Allergies</dt>
              <dd>
                {[...profile.allergies, profile.allergyNotes].filter(Boolean).join(", ") ||
                  "None declared (not a safety guarantee)"}
              </dd>
              <dt>Budget</dt>
              <dd>
                {profile.weeklyBudget === null
                  ? "Not provided"
                  : `${profile.weeklyBudget} ${profile.budgetCurrency} per week`}
              </dd>
            </dl>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        <p role="status" className="muted">
          {status}
        </p>
        <div className="sectionheading">
          <button
            type="button"
            className="chip"
            disabled={busy || step === 0}
            onClick={() => {
              void save(step - 1);
            }}
          >
            Back
          </button>
          <div className="profileSaveActions">
            {continueTo && (
              <Link className="textbutton" href={continueTo}>
                Continue →
              </Link>
            )}
            {onboarding && (
              <button
                type="button"
                className="textbutton"
                disabled={busy}
                onClick={() => void save(step, false, false, true)}
              >
                Finish setup later
              </button>
            )}
            {savedReview && (
              <Link className="textbutton" href={savedReview}>
                Review programme with Kivo →
              </Link>
            )}
            {onboarding && step >= 3 && step < 6 && (
              <button
                type="button"
                className="textbutton"
                disabled={busy}
                onClick={() => {
                  void save(6);
                }}
              >
                Set up food and measurements later
              </button>
            )}
            {step === 6 && !onboarding && initial.onboardingComplete && (
              <button
                type="button"
                className="textbutton"
                disabled={busy}
                onClick={() => {
                  void save(step, false, true);
                }}
              >
                Save &amp; keep editing
              </button>
            )}
            <button className="button" disabled={busy}>
              {step === 6
                ? onboarding
                  ? "Finish & start coaching"
                  : reviewDestination
                    ? "Save & review programme"
                    : initial.onboardingComplete
                      ? "Save & return to dashboard"
                      : "Save preferences"
                : "Save & continue →"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
