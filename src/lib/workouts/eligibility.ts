import type { ActivePlan } from '../coaching/schema';
import { profileForPlan, inheritPlanPreferences } from '../coaching/conversation-preferences';
import { planCandidates } from '../coaching/validation';
import { exercises } from '../exercises';
import type { UserProfile } from '../profile/schema';
import { isEquipmentCompatible } from '../training/service';

export function workoutBlocks(plan: ActivePlan | null, profile: UserProfile) {
  const effective = profileForPlan(profile, inheritPlanPreferences(profile, plan?.payload.conversationPreferences));
  const candidates = new Set(planCandidates(effective).map(exercise => exercise.id));
  return Object.fromEntries((plan?.payload.days ?? []).flatMap(day => {
    const blocked = day.exercises.find(item => !candidates.has(item.exerciseId));
    if (!blocked) return [];
    const exercise = exercises.find(item => item.id === blocked.exerciseId);
    const reason = !exercise
      ? 'A prescribed exercise is unavailable.'
      : !isEquipmentCompatible(exercise.requiredEquipment, effective.equipment ?? [])
        ? `${exercise.name} requires equipment outside your current availability.`
        : `${exercise.name} is outside your current experience level.`;
    return [[day.weekday, reason] as const];
  }));
}
