import { prescribe } from "@/lib/training/service";
import { experienceLevels, type Exercise, type Experience } from "@/lib/training/types";

/** The experience in a guide URL (?experience=beginner); anything else means the library default. */
export function experienceFromQuery(value: unknown): Experience | undefined {
  return experienceLevels.find((level) => level === value);
}
const format = (p: Exercise["prescription"]) => `${p.sets} × ${p.reps} ${p.unit}`;

/**
 * The guide's set count. With an experience level it matches the library card
 * (beginner 2, intermediate 3, advanced 4 sets) and keeps the library default alongside.
 */
export default function SetCount({
  exercise,
  experience,
}: {
  exercise: Exercise;
  experience?: Experience;
}) {
  if (!experience)
    return (
      <>
        <span className="pill">Library suggestion: {format(exercise.prescription)}</span>
        <p className="muted">Your personalised set count appears on the Training page.</p>
      </>
    );
  const level = experience.charAt(0).toUpperCase() + experience.slice(1);
  return (
    <>
      <span className="pill">
        {level} level: {format(prescribe(exercise, experience))}
      </span>
      <p className="muted">Library default: {format(exercise.prescription)}.</p>
    </>
  );
}
