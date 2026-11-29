import Link from 'next/link';
import { exercises } from '@/lib/exercises';
import type { TrainingState } from '@/lib/workouts/training-state';
import { friendlyWorkoutName, isSplitWorkoutName, countLabel, splitWorkoutExplanation } from '@/lib/workouts/presentation';
import { weekdays } from '@/lib/coaching/today';
import CurrentWorkout from './CurrentWorkout';
import WorkoutSessionActions from './WorkoutSessionActions';

export default function WorkoutChoices({state, count, stateRevision}: {
  state: TrainingState;
  count: number;
  stateRevision?: string;
}) {
  const {primary, today, slots} = state;
  const otherSlots = slots.filter(slot => primary.kind === 'resume'
    ? slot.day.weekday !== primary.session.weekday || primary.session.plan_id !== state.plan?.id
    : slot !== today);
  return <section id="workout-choices" className="card cardbody stack workoutHub" aria-label="Start or resume a workout">
    <div className="sectionheading">
      <h2>{primary.kind === 'resume' ? 'Continue your workout' : 'Today’s training'}</h2>
      <Link className="textbutton" href="/training/history">Training history · {count}</Link>
    </div>
    <CurrentWorkout state={state} stateRevision={stateRevision} training/>
    {primary.kind === 'no_plan' && <p>Confirm an active training plan with Kivo to start logging workouts.</p>}
    {otherSlots.length > 0 && <>
      <h3>Other scheduled workouts</h3>
      {slots.some(slot => isSplitWorkoutName(slot.day.name)) && <p className="workoutNameHelp">{splitWorkoutExplanation}</p>}
      <div className="workoutStarts">{otherSlots.map(slot => {
        const {day} = slot;
        const muscles = workoutMuscles(day.exercises);
        return <article key={day.weekday}>
          <p className="eyebrow">{weekdays[day.weekday - 1]}</p>
          <h3>{friendlyWorkoutName(day.name)}</h3>
          {muscles.length > 0 && <p className="workoutMuscles">{muscles.join(' · ')}</p>}
          <p className="muted">{countLabel(day.exercises.length, 'exercise')}{day.estimatedMinutes ? ` · About ${day.estimatedMinutes} min (plan estimate)` : ''}</p>
          <WorkoutSessionActions state={state} slot={slot} stateRevision={stateRevision}/>
        </article>;
      })}</div>
    </>}
    <p className="workoutSnapshotHelp muted">Each workout keeps the prescription you started with, even if your plan changes later.</p>
  </section>;
}

export function workoutMuscles(items:{exerciseId:string}[]) {
  return [...new Set(items.flatMap(item => exercises.find(exercise => exercise.id === item.exerciseId)?.primaryMuscles ?? []))];
}
