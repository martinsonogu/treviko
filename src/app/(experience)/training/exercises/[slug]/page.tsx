import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { exercises } from "@/lib/exercises";
import { getExercise } from "@/lib/training/service";
import { equipmentLabel, type Exercise } from "@/lib/training/types";
import ExerciseMedia from "@/components/training/ExerciseMedia";
import ExerciseInstructions from "@/components/training/ExerciseInstructions";
import SetCount, { experienceFromQuery } from "@/components/training/SetCount";
export function generateStaticParams() {
  return exercises.map((e) => ({ slug: e.slug }));
}
type SearchParams = Promise<Record<string, string | string[] | undefined>>;
// Only the set count reads the URL, so the rest of the guide stays a static shell.
async function PersonalSetCount({
  exercise,
  searchParams,
}: {
  exercise: Exercise;
  searchParams?: SearchParams;
}) {
  const query = await searchParams;
  return <SetCount exercise={exercise} experience={experienceFromQuery(query?.experience)} />;
}
export default async function ExerciseDetail({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: SearchParams;
}) {
  const { slug } = await params;
  const exercise = getExercise(slug);
  if (!exercise) notFound();
  const alternatives = exercise.alternatives.map(getExercise).filter((e) => e !== undefined);
  return (
    <div className="stack">
      <Link href="/training?view=library#training-library" className="textbutton">
        ← Exercise library
      </Link>
      <header>
        <p className="eyebrow">EXERCISE GUIDE · {exercise.difficulty}</p>
        <h1>{exercise.name}</h1>
        <p>
          Primary: {exercise.primaryMuscles.join(", ")}
          {exercise.targetRegion ? ` · ${exercise.targetRegion}` : ""}
        </p>
        <p className="muted">Secondary: {exercise.secondaryMuscles.join(", ") || "None listed"}</p>
        <p>
          Equipment:{" "}
          {exercise.requiredEquipment.map(equipmentLabel).join(", ") || "None (bodyweight)"}
        </p>
        <Suspense fallback={<SetCount exercise={exercise} />}>
          <PersonalSetCount exercise={exercise} searchParams={searchParams} />
        </Suspense>
      </header>
      <ExerciseMedia exercise={exercise} />
      <ExerciseInstructions exercise={exercise} />
      <div className="cards">
        <section className="card cardbody">
          <h2>Common mistakes</h2>
          <ul>
            {exercise.commonMistakes.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
        <section className="card cardbody">
          <h2>Safety guidance</h2>
          <ul>
            {exercise.safetyTips.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      </div>
      <section className="card cardbody">
        <h2>Alternatives</h2>
        <p className="muted">Check equipment and difficulty before choosing an alternative.</p>
        <ul>
          {alternatives.map((e) => (
            <li key={e.id}>
              <Link className="textbutton" href={`/training/exercises/${e.slug}`}>
                {e.name}
              </Link>{" "}
              · {e.difficulty} ·{" "}
              {e.requiredEquipment.map(equipmentLabel).join(", ") || "bodyweight"}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
