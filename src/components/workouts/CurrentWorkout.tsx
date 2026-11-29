import Link from 'next/link';
import { completedSets } from '@/lib/workouts/schema';
import type { TrainingState } from '@/lib/workouts/training-state';
import { countLabel, friendlyWorkoutName } from '@/lib/workouts/presentation';
import WorkoutSessionActions from './WorkoutSessionActions';

export default function CurrentWorkout({state, stateRevision, training = false}: {
  state: TrainingState;
  stateRevision?: string;
  training?: boolean;
}) {
  const {primary, today, slots} = state;
  if (primary.kind === 'no_plan') return null;
  if (primary.kind === 'resume') {
    const {session} = primary;
    const previous = slots.find(slot => slot.day.weekday === session.weekday)?.completed;
    return <div className="resumeWorkout" data-workout-state="in_progress">
      <h3>{friendlyWorkoutName(session.snapshot.title)}</h3>
      <p>{countLabel(completedSets(session.performance), 'completed set')} saved. Resume this unfinished workout before starting another.</p>
      <Link className="button" href={`/training/workouts/${session.id}`}>Resume workout →</Link>
      {training && previous && previous.plan_id === session.plan_id && <p>
        This repeat is a separate session. <Link className="textbutton" href={`/training/workouts/${previous.id}/completed`}>Review previous workout →</Link>
      </p>}
    </div>;
  }
  if (!today) return <>
    <h3>Recovery day</h3>
    <p className="muted">No workout is scheduled today.</p>
    {!training && <Link className="textbutton" href="/training#workout-choices">View training options →</Link>}
  </>;
  const {day} = today;
  return <div className="workoutStarts">
    <article className="scheduledToday">
      <h3>{friendlyWorkoutName(day.name)}</h3>
      <p className="muted">{countLabel(day.exercises.length, 'exercise')}{day.estimatedMinutes ? ` · About ${day.estimatedMinutes} min (plan estimate)` : ''}</p>
      <WorkoutSessionActions state={state} slot={today} stateRevision={stateRevision} allowRepeat={training}/>
    </article>
  </div>;
}
