import Link from 'next/link';
import { equipmentLabel, type Exercise, type Muscle } from '@/lib/training/types';
import ExerciseMedia from './ExerciseMedia';
export default function ExerciseCard({ exercise, alsoTrains }: { exercise: Exercise; alsoTrains?: Muscle }) {
  return <article className="card"><ExerciseMedia exercise={exercise} /><div className="cardbody">
    <div className="sectionheading"><h2><Link href={`/training/exercises/${exercise.slug}`}>{exercise.name}</Link></h2><span className="pill">{exercise.prescription.sets} × {exercise.prescription.reps} {exercise.prescription.unit}</span></div>
    <p className="muted">{exercise.primaryMuscles.join(', ')} · {exercise.difficulty}</p>
    {alsoTrains && <p className="targetRegion">Also trains {alsoTrains}</p>}
    <p className="targetRegion">Focus: {exercise.targetRegion ?? exercise.primaryMuscles.join(', ')}</p>
    <p>{exercise.requiredEquipment.length ? exercise.requiredEquipment.map(equipmentLabel).join(', ') : 'Bodyweight · no equipment'}</p>
    <Link className="textbutton" href={`/training/exercises/${exercise.slug}`}>How to perform →</Link>
  </div></article>;
}
