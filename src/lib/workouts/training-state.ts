import type {ActivePlan} from '../coaching/schema';
import {dailyTraining} from '../coaching/today';
import type {WorkoutSession} from './schema';
import {workoutDayKey} from './dates';
// Terminal lifecycle status is irreversible. A distinct ID is required for a repeat.
export function resolveActiveWorkout(active:WorkoutSession|null,known:WorkoutSession[]=[]){
 if(!active||active.status!=='in_progress'||active.finished_at!==null)return null;
 if(known.some(row=>row.id===active.id&&(row.status==='completed'||row.status==='discarded')))return null;
 return active;
}
export function trainingSessionState(
  planId: string,
  day: TrainingDay,
  active: WorkoutSession | null,
  previous: WorkoutSession | null,
  timeZone: string,
  now: string,
) {
  const matchesSlot = (row: WorkoutSession) => row.plan_id === planId && row.weekday === day.weekday;
  const current = resolveActiveWorkout(active, previous ? [previous] : []);
  if (current && matchesSlot(current)) return 'in_progress' as const;
  if (previous?.status !== 'completed' || !previous.finished_at || !matchesSlot(previous)) return 'not_started' as const;
  const sameDay = workoutDayKey(previous.finished_at, timeZone) === workoutDayKey(now, timeZone);
  return sameDay && samePrescription(day, previous.snapshot) ? 'completed_today' as const : 'completed_previously' as const;
}

type TrainingDay = ActivePlan['payload']['days'][number];

function samePrescription(day: TrainingDay, saved: WorkoutSession['snapshot']) {
  const prescription = (item: TrainingDay['exercises'][number] | WorkoutSession['snapshot']['exercises'][number]) =>
    [item.exerciseId, item.sets, item.reps, item.unit, item.restSeconds, item.repetitionsInReserve];
  return day.warmup === saved.warmup && day.recovery === saved.recovery
    && JSON.stringify(day.exercises.map(prescription)) === JSON.stringify(saved.exercises.map(prescription));
}

export function resolveTrainingState(
  plan: ActivePlan | null,
  timeZone: string,
  activeSession: WorkoutSession | null,
  previous: Record<number, WorkoutSession>,
  blocks: Record<number, string>,
  now = new Date(),
) {
  const schedule = dailyTraining(plan, timeZone, now);
  const active = resolveActiveWorkout(activeSession, Object.values(previous));
  const trainingPlan = plan?.status === 'active' && plan.payload.days.length ? plan : null;
  const slots = trainingPlan ? trainingPlan.payload.days.map(day => {
    const completed = previous[day.weekday];
    const status = trainingSessionState(trainingPlan.id, day, null, completed ?? null, timeZone, now.toISOString());
    return { day, completed, status, blocked: blocks[day.weekday] };
  }).sort((a,b) => (a.day.weekday-schedule.isoDay+7)%7-(b.day.weekday-schedule.isoDay+7)%7) : [];
  const today = slots.find(slot => slot.day.weekday === schedule.isoDay);
  const primary = active ? { kind: 'resume' as const, session: active }
    : !trainingPlan ? { kind: 'no_plan' as const }
    : !today ? { kind: 'recovery' as const }
    : today.status === 'completed_today' && today.completed ? { kind: 'review' as const, session: today.completed }
    : today.blocked ? { kind: 'blocked' as const, slot: today }
    : { kind: 'start' as const, slot: today };
  return { schedule, timeZone, localDate: workoutDayKey(now.toISOString(), timeZone), plan: trainingPlan, slots, today, primary };
}

export type TrainingState = ReturnType<typeof resolveTrainingState>;
