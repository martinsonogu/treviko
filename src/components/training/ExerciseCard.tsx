import Link from 'next/link';
import { equipmentLabel, experienceLevels, type Exercise, type Experience, type Muscle } from '@/lib/training/types';
import ExerciseMedia from './ExerciseMedia';
export default function ExerciseCard({ exercise, alsoTrains, experience }: { exercise: Exercise; alsoTrains?: Muscle; experience?: Experience }) {
  // Recommendation cards pass the experience their set count was made for, so the guide matches it.
  // Only a known level goes into the link, and it is encoded like any other URL value.
  const level = experienceLevels.find(item => item === experience);
  const href = `/training/exercises/${encodeURIComponent(exercise.slug)}${level ? `?experience=${encodeURIComponent(level)}` : ''}`;
  return <article className="card"><ExerciseMedia exercise={exercise} /><div className="cardbody">
    <div className="sectionheading"><h2><Link href={href}>{exercise.name}</Link></h2><span className="pill">{exercise.prescription.sets} × {exercise.prescription.reps} {exercise.prescription.unit}</span></div>
    <p className="muted">{exercise.primaryMuscles.join(', ')} · {exercise.difficulty}</p>
    {alsoTrains && <p className="targetRegion">Also trains {alsoTrains}</p>}
    <p className="targetRegion">Focus: {exercise.targetRegion ?? exercise.primaryMuscles.join(', ')}</p>
    <p>{exercise.requiredEquipment.length ? exercise.requiredEquipment.map(equipmentLabel).join(', ') : 'Bodyweight · no equipment'}</p>
    <Link className="textbutton" href={href}>How to perform →</Link>
  </div></article>;
}
