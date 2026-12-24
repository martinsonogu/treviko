"use client";
import { useRef, useState, type FormEvent } from "react";
import { exercises } from "@/lib/exercises";
import {
  applyTrainingRequest,
  describeTrainingForm,
  equipmentPresets as presets,
  muscleProblem,
  parseTrainingRequest,
  type SpaceOption,
  type TrainingForm,
} from "@/lib/training/parse-request";
import { recommend } from "@/lib/training/service";
import {
  equipmentLabel,
  equipmentOptions,
  experienceLevels,
  muscleGroups,
  type Equipment,
  type Exercise,
  type Experience,
  type Muscle,
} from "@/lib/training/types";
import ExerciseCard from "@/components/training/ExerciseCard";

type FiltersProps = {
  experience: Experience;
  location: SpaceOption;
  equipment: Equipment[];
  onExperience: (experience: Experience) => void;
  onLocation: (location: SpaceOption) => void;
  onEquipment: (item: Equipment, checked: boolean) => void;
};
export function TrainingFilters({
  experience,
  location,
  equipment,
  onExperience,
  onLocation,
  onEquipment,
}: FiltersProps) {
  return (
    <>
      <div className="filterGrid">
        <label className="field">
          Experience
          <select
            value={experience}
            onChange={(e) => {
              // Accept only the listed levels, never arbitrary text from the page.
              const level = experienceLevels.find((item) => item === e.target.value);
              if (level) onExperience(level);
            }}
          >
            {experienceLevels.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Training space
          <select value={location} onChange={(e) => onLocation(e.target.value as SpaceOption)}>
            <option value="gym">Gym</option>
            <option value="home">Home</option>
            <option value="limited">Limited equipment</option>
          </select>
        </label>
      </div>
      <fieldset>
        <legend>Available equipment</legend>
        <p className="muted">
          Space presets are a starting point. Uncheck anything you don’t have. No selections means
          bodyweight only.
        </p>
        <div className="equipmentGrid">
          {equipmentOptions.map((item) => (
            <label key={item}>
              <input
                type="checkbox"
                checked={equipment.includes(item)}
                onChange={(e) => onEquipment(item, e.target.checked)}
              />{" "}
              {equipmentLabel(item)}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
export function RequestError({
  message,
  choices,
  onChoose,
}: {
  message: string;
  choices: Muscle[];
  onChoose: (muscle: Muscle) => void;
}) {
  return (
    <div className="notice" role="alert">
      <p>{message}</p>
      {choices.length > 0 && (
        <div className="chips">
          {choices.map((choice) => (
            <button type="button" key={choice} className="chip" onClick={() => onChoose(choice)}>
              {choice}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function Training() {
  const [muscle, setMuscle] = useState<Muscle>("Traps");
  const [experience, setExperience] = useState<Experience>("beginner");
  const [equipment, setEquipment] = useState<Equipment[]>(presets.gym);
  const [location, setLocation] = useState<SpaceOption>("gym");
  const [message, setMessage] = useState("");
  const [results, setResults] = useState<Exercise[]>(() =>
    recommend({ muscle: "Traps", experience: "beginner", equipment: presets.gym }),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [choices, setChoices] = useState<Muscle[]>([]);
  const [summary, setSummary] = useState("Traps · beginner");
  const [resultsMuscle, setResultsMuscle] = useState<Muscle>("Traps");
  const [resultsExperience, setResultsExperience] = useState<Experience>("beginner");
  const [browse, setBrowse] = useState(false);
  const requestVersion = useRef(0);
  function changed() {
    requestVersion.current++;
    setBusy(false);
    setError("");
    setChoices([]);
    setResults([]);
    setSummary("Preferences changed. Get recommendations to refresh your selection.");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    let form: TrainingForm = { muscle, experience, location, equipment };
    let understood = "";
    if (message.trim()) {
      const parsed = parseTrainingRequest(message);
      form = applyTrainingRequest(parsed, form);
      setExperience(form.experience);
      setLocation(form.location);
      setEquipment(form.equipment);
      const problem = muscleProblem(parsed);
      if (problem) {
        changed();
        setError(problem.message);
        setChoices(problem.choices);
        return;
      }
      understood = describeTrainingForm(form);
    }
    await search(form, understood);
  }
  async function search(form: TrainingForm, understood: string) {
    const target = form.muscle;
    setMuscle(target);
    setBusy(true);
    setError("");
    setChoices([]);
    const version = ++requestVersion.current;
    try {
      const response = await fetch("/api/v1/training/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          muscle: target,
          experience: form.experience,
          equipment: form.equipment,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Recommendations could not load.");
      if (version !== requestVersion.current) return;
      setResults(body.data);
      setResultsMuscle(target);
      setResultsExperience(form.experience);
      setSummary(understood || `${target} · ${form.experience}`);
    } catch (cause) {
      if (version === requestVersion.current)
        setError(
          cause instanceof Error ? cause.message : "Could not reach the API. Please try again.",
        );
    } finally {
      if (version === requestVersion.current) setBusy(false);
    }
  }
  return (
    <div className="stack">
      <header>
        <p className="eyebrow">TRAINING · EXERCISE LIBRARY</p>
        <h1>Target a Muscle</h1>
        <p className="muted">
          Find your next movement. Built around your experience and the equipment you actually have.
        </p>
      </header>
      <form onSubmit={submit} className="card cardbody stack">
        <label className="field">
          Ask in your own words
          <input
            maxLength={500}
            value={message}
            onChange={(e) => {
              changed();
              setMessage(e.target.value);
            }}
            placeholder="I want to train my traps."
          />
        </label>
        <fieldset>
          <legend>Or choose a muscle</legend>
          <div className="chips">
            {muscleGroups.map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={muscle === m}
                className={muscle === m ? "chip selected" : "chip"}
                onClick={() => {
                  changed();
                  setMuscle(m);
                  setMessage("");
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </fieldset>
        <TrainingFilters
          experience={experience}
          location={location}
          equipment={equipment}
          onExperience={(value) => {
            changed();
            setExperience(value);
          }}
          onLocation={(value) => {
            changed();
            setLocation(value);
            setEquipment(presets[value]);
          }}
          onEquipment={(item, checked) => {
            changed();
            setEquipment((current) =>
              checked ? [...current, item] : current.filter((x) => x !== item),
            );
          }}
        />
        <button className="button" disabled={busy} type="submit">
          {busy ? "Finding movements…" : "Get recommendations →"}
        </button>
        <p className="muted">Picked from the exercise library using your filters</p>
      </form>
      {error && (
        <RequestError
          message={error}
          choices={choices}
          onChoose={(choice) => {
            // The controls already show what the request asked for; search with the chosen muscle.
            const form = { muscle: choice, experience, location, equipment };
            setMessage("");
            void search(form, describeTrainingForm(form));
          }}
        />
      )}
      <section aria-busy={busy}>
        <div className="sectionheading">
          <h2>Your recommendations</h2>
          <span className="pill">Up to 4 movements</span>
        </div>
        <p className="muted" role="status">
          {busy ? "Loading recommendations…" : summary}
        </p>
        {!busy && !results.length && (
          <p className="notice">
            No recommendations to show. Update your preferences and submit. Some muscle groups need
            resistance equipment; we won’t substitute equipment you haven’t selected.
          </p>
        )}
        <div className="cards">
          {results.map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              alsoTrains={
                exercise.primaryMuscles.includes(resultsMuscle) ? undefined : resultsMuscle
              }
              experience={resultsExperience}
            />
          ))}
        </div>
      </section>
      <section>
        <button
          type="button"
          className="textbutton"
          aria-expanded={browse}
          aria-controls="exercise-library"
          onClick={() => setBrowse(!browse)}
        >
          {browse ? "Hide" : "Browse"} all {exercises.length} exercises {browse ? "−" : "+"}
        </button>
        {browse && (
          <div id="exercise-library">
            <p className="notice">
              Full library · includes all equipment and difficulty levels. Library set counts are
              general suggestions.
            </p>
            <div className="cards">
              {exercises.map((e) => (
                <ExerciseCard key={e.id} exercise={e} />
              ))}
            </div>
          </div>
        )}
      </section>
      <p className="notice">
        General exercise information. Start light and stop if a movement causes pain.
      </p>
    </div>
  );
}
