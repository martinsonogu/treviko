import Link from 'next/link';
import type { TrainingState } from '@/lib/workouts/training-state';
import { completedSets } from '@/lib/workouts/schema';
import { completionSummary } from '@/lib/workouts/completion';
import { countLabel, friendlyWorkoutName } from '@/lib/workouts/presentation';
import { formatWorkoutDate } from '@/lib/workouts/dates';
import StartWorkout from './StartWorkout';

export default function WorkoutSessionActions({state, slot, stateRevision, allowRepeat = true}: {
  state: TrainingState;
  slot: TrainingState['slots'][number];
  stateRevision?: string;
  allowRepeat?: boolean;
}) {
  if (!state.plan) return null;
  const {day, completed, blocked, status} = slot;
  const name = friendlyWorkoutName(day.name);
  const finished = completed?.finished_at;
  const reviewFirst = status === 'completed_today';
  const primaryReview = state.primary.kind === 'review' && state.primary.session.id === completed?.id;
  const partial = completed && completionSummary(completed).partial;
  const prompt = encodeURIComponent(`Review my ${name} workout on weekday ${day.weekday} and propose changes that fit my current equipment and experience.`);

  return <div className="workoutSessionActions" data-workout-state={status}>
    {completed && finished && <>
      <span className="pill">{partial ? 'Completed partially' : reviewFirst ? 'Completed' : 'Completed previously'}</span>
      <p>{reviewFirst ? 'Completed today' : 'Last completed'} · <time dateTime={finished}>{formatWorkoutDate(finished, state.timeZone)}</time></p>
      <p>{countLabel(completedSets(completed.performance), 'completed set')} · {partial ? 'Partial workout — some prescribed sets were not completed.' : 'Prescribed set counts reached.'}</p>
      <Link className={primaryReview ? 'button' : 'textbutton'} href={`/training/workouts/${completed.id}/completed`}>Review workout →</Link>
    </>}
    {blocked ? <><p className="notice">{blocked}</p><Link className={reviewFirst || state.primary.kind === 'resume' ? 'textbutton' : 'button'} href={`/coach?prompt=${prompt}#plan-workspace`}>Review workout with Kivo →</Link></>
      : (!reviewFirst || allowRepeat) && <StartWorkout
        key={completed?.id}
        planId={state.plan.id} planVersion={state.plan.version} weekday={day.weekday}
        name={name} repeat={Boolean(completed)} secondary={reviewFirst}
        stateRevision={stateRevision} disabled={state.primary.kind === 'resume'}
      />}
  </div>;
}
