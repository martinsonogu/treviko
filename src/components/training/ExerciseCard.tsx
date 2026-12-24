import Link from 'next/link';
import { equipmentLabel, type Exercise, type Experience, type Muscle } from '@/lib/training/types';
import ExerciseMedia from './ExerciseMedia';
export default function ExerciseCard({ exercise, alsoTrains, experience }: { exercise: Exercise; alsoTrains?: Muscle; experience?: Experience }) {
  // Recommendation cards pass the experience their set count was made for, so the guide matches it.
  const href = `/training/exercises/${exercise.slug}${experience ? `?experience=${experience}` : ''}`;
  return <article className="card"><ExerciseMedia exercise={exercise} /><div className="cardbody">
    <div className="sectionheading"><h2><Link href={href}>{exercise.name}</Link></h2><span className="pill">{exercise.prescription.sets} × {exercise.prescription.reps} {exercise.prescription.unit}</span></div>
    <p className="muted">{exercise.primaryMuscles.join(', ')} · {exercise.difficulty}</p>
    {alsoTrains && <p className="targetRegion">Also trains {alsoTrains}</p>}
    <p className="targetRegion">Focus: {exercise.targetRegion ?? exercise.primaryMuscles.join(', ')}</p>
    <p>{exercise.requiredEquipment.length ? exercise.requiredEquipment.map(equipmentLabel).join(', ') : 'Bodyweight · no equipment'}</p>
    <Link className="textbutton" href={href}>How to perform →</Link>
  </div></article>;
}
